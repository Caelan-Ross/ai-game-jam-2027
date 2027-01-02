import * as T from 'three';
import { EYE_HEIGHT, PLATFORM, WALK_RADIANS_PER_METRE, WALK_RAMP, rampHeight, type SimSnapshot } from '../sim';
import { makeOutfit } from './playerOutfit';
import { CATWALK, CATWALK_RAMP } from '../sim/range/annexGeometry';

const { clamp, damp, euclideanModulo, lerp, smoothstep } = T.MathUtils;
const down = new T.Vector3(0,-1,0);
const thigh = 0.447, shin = 0.436, ankle = 0.102;
type Leg = ReturnType<typeof makeOutfit>['legs'][number];

/** Distance phase, shared by the hands and movement simulation. Zero phase
 * here is a footstep. Subtracting actual displacement keeps a planted sole
 * stationary in the yard even when movement speed changes. */
export function gait(phase: number, run: number) {
  const t = euclideanModulo(phase - Math.PI/2, 2*Math.PI);
  const contact = lerp(1.1,1.38,run);
  const travel = Math.min(t,contact) / WALK_RADIANS_PER_METRE;
  const swing = Math.max(0,t-contact) / (2*Math.PI-contact);
  const arc = Math.sin(swing*Math.PI);
  const stride = contact / WALK_RADIANS_PER_METRE;
  return {
    reach: (0.5 + smoothstep(swing,0,1))*stride - travel - (0.104 + run*0.051)*Math.sin(swing*2*Math.PI),
    lift: arc*arc*(0.118 + run*0.135),
    flex: -Math.sin(swing*2*Math.PI)*(0.24 + run*0.22),
  };
}

function floor(x: number, z: number) {
  if (x >= CATWALK.min.x && x <= CATWALK.max.x && z >= CATWALK.min.z) {
    if (z <= CATWALK.max.z) return CATWALK.max.y;
    if (x >= CATWALK_RAMP.min.x) return rampHeight(CATWALK_RAMP,z);
  }
  if (x < WALK_RAMP.min.x || x > WALK_RAMP.max.x || z < PLATFORM.min.z) return 0;
  return rampHeight(WALK_RAMP,z);
}

/** A world-space lower body. Neither ADS zoom nor viewmodel FOV affects it. */
export class PlayerBody {
  readonly rig = makeOutfit();
  private axis = new T.Vector3();
  private pole = new T.Vector3();
  private direction = new T.Vector3();
  private previous = new T.Vector3(Infinity,Infinity,Infinity);
  private prevYaw = Infinity;
  private prevBrace = 0;
  private airborne = 0;
  private grounded = true;
  private move = 0;
  private run = 0;
  private sink = 0;
  private breath = 0;

  constructor() {
    this.rig.root.traverse(node => {
      if (node instanceof T.Mesh) node.castShadow = node.receiveShadow = true;
    });
  }

  private solve({ thigh: upper, shin: lower, boot, side }: Leg) {
    const axis = this.axis.subVectors(boot.position,upper.position);
    const distance = axis.length();
    axis.normalize();
    const pole = this.pole.set(side*0.33,0,-1);
    pole.addScaledVector(axis,-pole.dot(axis)).normalize();
    const along = (distance*distance + thigh*thigh - shin*shin) / (2*distance);
    const bend = Math.sqrt(Math.max(0,thigh*thigh - along*along));
    lower.position.copy(upper.position).addScaledVector(axis,along).addScaledVector(pole,bend);
    upper.quaternion.setFromUnitVectors(down,axis.subVectors(lower.position,upper.position).normalize());
    lower.quaternion.setFromUnitVectors(down,axis.subVectors(boot.position,lower.position).normalize());
  }

  update({ player: p, reducedShake }: SimSnapshot, alpha: number, dt: number) {
    const { root, torso, hips, legs } = this.rig;
    root.position.copy(p.previousPosition).lerp(p.position,alpha);
    root.rotation.y = p.yaw;
    const sin = Math.sin(p.yaw), cos = Math.cos(p.yaw);
    const speed = Math.hypot(p.velocity.x,p.velocity.z);
    const walk = Math.min(1,speed/4.1);
    this.move = damp(this.move,p.grounded ? walk : 0,17,dt);
    this.run = damp(this.run,Number(p.sprinting && p.grounded),13,dt);
    this.airborne = damp(this.airborne,Number(!p.grounded),20,dt);
    this.sink = p.grounded && !this.grounded ? 0.114 : damp(this.sink,0,12,dt);
    this.grounded = p.grounded;
    if (!reducedShake) this.breath += dt * 2.34;
    if (speed > 0.005) {
      this.direction.set((p.velocity.x*cos - p.velocity.z*sin)/speed,0,
        (p.velocity.z*cos + p.velocity.x*sin)/speed);
    }
    const phase = p.walkPhase;
    const weight = Math.sin(phase-0.24)*this.move;
    const crouch = EYE_HEIGHT - (p.eye.y-p.position.y);
    // Set the belt behind the eye. Keep the feet planted under the new
    // centre of mass and retain the existing forward drive when sprinting.
    hips.position.set(0.029*weight,0.874 - crouch - this.sink + this.move*(0.024*Math.cos(2*phase)-0.004),
      0.308 + p.brace*0.043 - this.move*0.104);
    hips.rotation.set(0,-weight*(0.096+this.run*0.06),weight*0.053);

    for (const { boot, side, thigh: upper } of legs) {
      const step = gait(phase + (side === 1 ? Math.PI : 0),this.run);
      upper.position.set(side*0.115,0,0).applyQuaternion(hips.quaternion).add(hips.position);
      const reach = step.reach*this.move;
      const x = side*(0.254 - this.move*0.077 + p.brace*0.025) + this.direction.x*reach;
      const z = (-0.118+side*0.029)*(1-this.move) + this.direction.z*reach + this.airborne*(0.245+0.091*side);
      const wx = root.position.x + cos*x + sin*z;
      const wz = root.position.z + cos*z - sin*x;
      const ground = floor(wx,wz);
      const approach = wx >= CATWALK.min.x ? CATWALK_RAMP : WALK_RAMP;
      const ramp = ground > 0 && ground < approach.max.y;
      const slope = ramp ? Math.tan(approach.degrees*Math.PI/180) : 0;
      const lift = step.lift*this.move + (0.177-side*0.063)*this.airborne;
      const base = p.grounded ? clamp(ground-root.position.y,-0.19,0.24) : 0;
      const pitch = Math.atan(slope*cos) + step.flex*this.move - 0.47*this.airborne;
      const roll = Math.atan(slope*sin);
      boot.position.set(x,base+lift+ankle*(ramp ? 1.11 : 1),z);
      boot.rotation.set(pitch,-side*(0.272-0.175*this.move),roll,'ZXY');
      // Keep both limbs within reach when the rear boot is lower on a ramp.
      const dx = x-upper.position.x, dz = z-upper.position.z;
      const length = thigh+shin-0.002;
      const limit = boot.position.y + Math.sqrt(Math.max(0,length*length-dx*dx-dz*dz));
      hips.position.y = Math.min(hips.position.y,limit-(upper.position.y-hips.position.y));
    }
    for (const leg of legs) {
      leg.thigh.position.set(leg.side*0.115,0,0).applyQuaternion(hips.quaternion).add(hips.position);
      this.solve(leg);
    }
    const breath = reducedShake ? 0 : Math.sin(this.breath);
    torso.position.copy(hips.position);
    torso.position.y += breath*0.0035;
    torso.rotation.set(-0.078*this.run - p.brace*0.092 + breath*0.009,weight*0.105,-weight*0.048);

    // The yard has a cached 2K shadow. Respiration alone is sub-texel, so
    // only changes to the stance or the world transform invalidate it.
    const moved = root.position.distanceToSquared(this.previous) > 0.000025 ||
      Math.abs(this.prevYaw-p.yaw) > 0.02 || this.prevBrace !== p.brace ||
      this.move > 0.01 || this.sink > 0.001 || this.airborne > 0.01;
    if (moved) {
      this.previous.copy(root.position);
      this.prevYaw = p.yaw;
      this.prevBrace = p.brace;
    }
    return moved;
  }

  snapshot() {
    const { hips, torso, legs } = this.rig;
    const at = (o: T.Object3D) => o.getWorldPosition(new T.Vector3()).toArray();
    return {
      hips: at(hips), lean: torso.rotation.x, twist: torso.rotation.y, jump: this.airborne,
      landing: this.sink, walk: this.move, sprint: this.run,
      legs: legs.map(l => ({ hip: at(l.thigh), knee: at(l.shin), ankle: at(l.boot), flex: l.boot.rotation.x })),
    };
  }

  // Sample the drawn geometry only on an explicit inspector request. Bounds
  // are fractions of the viewport measured downward from the top edge.
  projection(camera: T.Camera) {
    const v = new T.Vector3();
    const spans: Record<string, { top: number; bottom: number }> = {};
    this.rig.root.traverseVisible(node => {
      if (!(node instanceof T.Mesh)) return;
      const points = node.geometry.getAttribute('position');
      let top = 1, bottom = 0;
      for (let i=0; i<points.count; i++) {
        v.fromBufferAttribute(points,i).applyMatrix4(node.matrixWorld).project(camera);
        if (Math.max(Math.abs(v.x),Math.abs(v.y),Math.abs(v.z)) > 1) continue;
        top = Math.min(top,(1-v.y)/2);
        bottom = Math.max(bottom,(1-v.y)/2);
      }
      if (bottom >= top) spans[node.parent!.name] = { top, bottom };
    });
    return spans;
  }
}
