import { Euler, MathUtils, type Object3D, Quaternion, Vector3 } from 'three';
import { PARTS, type SimSnapshot } from '../../sim';
import type { ReloadHand } from './reloadHand';
import type { PartAnimHooks } from './types';

const { smoothstep } = MathUtils;
const tool = PARTS.rusted_harpoon.stats;
if (!('action' in tool) || tool.action !== 'impale') throw new Error('Expected a harpoon tool');
const cycle = tool.resetTicks;
// Rules ticks remaining in the four-second reset. The hand takes the shaft
// below frame, clears the outside lip, then presses it onto the rear shoe.
const release = 136, grab = 112, lift = 74, align = 50, seat = 30;

/** The actual detachable spike is both the carried spare and the loaded
 * projectile. Its grip and the left glove share a single rigid transform. */
export class HarpoonReload implements PartAnimHooks {
  private readonly straight = new Quaternion();
  private readonly roll = new Quaternion().setFromEuler(new Euler(0,0,-0.57));
  private readonly point = new Vector3();
  private readonly anchor = new Vector3();
  private deadline = -1;
  private cancelled = false;
  private seated = false;

  constructor(private readonly spike: Object3D, private readonly grip: Object3D,
    private readonly bed: Object3D, private readonly mechanism: (charge: number, open: number) => void) {}

  update(w: SimSnapshot['weapon']) {
    const left = w.toolCooldowns.rusted_harpoon ?? 0;
    // A hidden or interrupted hand can never leave a spare floating outside
    // the tray. The tool keeps its original deadline and no ammo is debited.
    this.spike.visible = left <= seat;
    this.spike.position.copy(this.bed.position);
    this.spike.quaternion.identity();
    this.mechanism(1-left/cycle,smoothstep(left,seat,seat+4));
  }

  pose(root: Object3D, arm: ReloadHand, s: SimSnapshot, busy: boolean, hip: number, latch?: () => void) {
    const { weapon: w, tick } = s;
    const left = w.toolCooldowns.rusted_harpoon ?? 0;
    if (!left || left > release) {
      this.deadline = -1;
      return;
    }
    if (this.deadline !== tick+left) {
      this.deadline = tick+left;
      this.cancelled = false;
      this.seated = false;
    }
    if (busy || s.docked || w.fit || w.drawTicks || w.active !== 'rifle' || !arm.hand.visible) this.cancelled = true;
    if (this.cancelled) {
      if (!this.seated) this.spike.visible = false;
      return;
    }

    const progress = (from: number, to: number) => smoothstep(-left,-from,-to);
    const reach = progress(release,grab) - progress(20,0);
    const present = hip * (progress(release,95) - progress(24,0));
    // Turn just enough to expose the open rail. Stay on the sight axis
    // when the player aims or shoots during the independent tool reset.
    root.position.x += 0.082*present;
    root.position.z += 0.115*present;
    root.rotation.y += 0.245*present;
    root.rotation.z -= 0.105*present;
    root.rotation.x -= 0.105*present;

    const raise = progress(grab,lift);
    const line = progress(86,align);
    const press = progress(align,seat+4);
    const lock = progress(seat+4,seat);
    const { spike, grip, bed } = this;
    if (left > seat) {
      spike.visible = left <= grab;
      // Lift on the outside of the gauge. Finish all lateral travel
      // and rotation above the runners before descending into the slot.
      spike.rotation.set(0.57*(1-line)-0.39*(1-raise),0.52*(1-line),0.18*(1-line),'YXZ');
      this.point.copy(bed.position).add(grip.position);
      this.point.x -= (0.62-0.15*raise)*(1-line);
      this.point.y += 0.155*(1-press) - 1.18*(1-raise);
      this.point.z += 0.31*(1-line) - 0.018*(1-lock);
      spike.position.copy(this.point).sub(arm.target.copy(grip.position).applyQuaternion(spike.quaternion));
    } else if (!this.seated) {
      this.seated = true;
      if (left > seat-6) latch?.();
    }

    const loosen = progress(seat,seat-5);
    const away = progress(seat-2,seat-10);
    const under = progress(23,14);
    root.worldToLocal(grip.getWorldPosition(arm.target));
    arm.turn.copy(spike.quaternion).multiply(this.roll);
    // Open outboard and come back under the tray. In the other direction
    // the palm drops off the wood before sweeping out towards the belt.
    arm.target.x = (arm.target.x-0.125*away)*smoothstep(reach,0.21,0.89);
    arm.target.y -= 0.182*away + 0.39*under;
    arm.turn.slerp(this.straight,under);
    const close = progress(119,grab)*(1-loosen);
    const spread = (progress(release,128)-progress(119,grab)) + loosen*(1-progress(10,0));
    arm.set(root,spread,reach,0,close);
    const held = left <= grab && left >= seat;
    const phase = left > grab ? 'reach' : left > lift ? 'lift' : left > align ? 'align' :
      left > seat ? 'press' : left > seat-5 ? 'seat' : 'recover';
    return {
      active: true, elapsedTicks: cycle-left, phase,
      contact: held ? 'harpoon' : null,
      contactError: held ? arm.hand.getWorldPosition(this.point).distanceTo(grip.getWorldPosition(this.anchor)) : null,
      seatTicks: seat-left,
    };
  }
}
