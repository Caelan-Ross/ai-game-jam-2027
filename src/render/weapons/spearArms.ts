import { MathUtils, Matrix4, Vector3, type Object3D } from 'three';
import type { WeaponFrame } from './types';
import type { WeaponAssembly } from './registry';

// In this viewmodel the glove spans about 18 cm across four knuckles. Keep
// the same scale from the heel of the hand to the shoulder seam. Both arm
// meshes run down their own +Z, with the next joint exactly on the end cap.
export const FOREARM_MM = 680, UPPER_ARM_MM = 795;
const GUIDE_TRAVEL = 0.238, DRAW_BACK = 0.16, DRIVE = 0.27, SLIDE_TRAVEL = 0.7;

const fore = FOREARM_MM/1000, upper = UPPER_ARM_MM/1000;
const wrist = new Vector3(), shoulder = new Vector3(), elbow = new Vector3();
const direction = new Vector3(), pole = new Vector3();
const basis = new Matrix4(), inverse = new Matrix4();
const x = new Vector3(), y = new Vector3(), z = new Vector3();

function aim(segment: Object3D, from: Vector3, to: Vector3) {
  // Use a stable up vector for the wrap. The hand can roll about the shaft
  // without dragging the whole sleeve through the same rotation.
  z.subVectors(to,from).normalize();
  x.crossVectors(y.set(0,1,0.36),z).normalize();
  y.crossVectors(z,x);
  basis.makeBasis(x,y,z);
  inverse.copy(segment.parent!.matrixWorld).invert();
  segment.quaternion.setFromRotationMatrix(basis.premultiply(inverse));
  segment.updateMatrixWorld(true);
}

/** Solve in viewmodel space after the final tip alignment and inspection.
 * The shoulder is fixed to the player. The elbow swings down and out on the
 * circle where the two constant-length bones can meet. */
export function poseSpearArms(frame: WeaponFrame, guard: number) {
  for (const side of [-1,1]) {
    const hand = frame.root.getObjectByName(side < 0 ? 'hand-left' : 'hand-right')!;
    if (!hand.visible) continue;
    const arm = hand.getObjectByName('forearm')!;
    const sleeve = arm.getObjectByName('upper-arm')!;
    wrist.setFromMatrixPosition(arm.matrixWorld);
    // Left shoulder leads. The driving shoulder sits back behind the eye,
    // opening the elbow on release while leaving a bend at full extension.
    if (side < 0) shoulder.set(-0.37,-0.45,-0.26);
    else shoulder.set(0.482,-0.5,0.24);
    direction.subVectors(wrist,shoulder);
    const d = direction.length();
    direction.divideScalar(d);
    const along = (d*d + upper*upper - fore*fore)/(2*d);
    const height = Math.sqrt(Math.max(0,upper*upper - along*along));
    // Tuck the lead elbow under the raised palm. The rear elbow comes
    // in with the butt but still leaves room for the wrap and buckle.
    pole.set(side < 0 ? -0.64 + 0.2*guard : 0.915 - 0.315*guard,-1,0);
    pole.addScaledVector(direction,-pole.dot(direction)).normalize();
    elbow.copy(shoulder).addScaledVector(direction,along).addScaledVector(pole,height);
    aim(arm,wrist,elbow);
    aim(sleeve,elbow,shoulder);
  }
}

// Draw the rear fist into the ribs and raise the guide across the chest.
// In the 60° lens this puts the shaft on a 40° diagonal below the reticle.
export function guardSpear(frame: WeaponFrame, guard: number) {
  const { root } = frame;
  // Turn the cupped guide around the haft instead of folding the lead
  // wrist back against its own cuff. Keep the rear fist locked on the wrap.
  if (frame.tier === '10x') root.getObjectByName('hand-left')!.rotation.z = 0.38*guard;
  if (!guard) return;
  // Sweep left before lifting so even the wide fork clears the sightline.
  const sweep = guard*(2-guard), lift = guard**3;
  root.position.x *= 1-sweep;
  root.position.z = MathUtils.lerp(root.position.z,-0.77,sweep);
  root.position.y = MathUtils.lerp(root.position.y,-0.185,lift);
  root.rotation.y = MathUtils.lerp(root.rotation.y,0.81,sweep);
  root.rotation.x = MathUtils.lerp(root.rotation.x,0.44,lift);
  root.rotation.z *= 1-guard;
}

const tip = new Vector3(), target = new Vector3(), aimRay = new Vector3();

// Solve the line from the right hip to the fitted point at full reach.
// Include the stroke in the point's local Z, so the same aim holds while
// the shaft slides back on charge, forward on release and back to carry.
export function driveSpear(kit: WeaponAssembly, windup: number, extension: number,
  contact: Vector3, aspect: number) {
  const { root } = kit.frame;
  const guide = root.getObjectByName('hand-left')!;
  const grip = root.getObjectByName('hand-right')!;
  if (guide.visible) guide.position.z += GUIDE_TRAVEL*extension;
  // Register the rear fist, including the solo grip's forward shift.
  target.set(Math.min(1,aspect/1.65)*(guide.visible ? 0.187 : 0.207),-0.253,-0.830-grip.position.z);
  root.worldToLocal(kit.muzzleTip.getWorldPosition(tip));
  // Sight along the Slide Pole at full travel. During a heavy, the hook
  // already supplies the extended fraction. A light jab converges on the
  // shorter, retracted point as the hands approach contact.
  const free = 1-extension;
  tip.z -= DRIVE + (kit.parts.get(1)?.tipCarrier ? SLIDE_TRAVEL*free : 0);

  // Intersect the contact ray through the 60° weapon lens with the sphere
  // swept by the point. Only steer away from center for a glancing blow.
  const spread = Math.tan(Math.PI/6)*extension;
  aimRay.set(contact.x*aspect*spread,contact.y*spread,-1).normalize();
  // Follow a side hit with the grip as well as the point. Shorten the
  // reach with the turn so the butt stays inside the crook of the elbow
  // and both cuffs clear the shaft. A centered stroke has zero correction.
  target.x += 0.58*aimRay.x;
  target.y += 0.58*aimRay.y;
  target.z += 1.95*(1+aimRay.z);
  const along = target.dot(aimRay);
  aimRay.multiplyScalar(along + Math.sqrt(Math.max(0,tip.lengthSq()-target.lengthSq()+along*along))).sub(target);
  const radius = Math.hypot(tip.y,tip.z);
  const pitch = Math.asin(aimRay.y/radius) - Math.atan2(tip.y,-tip.z);
  const depth = Math.sqrt(radius*radius-aimRay.y*aimRay.y);
  const yaw = Math.atan2(tip.x,depth)-Math.atan2(aimRay.x,-aimRay.z);

  // Keep gait and breathing in carry.
  root.position.multiplyScalar(free).add(target);
  root.rotation.x = pitch + root.rotation.x*free;
  root.rotation.y = yaw + root.rotation.y*free;
  root.rotation.z *= free;
  root.translateZ(DRAW_BACK*windup*free - DRIVE*extension);
}
