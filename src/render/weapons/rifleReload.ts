import { Euler, Group, MathUtils, Object3D, Quaternion, Vector3 } from 'three';
import { FIXED_HZ } from '../../sim';
import { PALETTE as P } from '../lowPolyFactory';
import { ScrapKit, disposeHardware } from './frames';
import { turned } from './machining';
import type { WeaponAssembly } from './registry';
import type { ReloadHand } from './reloadHand';

const { smoothstep } = MathUtils;

// Durations in seconds relative to the final seat. Match the four rack
// transients in rangeAudio, including the short pause with the breech open.
function workAction(handle: Object3D, age: number) {
  const lift = smoothstep(age,0.149,0.198) - smoothstep(age,0.299,0.35);
  const pull = smoothstep(age,0.198,0.245) - smoothstep(age,0.258,0.299);
  const moving = handle.parent!;
  if (handle.name === 'bolt-grip') {
    moving.rotation.z = -0.89*lift;
    moving.position.z = 0.078 + 0.183*pull;
  } else if (handle.name === 'ratchet-grip') {
    moving.rotation.z += 1.17*lift + 0.32*pull;
  } else {
    moving.rotation.z = 0.31*lift;
    moving.position.z = 0.099 + 0.167*pull;
  }
  const rest = handle.name === 'bolt-grip' ? 0.078 : handle.name === 'ram-grip' ? 0.099 : moving.position.z;
  return { lift, travel: moving.position.z-rest };
}

function feedRound() {
  const kit = new ScrapKit('10x');
  turned(kit,[0,20,0],20,[[0,-61],[11,-48],[14,-29,P.brass],[16,-23,0xf1b755],
    [16,41,P.oldOxide],[14,43,P.brass],[17,46],[17,51],[7,51,P.wornEdge],[0,51]],P.copper);
  return kit.finish();
}

export class RifleReload {
  private readonly looseRound = feedRound();
  private readonly angles = new Euler();
  private readonly palm = new Vector3();
  private readonly grip = new Vector3();
  private readonly wrist = new Quaternion();
  private readonly wristFromFlick = new Quaternion();
  private spent?: Group;
  private mounted?: Group;

  reset() {
    if (!this.mounted) return;
    this.mounted.position.set(0,0,0);
    this.mounted.rotation.set(0,0,0);
    this.mounted.visible = true;
    this.looseRound.removeFromParent();
    this.looseRound.position.set(0,0,0);
    this.looseRound.quaternion.identity();
    this.looseRound.visible = true;
    this.spent?.removeFromParent();
    this.spent = this.mounted = undefined;
  }

  dispose() {
    this.reset();
    disposeHardware(this.looseRound);
  }

  pose(kit: WeaponAssembly, arm: ReloadHand, elapsed: number, seat: number, loaded: number, carryWidth: number) {
    const { root } = kit.frame;
    const feed = kit.parts.get(3)!;
    const fresh = feed.root;
    const drum = feed.id === 'drum_feed';
    if (!this.spent || this.mounted !== fresh) {
      this.reset();
      this.mounted = fresh;
      // Two independent rigid bodies. Only the fitted magazine owns the
      // shared GPU resources, so discard the clone before changing fittings.
      this.spent = fresh.clone();
      this.spent.name = 'discarded-' + feed.id;
      if (loaded) this.spent.add(this.looseRound.clone());
      fresh.parent!.add(this.spent,this.looseRound);
    }
    const spent = this.spent;
    const release = drum ? 31 : 23;
    const drawStart = drum ? -78 : -39;
    const present = smoothstep(elapsed,0,15) - smoothstep(seat,20,30);
    const rack = smoothstep(seat,1,11) - smoothstep(seat,20,30);
    const rock = smoothstep(elapsed,release-1,release+15)*(1-smoothstep(seat,drawStart,-8));
    const slap = smoothstep(seat,-2,0) - smoothstep(seat,0,4);
    // Tuck the stock outboard and dip the muzzle. A modest roll exposes
    // the feed without swinging the barrel across the reticle. Level the
    // action for the pull, then blend straight back into the carry pose.
    root.position.x += carryWidth*(0.34*present - 0.08*rack);
    root.position.y += 0.131*present - 0.07*rack + 0.013*slap - 0.012*rock;
    root.position.z -= 0.214*present - 0.074*rack;
    root.rotation.z += -0.36*present + 0.28*rack;
    root.rotation.y += 0.301*present - 0.105*rack + 0.025*rock;
    root.rotation.x += -0.305*present + 0.15*rack - 0.045*rock;

    const pull = smoothstep(elapsed,9,release);
    // Keep the feed lips on the socket axis until they clear the collar.
    const twist = smoothstep(pull,0.36,1);
    const drop = Math.max(0,elapsed-release)/FIXED_HZ;
    const below = drum ? -0.224 : -0.247;
    spent.visible = drop < 0.37;
    spent.position.set(-0.093*twist,below*pull,0.07*twist);
    if (drop) {
      // Gravity points down irrespective of how far the magwell is canted.
      this.palm.set(-1.06*drop,-0.46*drop-4.905*drop*drop,0.14*drop);
      spent.position.add(this.palm.applyQuaternion(this.wrist.copy(root.quaternion).invert()));
    }
    spent.rotation.set(0.17*twist + 3.4*drop,-0.2*twist - 3.1*drop,-0.28*twist - 4.7*drop);

    const align = 1-smoothstep(seat,drawStart,-12);
    const insert = 1-smoothstep(seat,-11,0);
    fresh.visible = seat >= drawStart;
    fresh.position.set(-0.33*align, -0.155*insert - 0.75*align, 0.056*align);
    fresh.rotation.set(-0.14*align,0.42*align, -0.23*align);
    const winding = fresh.getObjectByName('winding-key');
    if (winding) winding.rotation.z = -Math.PI*(1-smoothstep(seat,-26,0));

    const grip = elapsed <= release ? spent : fresh;
    this.looseRound.visible = fresh.visible && seat < 0;
    this.looseRound.position.copy(fresh.position);
    this.looseRound.quaternion.copy(fresh.quaternion);
    const socket = fresh.parent!;
    // Cup the wider drum from below, with a wider spread between
    // thumb and fingertips, rather than pinching through its side wall.
    const curl = drum ? 0.02 : 1.45;
    this.grip.set(drum ? -0.01 : 0,drum ? -0.229 : -0.172,drum ? -0.004 : 0.018);
    arm.target.copy(this.grip).applyQuaternion(grip.quaternion).add(grip.position).add(socket.position);
    arm.turn.copy(grip.quaternion).multiply(this.wrist.setFromEuler(this.angles.set(curl,0,0)));
    // Flick the old body clear; the empty hand dips below the screen before
    // coming up with a full magazine. Don't carry the discarded spin over.
    if (elapsed > release && seat < drawStart) {
      const t = smoothstep(elapsed,release,elapsed-seat+drawStart);
      const flick = this.angles.set(0.17,-0.2,-0.28);
      this.palm.set(-0.093,below,0.07).add(socket.position).add(this.grip.applyEuler(flick));
      arm.target.lerp(this.palm,1-t);
      arm.turn.slerp(this.wrist.premultiply(this.wristFromFlick.setFromEuler(flick)),1-t);
    }

    const handle = kit.parts.get(1)?.hooks?.chargingHandle;
    const action = handle && seat > 0 ? workAction(handle,seat/FIXED_HZ) : null;
    const grab = smoothstep(seat,2,9);
    const reach = smoothstep(elapsed,0,9) - smoothstep(seat,21,30);
    if (handle && grab > 0) {
      // Work from the actual moving grip rather than duplicating a curve for
      // the fingertips. Bolt lift changes both the reach and the wrist angle.
      this.palm.copy(handle.position);
      for (let node = handle.parent; node && node !== root; node = node.parent) {
        this.palm.applyQuaternion(node.quaternion).add(node.position);
      }
      arm.target.lerp(this.palm,grab);
      arm.target.x -= 0.126*Math.sin(Math.PI*grab);
      arm.target.z += 0.083*Math.sin(Math.PI*grab);
      arm.turn.slerp(this.wrist.setFromEuler(this.angles.set(0.06,-0.18,-0.17+(action?.lift ?? 0)*0.21)),grab);
    }
    const transit = Math.sin(Math.PI*reach);
    arm.target.y -= 0.235*transit;
    arm.target.x -= 0.125*transit;
    const open = Math.max(transit,Math.sin(Math.PI*grab),
      smoothstep(elapsed,release,release+4)*(1-smoothstep(seat,drawStart,drawStart+5)));
    const spread = drum ? Math.max(open,0.67*(1-grab)*reach) : open;
    arm.set(root,spread,reach,handle?.name === 'bolt-grip' ? grab*(1-open)*0.76 : 0);
    const held = reach === 1 && open < 0.001 && arm.hand.visible;
    const contact = held ? grab === 1 ? 'action' : grip === spent ? 'spent' : 'fresh' : null;
    return {
      phase: elapsed < 9 ? 'reach' : elapsed <= release ? 'withdraw' : seat < drawStart ? 'discard' :
        seat < -11 ? 'draw' : seat < 0 ? 'insert' : seat < 3 ? 'seat' : seat <= 21 ? 'rack' : 'recover',
      contact, contactError: contact ? arm.hand.position.distanceTo(arm.target) : null,
      spentMagazine: spent.visible ? spent.position.toArray() : null,
      freshMagazine: fresh.visible ? fresh.position.toArray() : null,
      actionTravel: action?.travel ?? 0,
      actionLift: action?.lift ?? 0, actionAngle: handle?.parent?.rotation.z ?? 0,
    };
  }
}
