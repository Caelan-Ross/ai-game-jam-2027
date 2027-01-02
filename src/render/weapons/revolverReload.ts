import { Group, MathUtils, Quaternion, Vector3 } from 'three';
import { EJECT_TICKS, FIXED_HZ, type SimSnapshot } from '../../sim';
import { PALETTE as P, surface } from '../lowPolyFactory';
import { ScrapKit, disposeHardware } from './frames';
import { brass, ferrule, gunmetal, knurl, nickel, screw, turned } from './machining';
import type { WeaponAssembly } from './registry';
import type { ReloadHand } from './reloadHand';
import type { PartAnimHooks } from './types';

const { smoothstep } = MathUtils;
const axis = new Vector3(0,0,1);
const tau = Math.PI*2;

// Origin at the centre of the brass, rather than the primer, so a released
// case tumbles about its body. The dark open mouth distinguishes it from
// the copper-nosed live rounds on the speedloader.
function cartridge(k: ScrapKit, live: boolean) {
  const polish = surface.polished;
  turned(k,[0,0,0],24,[
    [0,-36,P.oil],[28,-36,P.oldOxide],[29,-62,P.wornEdge,polish],
    [32,-62,0xe6aa51,polish],[33,-57],[33,43,P.oldOxide],[30,45,brass],
    [30,50,nickel,polish],[34,51],[34,59,0xf7ce76,polish],[32,62],
    [24,62,P.oldOxide],[23,61],[21,62,brass],[13,62,P.oil],
    [11,60,nickel,polish],[9,63],[5,63,live ? nickel : P.oil],[0,live ? 63 : 58],
  ],live ? 0xf5c16e : 0xeaaa4c,undefined,polish);
  if (live) turned(k,[0,0,0],20,[[0,-123],[14,-118],[24,-98],[29,-79],[29,-56]],P.copper);
}

function tools() {
  const kit = new ScrapKit('10x');
  const live = kit.moving('loaded-round',0,0,0);
  const spent = kit.moving('spent-brass',0,0,0);
  cartridge(live,true);
  cartridge(spent,false);
  const loader = kit.moving('speedloader',0,0,0);
  loader.ring(gunmetal,0,0,11,116,38,22);
  loader.ring(P.pipe,0,0,23,111,91,11);
  loader.pipe(P.darkSteel,0,0,43,47,51);
  ferrule(loader,nickel,[0,0,58],49,16,24);
  knurl(loader,[0,0,42],47,16,32);
  for (let i=0; i<6; i++) {
    const a = i*tau/6;
    screw(loader,[74*Math.sin(a),74*Math.cos(a),22],9,undefined,brass);
  }
  const root = kit.finish();
  // Cartridge meshes share one geometry per finish and a single material.
  function copies(first: Group) {
    return Array.from({ length: 6 }, (_,i) => {
      const copy = i ? first.clone() : first;
      if (i) root.add(copy);
      return copy;
    });
  }
  return { root, loader: loader.root, live: copies(live.root), spent: copies(spent.root) };
}

export class RevolverReload {
  private readonly ammo = tools();
  private readonly origin = new Vector3();
  private readonly orientation = new Quaternion();
  private readonly inverse = new Quaternion();
  private readonly point = new Vector3();
  private readonly offset = new Vector3();
  private readonly spin = new Quaternion();
  private readonly tumble = new Vector3();
  private releasedAt = -1;

  reset() {
    this.ammo.root.removeFromParent();
    this.releasedAt = -1;
  }

  dispose() { disposeHardware(this.ammo.root); }

  pose(kit: WeaponAssembly, cylinder: NonNullable<PartAnimHooks['cylinder']>, arm: ReloadHand,
    s: SimSnapshot, elapsed: number, seat: number, previousLoaded: number, carryWidth: number, clink?: (count: number) => void) {
    const { yoke, drum } = cylinder;
    const { root } = kit.frame;
    const { weapon: w } = s;
    const { capacity, roundsPerSeat, reservePerRound } = w.plans.revolver;
    const { loaded, reserve } = w.ammo.revolver;
    const batch = roundsPerSeat > 1;
    const pitch = tau/capacity;
    const { live, spent, loader, root: gear } = this.ammo;
    if (gear.parent !== root) root.add(gear);
    const active = elapsed >= 0;
    const open = active ? smoothstep(elapsed,1,8) - smoothstep(seat,12,18) : 0;
    yoke.rotation.z = 1.79*open;
    const index = smoothstep(seat,batch ? 9 : 15,21);
    if (active) {
      const tuck = smoothstep(elapsed,0,9) - smoothstep(seat,18,29);
      const tip = smoothstep(elapsed,2,9) - smoothstep(elapsed,11,21);
      const lock = smoothstep(seat,15,18) - smoothstep(seat,18,22);
      // Leave room on the right for the frame while the crane swings
      // the chambers inboard. Tip just enough to spill the empties.
      root.position.x += 0.26*carryWidth*tuck;
      root.position.y += 0.018*tuck - 0.015*lock;
      root.position.z -= 0.1*tuck;
      root.rotation.z -= 0.29*tuck - 0.11*lock;
      root.rotation.x += 0.105*tip - 0.09*tuck;
      root.rotation.y += 0.105*tuck;
      // Compensate for crane rotation; the ratchet, not the hinge, indexes
      // the chambers. Between single seats, ease forward exactly one tooth.
      const advance = seat >= 0 ? (loaded-previousLoaded)*(1-index) :
        w.reloadSeated ? 1-smoothstep(w.plans.revolver.reloadTicks+seat,1,8) : 0;
      drum.rotation.z = MathUtils.lerp(drum.rotation.z,(loaded-advance)*pitch,smoothstep(elapsed,0,6))-yoke.rotation.z;
    }
    gear.position.copy(drum.position).applyQuaternion(yoke.quaternion).add(yoke.position);
    gear.quaternion.multiplyQuaternions(yoke.quaternion,drum.quaternion);
    const size = capacity === 3 ? 1.24 : 1;
    const chamber = (n: number, at: Vector3) => at.set(0.08*Math.sin(n*pitch),0.08*Math.cos(n*pitch),0.064);

    // Capture the launch transform once. Gravity is vertical in camera
    // space even while the player rolls the gun back down to feed it.
    const ejected = w.reloadEjected;
    const age = (elapsed-EJECT_TICKS)/FIXED_HZ;
    if (!ejected) this.releasedAt = -1;
    if (ejected && this.releasedAt !== s.tick-elapsed) {
      this.releasedAt = s.tick-elapsed;
      gear.getWorldPosition(this.origin);
      gear.getWorldQuaternion(this.orientation);
      if (age < 0.33) clink?.(ejected);
    }
    const fallingCasings = [];
    if (ejected && age < 0.33) {
      this.inverse.copy(gear.getWorldQuaternion(this.spin)).invert();
      gear.getWorldPosition(this.offset);
    }
    for (let i=0; i<6; i++) {
      const round = live[i], shell = spent[i];
      round.visible = i < loaded;
      round.scale.set(size,size,1);
      chamber(i+1,round.position);
      shell.visible = i < w.spentCases || (i < ejected && age < 0.33);
      if (!shell.visible) continue;
      shell.scale.set(size,size,1);
      if (!ejected) {
        chamber(loaded+i+1,shell.position);
        shell.position.z += 0.107*smoothstep(elapsed,7,EJECT_TICKS);
        shell.quaternion.identity();
        continue;
      }
      const a = (i+1)*2.4;
      const t = Math.max(0,age-i*0.004);
      const p = chamber(loaded-w.reloadSeated+i+1,this.point);
      // Fan outward around the extractor axis before gravity takes over.
      // The launch direction follows each actual chamber on a partial dump.
      p.set(p.x,p.y,0).multiplyScalar(root.scale.x).applyQuaternion(this.orientation);
      const vx = 7*p.x - 0.42 + 0.08*Math.sin(a);
      const vy = 7*p.y - 0.26 + 0.075*Math.cos(a);
      p.addScaledVector(this.tumble.copy(axis).applyQuaternion(this.orientation),0.171*root.scale.x).add(this.origin);
      p.x += vx*t;
      p.y += vy*t - 4.905*t*t;
      p.z += (0.43 + 0.1*Math.sin(a))*t;
      this.spin.copy(this.orientation).multiply(
        shell.quaternion.setFromAxisAngle(this.tumble.set(Math.sin(a),Math.cos(a),0.22).normalize(),(9+i)*t));
      fallingCasings.push({ position: p.toArray(), rotation: this.spin.toArray() });
      shell.position.copy(p).sub(this.offset).applyQuaternion(this.inverse).divideScalar(root.scale.x);
      shell.quaternion.multiplyQuaternions(this.inverse,this.spin);
    }

    // Single rounds go into the next vacant chamber. Batch loaders carry
    // only the missing rounds, including a last, reserve-limited load.
    const first = !w.reloadSeated;
    const start = batch ? -63 : first ? -12 : -15;
    // The per-round timer rolls over to its full duration on the same
    // tick as the transfer. Finish withdrawing from the previous chamber.
    const sinceSeat = seat < 0 && !first ? w.plans.revolver.reloadTicks+seat : seat;
    const withdrawing = seat >= 0 || (!first && sinceSeat < 9);
    const approach = withdrawing ? 0 : 1-smoothstep(seat,start,-6);
    const drive = withdrawing ? 0 : 1-smoothstep(seat,-6,0);
    const retract = withdrawing ? smoothstep(sinceSeat,1,9) : 0;
    const inHand = active && ((withdrawing && sinceSeat < 9) || (!withdrawing && seat >= start));
    const rounds = inHand && !withdrawing ? Math.min(roundsPerSeat,capacity-loaded,Math.floor(reserve/reservePerRound)) : 0;
    const distance = 0.209*drive + 0.103*retract;
    this.offset.set(-0.28*(approach+retract),-0.93*(approach+retract),distance);
    this.spin.copy(gear.quaternion).invert();
    this.offset.applyQuaternion(this.spin);
    for (let n=0; n<rounds; n++) {
      const round = live[loaded+n];
      round.visible = true;
      round.position.add(this.offset);
    }
    loader.visible = batch && inHand;
    loader.position.copy(this.offset);
    loader.position.z += 0.129;

    if (inHand) {
      if (batch) arm.target.set(0,0,0.257);
      else {
        chamber(withdrawing ? loaded : loaded+1,arm.target);
        arm.target.z = 0.167;
      }
      arm.target.add(this.offset).applyQuaternion(gear.quaternion).add(gear.position);
      arm.turn.setFromAxisAngle(axis,-0.23);
      // Centre a single case between the pinched fingertips, above the
      // palm. Keep the primer visible as it meets the chamber.
      if (!batch) arm.target.add(this.point.set(0,-0.043,0).applyQuaternion(arm.turn));
      arm.set(root,retract,1,batch ? 0.15 : 1-retract);
    } else if (arm.hand.parent === root) arm.reset();

    return {
      phase: !active ? 'idle' : elapsed < EJECT_TICKS ? 'open' :
        ejected && age < 0.31 && (!inHand || approach > 0.5) ? 'dump' :
        withdrawing && sinceSeat < 9 ? 'seat' : seat < start ? 'empty' :
        seat < 0 ? 'load' : seat < 12 ? 'seat' : seat < 18 ? 'close' :
        seat < 22 ? 'index' : 'recover',
      cylinderOpen: open, cylinderAngle: drum.rotation.z+yoke.rotation.z, dumped: ejected,
      loaded, spentCases: w.spentCases, emptyChambers: capacity-loaded-w.spentCases,
      fallingCasings, incomingRounds: rounds, loaderTravel: inHand ? distance : null,
      contactError: inHand && arm.hand.visible ? arm.hand.position.distanceTo(arm.target) : null,
      contact: inHand && arm.hand.visible ? batch ? 'loader' : 'round' : null,
    };
  }
}
