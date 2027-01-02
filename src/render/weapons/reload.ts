import type { SimSnapshot } from '../../sim';
import type { WeaponAssembly } from './registry';
import { HarpoonReload } from './harpoonReload';
import { ReloadHand } from './reloadHand';
import { RifleReload } from './rifleReload';
import { RevolverReload } from './revolverReload';

interface ReloadCues {
  clink?: (count: number) => void;
  latch?: () => void;
  hip: number;
  stowTool: boolean;
}

const neutral = {
  phase: 'idle', active: false, feed: '', elapsedTicks: -1, seatTicks: 0,
  contact: null as string | null, contactError: null as number | null, hand: null as number[] | null,
  freshMagazine: null as number[] | null, spentMagazine: null as number[] | null,
  actionTravel: 0, actionLift: 0, actionAngle: 0, cylinderOpen: 0, cylinderAngle: 0,
  loaded: 0, spentCases: 0, emptyChambers: 0, dumped: 0, incomingRounds: 0,
  loaderTravel: null as number | null, fallingCasings: [] as { position: number[]; rotation: number[] }[],
};

/** Pure presentation. The seat is the simulation deadline, never a second
 * ammo transfer. The rack tail can be cut short by the very next input. */
export class WeaponReload {
  private arm?: ReloadHand;
  private rifle?: RifleReload;
  private revolver?: RevolverReload;
  private transfer?: { start: number; deadline: number; feed: string; loaded: number; shots: number };
  private pose = neutral;

  snapshot() { return this.pose; }

  update(kit: WeaponAssembly, rifle: WeaponAssembly, s: SimSnapshot, reach: number,
    { clink, latch, hip, stowTool }: ReloadCues) {
    if (kit.frame.tier !== '10x') return;
    const { weapon: w, tick } = s;
    const { plan } = w;
    const cylinder = kit.parts.get(1)?.hooks?.cylinder;
    this.pose = neutral;
    this.arm ??= new ReloadHand(rifle.frame.root.getObjectByName('hand-left')!);
    if (plan.weapon !== 'spear' && w.reloadTicks && plan.manualReload && plan.roundsPerSeat > 0) {
      const elapsed = plan.reloadTicks-w.reloadTicks + plan.reloadTicks*Math.floor(w.reloadSeated/plan.roundsPerSeat);
      this.transfer = { start: tick-elapsed, deadline: tick+w.reloadTicks, feed: plan.feedId,
        loaded: w.ammo[plan.weapon].loaded, shots: s.range.totalShots };
    } else {
      const t = this.transfer;
      if (!t || plan.weapon === 'spear' || plan.feedId !== t.feed || tick < t.deadline || tick >= t.deadline+30 ||
        w.ammo[plan.weapon].loaded <= t.loaded || s.range.totalShots !== t.shots ||
        w.fit || w.ads || w.lockTicks || w.drawTicks || w.ripTicks) this.transfer = undefined;
    }
    const transfer = this.transfer;
    const elapsed = transfer ? tick-transfer.start : -1;
    const seat = transfer ? tick-transfer.deadline : 0;
    if (!transfer) this.arm.reset();
    const probe = { ...neutral, feed: plan.weapon === 'spear' ? '' : plan.feedId, elapsedTicks: elapsed, seatTicks: seat };
    probe.active = !!transfer;
    if (!cylinder && this.revolver) this.revolver.reset();
    if (transfer && plan.weapon === 'rifle' && (plan.feedId === 'box_mag' || plan.feedId === 'drum_feed')) {
      this.rifle ??= new RifleReload();
      Object.assign(probe,this.rifle.pose(kit,this.arm,elapsed,seat,transfer.loaded,reach));
    } else {
      this.rifle?.reset();
      if (plan.weapon === 'revolver' && cylinder) {
        this.revolver ??= new RevolverReload();
        Object.assign(probe,this.revolver.pose(kit,cylinder,this.arm,s,elapsed,seat,transfer?.loaded ?? 0,reach,clink));
      }
    }
    const tool = rifle.parts.get(7)?.hooks;
    if (tool instanceof HarpoonReload) {
      Object.assign(probe,tool.pose(rifle.frame.root,this.arm,s,!!transfer || stowTool,hip,latch));
    }
    if (this.arm.hand.parent === kit.frame.root && this.arm.hand.visible) probe.hand = this.arm.hand.position.toArray();
    this.pose = probe;
  }

  dispose() {
    this.arm?.dispose();
    this.rifle?.dispose();
    this.revolver?.dispose();
    this.arm = this.transfer = this.rifle = this.revolver = undefined;
    this.pose = neutral;
  }
}
