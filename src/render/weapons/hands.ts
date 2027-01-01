import { BufferAttribute, MathUtils, Mesh, Vector3 } from 'three';
import { sculptSpearHand, sculptSupportHand, sculptTriggerHand } from './gloves';
import type { ScrapKit } from './frames';
import type { WeaponFrame } from './types';

type Point = [number, number, number];
const hide = 0x382e28, leather = 0x504139, pad = 0x262322, thread = 0xb49066;
const skin = 0x9d795b, knuckle = 0xa67e5f;
export const SPEAR_SUPPORT_Z_MM = -485;

// Each wrist runs back towards its own elbow. Both hands are rigidly attached
// to the weapon so the grip never slides during thrust, recoil or cant.
function wrist(k: ScrapKit, from: Point, elbow: Point, radius: number) {
  const at = (t: number): Point => [
    from[0] + (elbow[0]-from[0])*t, from[1] + (elbow[1]-from[1])*t, from[2] + (elbow[2]-from[2])*t,
  ];
  k.rod(skin, at(0.09), elbow, radius*0.84, radius*1.59, 8);
  k.rod(0x32353c, at(0.44), at(1.01), radius*1.46, radius*1.76, 8);
  k.rod(leather, at(0.415), at(0.48), radius*1.53, radius*1.59, 8);
  k.rod(hide, from, at(0.18), radius*1.03, radius, 8);
  k.rod(pad, at(0.105), at(0.25), radius*1.13, radius*1.16, 8);
  k.rod(leather, at(0.13), at(0.226), radius*1.16, radius*1.19, 8);
  k.rod(thread, at(0.218), at(0.2265), radius*1.2, radius*1.2, 8);
  for (let i = 0; i < 5; i++) {
    const p = at(0.175);
    k.box(thread, p[0] + (i-2)*13, p[1] + radius*1.03 - Math.abs(i-2)*3, p[2], 7, 6, 5);
  }
}

export function triggerHand(frame: ScrapKit, grip: Point, revolver = false) {
  const k = frame.moving('hand-right', ...grip);
  if (k.tier !== '1x') return sculptTriggerHand(k, revolver);
  const r = revolver ? 1.34 : 1;
  wrist(k, [76*r, -24*r, 66*r], [340*r, -217*r, 352*r], 76*r);
  k.rod(hide, [66*r,-65*r,23*r], [57*r,55*r,5*r], 71*r, 62*r, 8);
  k.forging(leather, 60*r, 4*r, 48*r, 113*r, 134*r, 81*r, 22*r);
  for (let i = 0; i < 4; i++) {
    const y = (55-i*37)*r;
    const reach = (i ? -51 : -83)*r;
    k.rod(i ? pad : leather, [(78-i)*r,y,3], [(45-i)*r,y,reach], 21*r, 19*r, 8);
    k.rod(hide, [49*r,y,reach+3], [-24*r,y,reach-13], 19*r, 16*r, 8);
    k.rod(knuckle, [-19*r,y,reach-13], [-57*r,y+4,reach+9], 16*r, 13*r);
  }
  k.rod(pad, [95*r,19*r,81*r], [32*r,-39*r,93*r], 21*r, 24*r, 8);
  for (let i = 0; i < 5; i++) k.box(thread, (42+i*12)*r, (-29+i*11)*r, (116-i*3)*r, 6*r, 4*r, 4*r);
  k.rod(leather, [62*r,15*r,65*r], [-47*r,43*r,59*r], 44*r, 30*r, 8);
  k.rod(skin, [-43*r,43*r,60*r], [revolver ? -51*r : -66*r,54*r,-6], 28*r, 20*r, 8);
  return k.root;
}

// Curl four knuckles under the handguard/haft and lay the bare thumb along it.
export function shaftHand(frame: ScrapKit, grip: Point, side: -1 | 1, spear = true) {
  const k = frame.moving(side < 0 ? 'hand-left' : 'hand-right', ...grip);
  if (spear) {
    sculptSpearHand(k, side);
    const root = k.finish();
    if (k.machined) return root;
    const wrist = root.getObjectByName('wrist')!.position;
    const arm = root.getObjectByName('elbow')!.position.clone().sub(wrist);
    const length = arm.length();
    arm.normalize();
    // Three relative offsets let the elbow stay put as the shaft turns. Fade
    // from the end of the wrist wrap so even the thumb web remains rigid.
    const mesh = root.children.find(node => node instanceof Mesh) as Mesh;
    const g = mesh.geometry, p = g.getAttribute('position'), vertex = new Vector3();
    const targets = [0,1,2].map(() => new BufferAttribute(new Float32Array(p.count*3),3));
    for (let i=0; i<p.count; i++) {
      const d = vertex.fromBufferAttribute(p,i).sub(wrist).dot(arm);
      const blend = MathUtils.smoothstep(d,0.145,length);
      for (let j=0; j<3; j++) targets[j].setComponent(i,j,blend);
    }
    g.morphTargetsRelative = true;
    g.morphAttributes.position = targets;
    mesh.updateMorphTargets();
    return root;
  }
  if (k.enhanced) return sculptSupportHand(k, side);
  const s = side, r = 68;
  wrist(k, [s*104, -104, 45], [s*(s < 0 ? 643 : 475), -770, 720], 84);
  k.rod(hide, [s*75,-89,57], [s*(r+18),-11,-41], 87, 64, 8);
  k.forging(leather, s*(r+25), -45, 2, 93, 128, 157, 24);
  k.rod(pad, [s*(r+60),-71,58], [s*(r+57),-33,-52], 29, 32, 8);
  for (let i = 0; i < 4; i++) {
    const z = -69 + i*45, d = Math.abs(i-1.5)*5;
    k.rod(hide, [s*73,-75+i,z], [-s*38,-r-11+i,z], 29, 24, 8);
    k.rod(leather, [-s*29,-r-11+i,z], [-s*(r+13+i),-27-d,z], 23, 24, 8);
    k.rod(pad, [-s*(r+13),-37-d,z], [-s*(r+15),7-d,z-3], 25, 23, 8);
    k.rod(knuckle, [-s*(r+15),4-d,z-3], [-s*(r-8),47-d,z-9], 21, 17, 8);
    k.box(thread, s*(r+71), -39, z, 4, 8, 14);
  }
  k.rod(leather, [s*(r+11),-28,61], [s*(r+11),46,33], 51, 37, 8);
  k.rod(skin, [s*(r+11),42,37], [s*(r-24),r-4,-15], 34, 28, 8);
  k.rod(knuckle, [s*(r-20),r-6,-7], [s*(r-56),r-1,-65], 28, 21, 8);
  return k.root;
}

// Points on the glove are in shaft space (including the hand's slide and
// roll). The arm endpoints are in viewmodel space so the lengths and reach
// can be checked independently of camera perspective.
export function spearGripSnapshot(frame: WeaponFrame) {
  if (frame.weapon !== 'spear' || frame.tier !== '10x') return null;
  function read(name: string) {
    const hand = frame.root.getObjectByName(name)!;
    const xyz = ({x,y,z}: Vector3) => ({x,y,z});
    const mark = (id: string) => xyz(hand.getObjectByName(id)!.position.clone()
      .applyQuaternion(hand.quaternion).add(hand.position));
    const world = (id: string) => hand.getObjectByName(id)!.getWorldPosition(new Vector3());
    const wrist = world('wrist'), elbow = world('elbow'), shoulder = world('shoulder');
    return { visible: hand.visible, wrist: mark('wrist'), palm: mark('palm'),
      thumbBase: mark('thumbBase'), thumbTip: mark('thumbTip'), indexBase: mark('indexBase'),
      indexTip: mark('indexTip'), middleTip: mark('middleTip'), ringTip: mark('ringTip'), littleTip: mark('littleTip'),
      shoulderWorld: xyz(shoulder), elbowWorld: xyz(elbow), wristWorld: xyz(wrist),
      upperLength: shoulder.distanceTo(elbow), forearmLength: elbow.distanceTo(wrist) };
  }
  const guide = frame.root.getObjectByName('hand-left')!;
  return { left: read('hand-left'), right: read('hand-right'), guideSlide: guide.position.z - SPEAR_SUPPORT_Z_MM/1000 };
}
