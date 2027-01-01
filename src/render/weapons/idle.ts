import { Euler, MathUtils, Mesh, Quaternion, Vector3 } from 'three';
import type { SimSnapshot, WeaponId } from '../../sim';
import { SPEAR_SUPPORT_Z_MM } from './hands';
import type { WeaponAssembly } from './registry';

const { smoothstep } = MathUtils;
const wait = 7.4, duration = 1.4, fade = 0.12;
type Phase = 'waiting' | 'playing' | 'cancelling' | 'blocked';

/** Purely visual. Every frame starts from the normal carry and part hooks. */
export class WeaponIdle {
  private weapon: WeaponId = 'rifle';
  private phase: Phase = 'waiting';
  private manual = false;
  private elapsed = 0;
  private cancel = 0;
  private clock?: number;
  private breathX = 0;
  private breathY = 0;
  private weight = 0;
  private cylinderRoll = 0;
  private supportSlide = 0;
  private readonly angles = new Euler(0,0,0,'YXZ');
  private readonly turn = new Quaternion();
  private readonly offset = new Vector3();
  private readonly elbow = new Vector3();

  trigger() { this.manual = true; }

  snapshot() {
    return { weapon: this.weapon, phase: this.phase, elapsed: this.elapsed,
      progress: this.phase === 'waiting' ? 0 : this.elapsed / duration,
      weight: this.weight, breathX: this.breathX, breathY: this.breathY,
      cylinderRoll: this.cylinderRoll, supportSlide: this.supportSlide };
  }

  update(s: SimSnapshot, dt: number, interrupt: boolean) {
    const { weapon: w, player: p } = s;
    const blocked = interrupt || s.docked || s.paused || s.reducedShake ||
      !p.grounded || p.sprinting || Math.hypot(p.velocity.x,p.velocity.z) > 0.001 ||
      w.ads || w.charging || w.guarding || w.thrust || w.fit || w.drawTicks || w.lockTicks ||
      w.reloadTicks || w.cycleTicks || w.ripTicks || w.jamTicks || w.ventTicks;
    if (this.weapon !== w.active || s.reducedShake) {
      // Never transfer a discarded weapon's gesture onto the incoming kit.
      this.weapon = w.active;
      this.phase = 'blocked';
      this.elapsed = 0;
    }
    if (blocked && this.phase === 'playing') {
      this.phase = 'cancelling';
      this.cancel = 0;
    }
    if (this.phase === 'cancelling') {
      this.cancel += dt;
      if (this.cancel >= fade) {
        this.phase = 'blocked';
        this.elapsed = 0;
      }
    } else if (blocked) {
      this.phase = 'blocked';
      this.elapsed = 0;
    } else {
      if (this.phase === 'blocked') this.phase = 'waiting';
      if (this.phase === 'waiting' && this.manual) {
        this.phase = 'playing';
        this.elapsed = 0;
      }
      this.elapsed += dt;
      if (this.phase === 'waiting' && this.elapsed >= wait) {
        this.phase = 'playing';
        this.elapsed -= wait;
      }
      if (this.phase === 'playing' && this.elapsed >= duration) {
        this.phase = 'waiting';
        this.elapsed -= duration;
      }
    }
    this.manual = false;
    this.clock = this.clock === undefined ? 0 : (this.clock + dt) % 4;
    const angle = this.clock * Math.PI / 2;
    this.breathX = s.reducedShake ? 0 : 0.003 * Math.sin(2*angle);
    this.breathY = s.reducedShake ? 0 : 0.004 * Math.sin(angle);
    const blend = this.phase === 'playing' ? 1 :
      this.phase === 'cancelling' ? 1 - smoothstep(this.cancel,0,fade) : 0;
    this.weight = blend * (smoothstep(this.elapsed,0,0.6) - smoothstep(this.elapsed,0.7,duration));
    this.cylinderRoll = this.supportSlide = 0;
  }

  apply(kit: WeaponAssembly) {
    const { root } = kit.frame;
    root.position.x += this.breathX;
    root.position.y += this.breathY;
    const t = this.weight;
    if (!t && this.weapon !== 'spear') return;
    const grip = root.getObjectByName('hand-right')!;
    if (this.weapon === 'rifle') {
      this.angles.set(0.08*t,0.46*t,-0.42*t);
    } else if (this.weapon === 'revolver') {
      this.angles.set(0.028*t,0.18*t,-0.22*t);
      const drum = kit.parts.get(1)?.hooks;
      if (drum?.rollCylinder) {
        this.cylinderRoll = 1.54*t;
        drum.rollCylinder(this.cylinderRoll);
      }
    } else {
      // Keep the high tine below the row even at the top of the lift.
      const fork = kit.parts.get(2)?.id === 'stove_fork';
      this.angles.set((fork ? 0.012 : 0.048)*t,0.138*t,(fork ? -0.05 : 0.09)*t);
      const support = root.getObjectByName('hand-left')!;
      this.supportSlide = support.visible && t ? -0.014*t : 0;
      support.position.z = SPEAR_SUPPORT_Z_MM * 0.001 + this.supportSlide;
    }
    // Rotate the frame around the seated rear fist, leaving socket transforms,
    // the bolt track and telescoping carrier to their own animation hooks.
    this.turn.setFromEuler(this.angles);
    this.offset.copy(grip.position).applyQuaternion(this.turn).sub(grip.position)
      .multiply(root.scale).applyQuaternion(root.quaternion);
    root.position.sub(this.offset);
    root.quaternion.multiply(this.turn);
  }

  /** Run after the spear point and camera are aligned. The grip stays on
   * the haft. Only the forearm vertices behind the wrist wrap can move. */
  settleSleeves(kit: WeaponAssembly, tanHalfFov: number) {
    const { root } = kit.frame;
    const grip = root.getObjectByName('hand-right')!;
    // Express the resting elbows in the hefted hand spaces. Only the sleeves
    // bend, leaving both palms and all their contacts rigid on the haft.
    const clearance = 0.14 * Math.hypot(1,tanHalfFov) + 0.012;
    this.turn.invert();
    for (const hand of root.children) {
      if (!hand.visible || (hand.name !== 'hand-right' && hand.name !== 'hand-left')) continue;
      const rest = hand.getObjectByName('elbow')!.position;
      this.elbow.copy(rest).applyQuaternion(hand.quaternion).add(hand.position).sub(grip.position);
      if (hand !== grip) this.elbow.z -= this.supportSlide;
      this.elbow.applyQuaternion(this.turn).add(grip.position).sub(hand.position)
        .applyAxisAngle(axis,-hand.rotation.z).applyMatrix4(hand.matrixWorld);
      // On a long thrust the tip carries the hands away from the camera.
      // Bring the elbows down and back towards the shoulders just enough
      // for the whole 140 mm sleeve radius to clear the lower frustum plane.
      const gap = this.elbow.y - this.elbow.z*tanHalfFov + clearance;
      // Round the transition into the reach so the elbow velocity stays continuous.
      const reach = (Math.abs(gap) < 0.08 ? (gap + 0.08) ** 2 / 0.32 : Math.max(0,gap)) / (1 + tanHalfFov);
      this.elbow.y -= reach;
      this.elbow.z += reach;
      hand.worldToLocal(this.elbow).sub(rest);
      const mesh = hand.children.find(node => node instanceof Mesh) as Mesh;
      this.elbow.toArray(mesh.morphTargetInfluences!);
    }
  }
}

const axis = new Vector3(0,0,1);
