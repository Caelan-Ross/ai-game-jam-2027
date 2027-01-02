import * as T from 'three';
import type { EnemyPose, Role } from '../../sim/enemies/types';
import type { Vec3 } from '../../sim/types';
import { proportions } from './body';
import { type Bones, joints, sides } from './forge';
import { axle, bore, clamp, heel, punch, sight } from './hardware';

const { clamp: limit, smoothstep: ease, lerp } = T.MathUtils;
const down = new T.Vector3(0,-1,0);
const direction = new T.Vector3(), side = new T.Vector3(), hinge = new T.Vector3();
const start = new T.Vector3(), end = new T.Vector3();
const tau = 2*Math.PI;

function segment(bone: T.Bone, a: T.Vector3, b: T.Vector3, width: number) {
  direction.subVectors(b,a);
  bone.position.copy(a);
  bone.scale.set(width,direction.length()/0.4,width);
  bone.quaternion.setFromUnitVectors(down,direction.normalize());
}

// Intersection of the two reach spheres, bent toward the knee/elbow pole.
// At full reach keep a little flex so the elbow never pops through straight.
function limb(top: T.Bone, bottom: T.Bone, a: number, b: number, width: number,
  x: number, y: number, z: number, kneel = 0) {
  direction.subVectors(end,start);
  const length = limit(direction.length(),Math.abs(a-b)+0.005,a+b-0.002);
  direction.normalize();
  const along = (a*a-b*b+length*length)/(2*length);
  side.set(x,y,z);
  side.addScaledVector(direction,-side.dot(direction)).normalize();
  hinge.copy(start).addScaledVector(direction,along).addScaledVector(side,Math.sqrt(Math.max(0,a*a-along*along)));
  if (kneel) {
    // Forward shin planted, other knee under the harness. A deep cover
    // crouch folds the legs instead of driving the hip below the floor.
    side.set(Math.sign(x)*0.21*width,x < 0 ? 0.493 : 0.15, x < 0 ? 0.105 : 0.092);
    hinge.lerp(side,kneel);
  }
  segment(top,start,hinge,width);
  segment(bottom,hinge,end,width);
}

/** The controller owns travel. Embedded shafts follow the struck joint
 * through crouches, knockback, turns and the final collapse. */
export class Motion {
  readonly root = new T.Group();
  readonly fall = new T.Group();
  readonly bones = Object.fromEntries(joints.map(name => {
    const b = new T.Bone();
    b.name = name;
    return [name,b];
  })) as Bones;
  readonly skeleton: T.Skeleton;
  readonly tip = new T.Vector3();
  readonly size;
  private readonly prior = new T.Vector3();
  private lastTime = -Infinity;
  private phase = 0;
  private walk = 0;
  private dx = 0;
  private dz = 1;
  wind = 0;
  sweep = 0;
  kick = 0;
  drop = 0;

  constructor(readonly role: Role) {
    this.size = proportions(role);
    const b = this.bones;
    this.root.add(this.fall);
    this.fall.add(...joints.map(name => b[name]));
    b.head.add(b.glass);
    b.weak.add(b.pin);
    b.chest.add(b.scale,b.char,b.seam,b.hose);
    b.weapon.add(b.action,b.spade,b.feed,b.lever,b.barb);
    b.spade.position.set(...heel);
    b.hose.position.set(this.size.heavy ? 0.5 : 0.324,0.036,-0.21);
    this.skeleton = new T.Skeleton(joints.map(name => b[name]),joints.map(() => new T.Matrix4()));
  }

  update(e: EnemyPose, tick: number, alpha: number) {
    const { state, role, crouch, yaw } = e;
    const { heavy, hip, chest, rail } = this.size;
    const b = this.bones;
    const time = tick+alpha, elapsed = Math.max(0,time-e.stateSince);
    const t = limit(elapsed/Math.max(1,e.stateUntil-e.stateSince),0,1);
    const dead = state === 'dead';
    const over = state === 'recover' ? 1-ease(t,0.12,1) : 0;
    const shot = state === 'attack';
    const wind = this.wind = state === 'telegraph' ? ease(t,0,0.86) : shot ? 1 : over;
    const sinceShot = e.strike === 'hammer' ? elapsed%40 : elapsed;
    const kick = this.kick = shot ? 1-ease(sinceShot,1,11) : 0;
    const load = state === 'reload' ? Math.sin(Math.PI*t) : 0;
    const stagger = state === 'stagger' ? 1-ease(t,0.15,1) : 0;
    const locked = state === 'pinned' ? 1 : 0;
    const push = state === 'shoved' ? 1 : 0, tow = state === 'reeled' ? 1 : 0;
    const flinch = stagger+push*0.86-tow*0.62;
    const fall = this.drop = dead ? ease(elapsed,1,26) : 0;
    const broken = e.guardBroken || !!(e.statuses.shear && e.statuses.shear.until > tick);
    const brace = e.guard && !broken ? 1 : 0;
    const planted = rail ? wind : 0;
    const kneel = ease(crouch,0,heavy ? 1.1 : 0.86);
    const s = Math.sin(yaw), c = Math.cos(yaw);
    const root = this.root;
    root.position.lerpVectors(e.previousPosition,e.position,alpha);
    root.rotation.y = yaw;
    this.fall.rotation.set(-0.08*fall,0,-1.54*fall);
    this.fall.position.set(-0.18*fall,(heavy ? 0.392 : 0.294)*fall,0);

    // Apply interpolation to the root once. The simulation already included
    // the crouch and yaw in both hard points, even on an elevated perch.
    const local = (v: Vec3, out: T.Vector3) => {
      const x = v.x-e.position.x, z = v.z-e.position.z;
      return out.set(c*x-s*z,v.y-e.position.y,s*x+c*z);
    };
    local(e.head,b.head.position);
    local(e.weak,b.weak.position);
    b.neck.position.copy(b.head.position);
    b.neck.scale.setScalar(heavy ? 1.33 : 1);
    b.weak.rotation.set(0,Math.sign(b.weak.position.x)*0.18,0);
    if (role === 'brakeman') b.weak.rotation.y = -0.32;
    b.pin.rotation.z = role === 'reel_hand' ? time*0.34*wind : 0;
    b.weak.scale.setScalar(dead ? 0.001 : 1);

    const distance = Math.hypot(root.position.x-this.prior.x,root.position.z-this.prior.z);
    const speed = Math.hypot(e.position.x-e.previousPosition.x,e.position.z-e.previousPosition.z)*60;
    const run = ease(speed,1.75,4.25), stride = (heavy ? 1.23 : 1.42)+0.55*run;
    const delta = time-this.lastTime;
    const walking = !dead && !locked && !push && !tow && !stagger && !shot && state !== 'telegraph';
    const moving = walking ? ease(speed,0.02,0.42) : 0;
    const reset = delta > 12 || delta < 0 || distance > 1.25;
    this.walk = reset ? moving : lerp(this.walk,moving,1-Math.exp(-delta*0.42));
    if (moving && !reset) this.phase = (this.phase+Math.min(delta/24,distance/stride))%1;
    if (moving) {
      const x = e.position.x-e.previousPosition.x, z = e.position.z-e.previousPosition.z;
      this.dx = (c*x-s*z)*60/speed;
      this.dz = (s*x+c*z)*60/speed;
    }
    this.lastTime = time;
    this.prior.copy(root.position);
    const sway = Math.sin(this.phase*tau)*this.walk;
    const bob = (0.5+0.5*Math.cos(this.phase*2*tau))*this.walk;
    const breathe = 0.009*Math.sin((time+e.id*27)*0.073)*(1-wind)*(1-fall);
    const settle = 0.044*planted+0.062*locked+0.081*stagger;
    b.pelvis.position.set(0.036*sway,Math.max(0.27,hip-crouch-settle-bob*0.048),-0.055-0.21*kneel);
    b.pelvis.rotation.set(0,-sway*0.13,0.05*sway);
    b.chest.position.set(-0.028*flinch+0.017*sway,
      chest-crouch+0.102*kneel+breathe-settle*0.54-bob*0.024,-0.039-0.065*flinch-0.084*kneel);
    b.chest.rotation.set(0.106+crouch*0.31+this.walk*0.08-0.32*flinch+0.29*locked,
      -0.18 - 0.096*sway + 0.17*load,0.16*stagger-0.077*locked+0.04*sway);
    const target = e.aim ? local(e.aim,end) : null;
    const pitch = target ? limit(-Math.atan2(target.y-chest+crouch,Math.hypot(target.x,target.z)),-0.66,0.66) : 0;
    const aimYaw = target ? limit(Math.atan2(target.x,target.z),-0.75,0.75) : 0;
    b.head.rotation.set(pitch*wind*0.54+0.33*load-0.46*flinch+0.28*locked+breathe*3,
      (state === 'patrol' || state === 'investigate' ? 0.32*Math.sin(time*0.04) : aimYaw*wind),
      -0.11*stagger+0.025*sway+0.23*fall);
    b.guard.position.set(0.373-0.217*brace,1.06-crouch+0.331*brace+0.26*kneel,0.357+0.215*brace);
    b.guard.rotation.set(-0.28+0.25*brace,0.29-0.17*brace,broken ? -1.03 : -0.29*(1-brace));
    b.guard.scale.setScalar(broken ? 0.51 : 1);

    for (const sign of sides) {
      const boot = sign === -1 ? b.bootL : b.bootR;
      const cycle = (this.phase+(sign < 0 ? 0 : 0.5))%1;
      const swing = Math.max(0,(cycle-0.5)*2);
      // Constant world velocity for the planted half. Return on a smooth
      // arc with the other foot down, including on a backwards strafe.
      const offset = stride*(cycle < 0.5 ? 0.25-cycle : ease(swing,0,1)*0.5-0.25)*this.walk;
      const lift = Math.sin(Math.PI*swing)*this.walk;
      boot.position.set(sign*(this.size.stance+0.066*locked+0.04*planted)+this.dx*offset,
        0.1+(0.147+0.079*run)*lift,
        sign*(0.091+0.085*planted+0.09*push)*(1-this.walk)+offset*this.dz+0.123*locked);
      boot.position.z = lerp(boot.position.z,sign < 0 ? 0.16 : -0.38,kneel);
      boot.position.x += sign*kneel*0.044;
      boot.rotation.set(lift*(0.42-swing*0.7),sign*0.136,0);
      boot.scale.set(heavy ? 1.31 : 1,1,heavy ? 1.2 : 1);
      start.copy(b.pelvis.position);
      start.x += sign*(heavy ? 0.19 : 0.128);
      end.copy(boot.position);
      limb(sign < 0 ? b.thighL : b.thighR,sign < 0 ? b.shinL : b.shinR,
        this.size.thigh,this.size.shin,heavy ? 1.31 : 1,0.21*sign,0,1,kneel);
    }
    this.weapon(e,t,wind,kick,load,flinch,locked,sway,pitch,aimYaw);
    if (heavy) segment(b.link,b.cuffR.position,b.guard.position,1.35);
    if (role === 'brakeman') segment(b.link,b.shinL.position,b.weak.position,1);
    this.status(e,tick);
    this.root.updateMatrixWorld(true);
    if (e.strike === 'lance' && role === 'flame_captain') this.tip.set(-0.191,-0.049,0.633);
    else this.tip.set(...bore[role]);
    if (role === 'pipe_captain') this.tip.z += b.action.position.z;
    this.tip.applyMatrix4(b.weapon.matrixWorld);
  }

  private weapon(e: EnemyPose,t: number,wind: number,kick: number,load: number,
    flinch: number,locked: number,sway: number,pitch: number,aimYaw: number) {
    const { role, crouch, strike, state } = e;
    const { heavy, arm, forearm, shoulder } = this.size;
    const b = this.bones, gun = b.weapon;
    const pistol = role === 'bell_runner' || role === 'brakeman';
    const pole = role === 'pipe_captain', hammer = role === 'rail_captain';
    const short = strike === 'barb';
    const anchored = hammer && e.cycle >= 2 && e.coverId !== null;
    const release = anchored && state === 'recover' && e.stateUntil-e.stateSince === 120;
    const torch = strike === 'lance';
    const high = strike === 'choke';
    const sweep = this.sweep = torch && state === 'attack' ? (Math.min(36,t*(e.stateUntil-e.stateSince))-18)*Math.PI/120 : 0;
    const recoil = kick*(hammer ? anchored ? 0.036 : 0.561 : pole || torch ? 0 : 0.216);
    gun.rotation.set(lerp((role === 'reel_hand' ? 0.12 : 0.28)+0.09*sway,pitch,wind)-0.71*load-recoil+0.39*locked+0.26*flinch,
      lerp(0.43,aimYaw,wind)+sweep-0.41*load+(short ? 0.54*(1-wind) : 0),0.07*sway-0.64*load,'YXZ');
    if (e.carry) {
      const { fold,yaw,lift } = e.carry;
      gun.rotation.y = lerp(gun.rotation.y,yaw,fold);
      gun.rotation.x = lerp(gun.rotation.x,-0.09-0.32*load+0.06*sway,fold);
      gun.rotation.x = lerp(gun.rotation.x,Math.min(gun.rotation.x,pitch),lift);
      // The magazine must drop vertically when the gun is alongside a wall.
      gun.rotation.z *= 1-0.88*fold;
    }
    const seat = axle[role];
    if (seat) {
      gun.position.copy(b.weak.position).sub(end.set(...seat).applyQuaternion(gun.quaternion));
    } else {
      gun.position.set(heavy ? -0.34 : -0.24,
        (heavy ? 1.29 : 1.187)-0.797*crouch+(torch ? -0.086 : high ? 0.281 : 0.178)*wind,
        0.345+wind*0.081-recoil*0.22+0.19*(pole ? kick : 0)-0.065*load);
      if (e.carry) {
        const { fold,lip,lift,reach,yaw } = e.carry;
        const nx = -Math.cos(yaw), nz = Math.sin(yaw);
        const offset = Math.max(0,gun.position.x*nx+gun.position.z*nz-reach+0.11)*fold;
        gun.position.x -= nx*offset;
        gun.position.z -= nz*offset;
        gun.position.y = lerp(gun.position.y,Math.max(gun.position.y,lip+0.285),lift);
      }
    }
    gun.scale.setScalar(1-0.999*ease(this.drop,0.33,0.88));
    b.spade.rotation.x = 1.353*wind;
    b.feed.position.set(0,-0.197*load,0.08*load);
    if (pistol) {
      b.action.rotation.z = (role === 'bell_runner' ? 3 : 1)*tau*wind;
      b.action.position.x = -0.164*load;
      b.feed.position.set(-0.173,-0.012,0.11+0.125*load);
      b.feed.scale.setScalar(load);
      b.lever.position.set(...punch);
      b.lever.rotation.x = 1.67*(1-wind);
      if (role === 'bell_runner') {
        b.lever.position.set(-0.106,0.014,0.046);
        b.lever.rotation.set(0,0,b.action.rotation.z);
      }
    } else if (pole) {
      const travel = (short ? 0.045 : 0.938)*wind + kick*(short ? 0.084 : 0.65);
      b.action.position.z = travel;
      b.barb.position.z = 0.605;
      b.barb.scale.z = 0.38+0.72*travel;
    } else if (hammer) {
      b.action.position.z = -0.157*kick;
      b.lever.position.set(...clamp);
      const pulls = release ? Math.sin(t*3*Math.PI)**2 : 0;
      const latch = release ? 1-ease(t,0.89,1) : anchored ? wind : 0;
      b.lever.rotation.z = 0.08+1.63*latch-0.54*pulls;
      if (release) b.spade.rotation.x = latch*1.35;
    } else if (role === 'fan_gunner') {
      b.lever.position.set(...sight);
      b.lever.rotation.x = -1.22*(1-wind);
    } else if (role === 'reel_hand') {
      b.action.position.set(-0.224,-0.178,0.039);
      b.action.rotation.z = tau*wind;
      b.barb.scale.setScalar(state === 'attack' ? 0.001 : 1);
    }
    b.hose.rotation.x = (torch ? -0.65 : high ? -0.81 : -0.29)*wind;
    for (const s of sides) {
      const main = s < 0, hand = main ? b.handL : b.handR;
      start.set(s*shoulder,heavy ? 0.137 : 0.118,0);
      start.applyQuaternion(b.chest.quaternion).add(b.chest.position);
      if (main) end.set(0,pole ? 0 : -0.147,pole ? -0.196 : -0.089);
      else end.set(pistol ? 0.083 : 0.065,pole ? 0 : -0.108,pistol ? -0.024 : 0.167);
      end.applyQuaternion(gun.quaternion).add(gun.position);
      if (!main && load) {
        // Draw from the belt before pushing the batch up into its seat.
        direction.copy(b.feed.position).add(side.set(0.089,-0.108,0));
        direction.applyQuaternion(gun.quaternion).add(gun.position);
        end.lerp(direction,load);
      }
      if (this.drop > 0) end.lerp(direction.set(s*0.42,0.94,0.205+s*0.1),this.drop);
      // The shoulder rolls forward before the palm reaches along the grip.
      direction.subVectors(end,start);
      const reach = arm+forearm-0.003, extra = direction.length()-reach;
      if (extra > 0) {
        direction.normalize();
        start.addScaledVector(direction,Math.min(0.083,extra));
        end.copy(start).addScaledVector(direction,reach);
      }
      hand.position.copy(end);
      hand.quaternion.copy(gun.quaternion);
      hand.scale.setScalar(heavy ? 1.24 : 1);
      limb(main ? b.armL : b.armR,main ? b.cuffL : b.cuffR,
        arm,forearm,heavy ? 1.34 : 1,0.7*s,-0.95,-0.42);
    }
  }

  private status(e: EnemyPose,tick: number) {
    const b = this.bones, z = this.size.heavy ? 0.28 : 0.204;
    for (const [bone, status] of [[b.char,e.statuses.scorch],[b.scale,e.statuses.rust],[b.seam,e.statuses.shear]] as const) {
      bone.scale.setScalar(status && status.until > tick && e.state !== 'dead' ? 1 : 0);
    }
    b.char.position.set(0.089,0.038,z);
    b.scale.position.set(-0.092,-0.076,z);
    b.seam.position.set(-0.032,0.078,z+0.016);
  }
}
