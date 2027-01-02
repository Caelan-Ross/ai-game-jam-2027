import { Matrix4, Vector3, type Object3D } from 'three';
import type { WeaponFrame } from './types';
import type { WeaponAssembly } from './registry';

// In this viewmodel the glove spans about 18 cm across four knuckles. Keep
// the same scale from the heel of the hand to the shoulder seam. Both arm
// meshes run down their own +Z, with the next joint exactly on the end cap.
export const FOREARM_MM = 680, UPPER_ARM_MM = 795;
const GUIDE_TRAVEL = 0.238;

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
    if (side < 0) shoulder.set(-0.37,-0.45,-0.195);
    else shoulder.set(0.445,-0.621,0.18);
    direction.subVectors(wrist,shoulder);
    const d = direction.length();
    direction.divideScalar(d);
    const along = (d*d + upper*upper - fore*fore)/(2*d);
    const height = Math.sqrt(Math.max(0,upper*upper - along*along));
    // Flare the rear elbow in carry, then tuck it as the butt
    // sweeps across the cuff. The guide keeps its own pole throughout.
    pole.set(side < 0 ? -0.64 : 1.06 - 0.6*guard,-1,0);
    pole.addScaledVector(direction,-pole.dot(direction)).normalize();
    elbow.copy(shoulder).addScaledVector(direction,along).addScaledVector(pole,height);
    aim(arm,wrist,elbow);
    aim(sleeve,elbow,shoulder);
  }
}

const tip = new Vector3(), target = new Vector3(), aimRay = new Vector3();

/** The rear hand drives the grip while the guide lets the shaft run through
 * it. Aim by the fitted tip (including a moving carrier), so a bent point
 * never drags the entire rig sideways or overextends the lead elbow. */
export function driveSpear(kit: WeaponAssembly, extension: number, solo: boolean, contact: Vector3, aspect: number) {
  const { root } = kit.frame;
  root.worldToLocal(kit.muzzleTip.getWorldPosition(tip));
  const guide = root.getObjectByName('hand-left')!;
  if (!solo) guide.position.z += GUIDE_TRAVEL*extension;
  target.set(solo ? 0.17 : 0.08,-0.27,solo ? -1.325 : -1.306);
  // Intersect the target pixel's ray through the 60° weapon lens with
  // the sphere swept by the fitted tip about the driven handle. This
  // resolves forgiving side contacts without pulling the eye off target.
  const spread = Math.tan(Math.PI/6);
  aimRay.set(contact.x*aspect*spread,contact.y*spread,-1).normalize();
  const along = target.dot(aimRay);
  aimRay.multiplyScalar(along + Math.sqrt(Math.max(0,tip.lengthSq()-target.lengthSq()+along*along))).sub(target);
  const radius = Math.hypot(tip.y,tip.z);
  const pitch = Math.asin(aimRay.y/radius) - Math.atan2(tip.y,-tip.z);
  const depth = Math.sqrt(radius*radius-aimRay.y*aimRay.y);
  const yaw = Math.atan2(tip.x,depth)-Math.atan2(aimRay.x,-aimRay.z);
  root.position.lerp(target,extension);
  root.rotation.x += (pitch-root.rotation.x)*extension;
  root.rotation.y += (yaw-root.rotation.y)*extension;
  root.rotation.z *= 1-extension;
}
