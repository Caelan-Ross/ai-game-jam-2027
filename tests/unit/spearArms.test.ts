import { Mesh, PerspectiveCamera, Raycaster, Vector2, Vector3, type Object3D } from 'three';
import { expect, it } from 'vitest';
import { ViewmodelRenderer } from '../../src/render/viewmodelRenderer';
import { spearGripSnapshot } from '../../src/render/weapons/hands';
import { DEG, GameSim, type SimInput } from '../../src/sim';

type Grips = NonNullable<ReturnType<typeof spearGripSnapshot>>;
const point = (v: Grips['left']['wrist']) => new Vector3().copy(v);
const reach = (h: Grips['left']) => point(h.wristWorld).distanceTo(h.shoulderWorld);

// The center of each digit's end cap is a mesh vertex. Its face normal
// measures the last phalanx, even when the fingertip sits above the palm
// but curls back down or across the shaft.
function markerNormal(group: Object3D, marker: string) {
  const mesh = group.children.find(child => child instanceof Mesh) as Mesh;
  const p = group.getObjectByName(marker)!.position;
  const v = new Vector3();
  for (let i=0; i<mesh.geometry.attributes.position.count; i++) {
    if (mesh.getVertexPosition(i,v).distanceTo(p) < 1e-6) {
      return v.fromBufferAttribute(mesh.geometry.attributes.normal,i).applyQuaternion(group.quaternion);
    }
  }
  throw new Error(group.name+' has no vertex at '+marker);
}

it('measures the 10× cradle, opposed fingers and leading thumb on the actual glove and sleeve meshes', () => {
  const sim = new GameSim(), view = new ViewmodelRenderer('10x');
  expect(spearGripSnapshot(view.assembly.frame)).toBeNull();
  sim.step({ switchTo: 'spear' });
  for (let i=0; i<30; i++) sim.step();
  view.update(sim.getSnapshot(),16/9,0);
  const { frame } = view.assembly;
  for (const side of ['left','right']) {
    const hand = frame.root.getObjectByName('hand-'+side)!;
    for (const id of ['palm','thumbBase','thumbTip','indexBase','indexTip','middleTip','ringTip','littleTip']) {
      markerNormal(hand,id);
    }
    const forearm = hand.getObjectByName('forearm')!, upper = hand.getObjectByName('upper-arm')!;
    expect(forearm.position).toEqual(hand.getObjectByName('wrist')!.position);
    expect(upper.position).toEqual(forearm.getObjectByName('elbow')!.position);
    markerNormal(forearm,'elbow');
    markerNormal(upper,'shoulder');
    hand.traverse(node => {
      expect(node.scale.toArray()).toEqual([1,1,1]);
      if (node instanceof Mesh) expect(node.geometry.morphAttributes.position).toBeUndefined();
    });
  }
  const { left } = spearGripSnapshot(frame)!;
  expect(left.palm.y).toBeLessThan(-0.1);
  expect(left.thumbTip.x).toBeLessThan(-0.035);
  expect(left.thumbTip.y-left.thumbBase.y).toBeGreaterThan(0.12);
  expect(left.indexBase.y).toBeLessThan(-0.08);
  expect(left.indexBase.x).toBeGreaterThan(0);
  for (const tip of [left.indexTip,left.middleTip,left.ringTip,left.littleTip]) {
    expect(tip.y).toBeGreaterThan(0.06);
    expect(tip.x-left.thumbTip.x).toBeGreaterThan(0.035);
  }
  for (const solo of [false,true]) {
    view.setDualWield(solo);
    view.update(sim.getSnapshot(),16/9,0);
    const hand = spearGripSnapshot(frame)!.right;
    const glove = frame.root.getObjectByName('hand-right')!;
    expect(hand.palm.x).toBeGreaterThan(0.025);
    expect(hand.palm.y).toBeLessThan(-0.1);
    expect(hand.indexBase.x).toBeGreaterThan(0);
    expect(hand.indexBase.y).toBeLessThan(-0.09);
    expect(hand.thumbTip.y).toBeGreaterThan(0.075);
    expect(Math.abs(hand.thumbTip.x)).toBeLessThan(0.02);
    expect(markerNormal(glove,'thumbTip').z).toBeLessThan(-0.9);
    expect(hand.thumbTip.z).toBeLessThan(hand.thumbBase.z-0.1);
    expect(hand.thumbTip.z).toBeLessThan(hand.indexTip.z-0.025);
    for (const id of ['indexTip','middleTip','ringTip','littleTip'] as const) {
      const tip = hand[id];
      expect(markerNormal(glove,id).y).toBeGreaterThan(0.85);
      expect(tip.x).toBeLessThan(-0.055);
      expect(tip.y-hand.indexBase.y).toBeGreaterThan(0.12);
    }
  }
  view.dispose();
});

const fittings = [
  ['track_haft','rusted_spike'], ['piston_haft','crook_barb'],
  ['slide_pole','stove_fork'], ['dock_haft','breaker_wedge'],
];

function fittedSpear(haft: string, tip: string) {
  const sim = new GameSim();
  sim.jumpToState('at-vise');
  expect(sim.dockVise()).toBe(true);
  if (haft !== 'track_haft') expect(sim.equipBenchPart('spear',1,haft).ok).toBe(true);
  sim.undockVise();
  if (tip !== 'rusted_spike') {
    expect(sim.equipFieldPart('spear',2,tip).ok).toBe(true);
    for (let i=0; i<18; i++) sim.step();
  }
  sim.jumpToState('firing-line');
  sim.step({ switchTo: 'spear' });
  return sim;
}

it.each(fittings)('braces the 10× %s / %s diagonally and sweeps clear of the reticle', (haft,tip) => {
  const view = new ViewmodelRenderer('10x'), ray = new Raycaster();
  for (const aspect of [16/9,4/3]) for (const solo of [false,true]) {
    const sim = fittedSpear(haft,tip);
    sim.reducedShake = true;
    view.setDualWield(solo);
    const plan = sim.getSnapshot().weapon.plans.spear;
    for (let i=0; i<plan.drawTicks; i++) sim.step();
    view.update(sim.getSnapshot(),aspect,0);
    const { root } = view.assembly.frame;
    const guide = root.getObjectByName('hand-left')!, grip = root.getObjectByName('hand-right')!;
    const carry = root.quaternion.clone(), rest = root.position.clone();
    function step(ads: boolean) {
      const previous = root.quaternion.clone();
      sim.step({ ads });
      const state = sim.getSnapshot();
      // The wide tines can pass through center between simulation ticks.
      const samples = aspect === 16/9 ? 3 : 1;
      for (let i=0; i<samples; i++) {
        view.update(state,aspect,1/(60*samples));
        ray.setFromCamera(new Vector2(),view.camera);
        root.traverseVisible(node => {
          if (node instanceof Mesh) expect(ray.intersectObject(node,false)).toHaveLength(0);
        });
      }
      expect(root.quaternion.angleTo(previous)).toBeLessThan(0.2);
    }
    for (let i=0; i<9; i++) step(true);
    const guard = root.quaternion.clone();
    step(true);
    expect(root.quaternion.angleTo(guard)).toBeLessThan(1e-6);
    expect(guide.visible).toBe(!solo);
    const front = guide.getWorldPosition(new Vector3()), rear = grip.getWorldPosition(new Vector3());
    if (!solo) {
      const palm = guide.getObjectByName('palm')!.getWorldPosition(new Vector3());
      expect(front.y-palm.y).toBeGreaterThan(0.09);
    }
    // Use pixels on both axes. Raw NDC would stretch the angle on wide displays.
    front.project(view.camera);
    rear.project(view.camera);
    const angle = Math.atan2(front.y-rear.y,(rear.x-front.x)*aspect)/DEG;
    expect(angle).toBeGreaterThan(35);
    expect(angle).toBeLessThan(45);
    expect(front.x*aspect).toBeLessThan(-0.4);
    expect(front.y).toBeGreaterThan(0);
    expect(rear.x*aspect).toBeGreaterThan(0.2);
    expect(rear.y).toBeLessThan(-0.55);
    for (let i=0; i<9; i++) step(false);
    expect(root.quaternion.angleTo(carry)).toBeLessThan(1e-6);
    expect(root.position.distanceTo(rest)).toBeLessThan(1e-7);
    expect(guide.rotation.z).toBeCloseTo(0,7);
  }
  view.dispose();
});

it('reverses a partial guard and lets a fast Dock Haft jab take over before the block fully lowers', () => {
  const view = new ViewmodelRenderer('10x'), sim = fittedSpear('dock_haft','breaker_wedge');
  sim.reducedShake = true;
  const { drawTicks, contactTicks } = sim.getSnapshot().weapon.plans.spear;
  const step = (input: SimInput = {}) => {
    sim.step(input);
    view.update(sim.getSnapshot(),16/9,1/60);
    return view.assembly.frame.root;
  };
  for (let i=0; i<drawTicks; i++) step();
  const carry = step().quaternion.clone();
  for (let i=0; i<4; i++) step({ ads:true });
  const partway = step({ ads:true }).quaternion.clone();
  expect(partway.angleTo(carry)).toBeGreaterThan(0.3);
  step();
  expect(step({ ads:true }).quaternion.angleTo(partway)).toBeLessThan(1e-6);
  for (let i=0; i<5; i++) step({ ads:true });
  step({ ads:true, primaryPressed:true });
  for (let i=0; i<contactTicks; i++) step();
  expect(sim.getSnapshot().weapon.thrust?.progress).toBe(1);
  expect(Math.hypot(view.muzzle.x,view.muzzle.y)).toBeLessThan(1e-6);
  expect(view.assembly.frame.root.getObjectByName('hand-left')!.rotation.z).toBe(0);
  view.dispose();
});

it.each(fittings)('draws and drives the 10× %s / %s along one forward line at both aspect ratios', (haft,tip) => {
  const view = new ViewmodelRenderer('10x');
  for (const aspect of [16/9,4/3]) for (const solo of [false,true]) {
    const sim = fittedSpear(haft,tip);
    // Isolate the stroke from the independent breathing figure eight.
    sim.reducedShake = true;
    view.setDualWield(solo);
    const plan = sim.getSnapshot().weapon.plans.spear;
    for (let i=0; i<plan.drawTicks; i++) sim.step();
    view.update(sim.getSnapshot(),aspect,1);
    const { frame, muzzleTip } = view.assembly;
    const rest = spearGripSnapshot(frame)!;
    const axis = new Vector3(0,0,1).applyQuaternion(frame.root.quaternion);
    const butt = new Vector3(0,0,0.75).applyMatrix4(frame.root.matrixWorld);
    expect(butt.x).toBeGreaterThan(0.17);
    expect(butt.x).toBeLessThan(rest.right.wristWorld.x);
    expect(butt.y).toBeLessThan(rest.right.wristWorld.y);
    expect(axis.z).toBeGreaterThan(0.96);
    expect(view.muzzle.x).toBeGreaterThan(0);
    expect(view.muzzle.x).toBeLessThan(0.16);
    expect(view.muzzle.y).toBeLessThan(-0.05);

    const initialTip = muzzleTip.getWorldPosition(new Vector3());
    function travel(current: Vector3, initial: Grips['right']['wrist']) {
      const delta = current.sub(initial);
      const distance = delta.dot(axis);
      expect(delta.addScaledVector(axis,-distance).length()).toBeLessThan(1e-7);
      return distance;
    }
    const step = (input: SimInput = {}) => {
      sim.step(input);
      view.update(sim.getSnapshot(),aspect,1/60);
      const grip = spearGripSnapshot(frame)!;
      const drive = travel(point(grip.right.wristWorld),rest.right.wristWorld);
      const tipTravel = travel(muzzleTip.getWorldPosition(new Vector3()),initialTip);
      const carrier = view.assembly.parts.get(1)?.tipCarrier;
      expect(tipTravel).toBeCloseTo(drive+(carrier?.position.z ?? 0),7);
      if (!solo) {
        const guide = travel(point(grip.left.wristWorld),rest.left.wristWorld);
        expect(guide-drive).toBeCloseTo(grip.guideSlide,7);
      }
      return drive;
    };
    let previous = 0;
    for (let i=0; i<plan.chargeTicks; i++) {
      const current = step({ primaryPressed: !i, primaryHeld: true });
      expect(current).toBeGreaterThan(previous);
      previous = current;
    }
    expect(previous).toBeGreaterThan(0.12);
    expect(step({ primaryReleased:true })).toBeCloseTo(previous,7);
    for (let i=0; i<plan.contactTicks; i++) {
      const current = step();
      expect(current).toBeLessThan(previous);
      previous = current;
    }
    expect(previous).toBeLessThan(-0.24);
    expect(Math.hypot(view.muzzle.x,view.muzzle.y)).toBeLessThan(1e-6);
    if (haft === 'slide_pole') expect(view.assembly.parts.get(1)!.tipCarrier!.position.z).toBeCloseTo(-0.7);
  }
  view.dispose();
});

it('clears the broad 10× head from the target row and restores a centered gun lens on switch', () => {
  const view = new ViewmodelRenderer('10x');
  const sim = fittedSpear('track_haft','stove_fork');
  for (let i=0; i<30; i++) sim.step();
  view.update(sim.getSnapshot(),16/9,0);
  const p = new Vector3();
  let top = -Infinity;
  view.assembly.parts.get(2)!.root.traverse(node => {
    if (!(node instanceof Mesh)) return;
    for (let i=0; i<node.geometry.attributes.position.count; i++) {
      node.getVertexPosition(i,p).applyMatrix4(node.matrixWorld).project(view.camera);
      top = Math.max(top,p.y);
    }
  });
  expect(top).toBeLessThan(-0.025);
  sim.step({ switchTo:'rifle' });
  view.update(sim.getSnapshot(),4/3,1/60);
  expect(view.assembly.frame.weapon).toBe('rifle');
  expect(p.set(0,0,-1).project(view.camera)).toMatchObject({ x:0, y:0 });
  view.dispose();
});

it.each(fittings)('hinges the 10× %s arms about planted shoulders while %s slides through the guide', (haft,tip) => {
  const sim = fittedSpear(haft,tip), view = new ViewmodelRenderer('10x');
  const plan = sim.getSnapshot().weapon.plans.spear;
  for (const solo of [false,true]) {
    view.setDualWield(solo);
    let prior: Grips | undefined;
    const step = (input: SimInput = {}) => {
      sim.step(input);
      const s = sim.getSnapshot();
      view.update(s,16/9,1/60);
      const g = spearGripSnapshot(view.assembly.frame)!;
      expect(g.left.visible).toBe(!solo);
      // Compare horizontal and vertical travel in pixels, including the
      // effect of perspective as the elbow comes back towards the player.
      const wrist = point(g.right.wristWorld).project(view.camera);
      const elbow = point(g.right.elbowWorld).project(view.camera);
      const drop = wrist.y-elbow.y;
      const outward = (elbow.x-wrist.x)*view.camera.aspect;
      expect(drop).toBeGreaterThan(0);
      expect(outward).toBeGreaterThan(drop*0.45);
      expect(outward).toBeLessThan(drop*1.3);
      if (solo) expect(g.guideSlide).toBe(0);
      for (const key of ['left','right'] as const) {
        const h = g[key];
        if (!h.visible) continue;
        expect(h.forearmLength).toBeCloseTo(0.68,8);
        expect(h.upperLength).toBeCloseTo(0.795,8);
        expect(h.elbowWorld.y).toBeLessThan(h.wristWorld.y);
        if (!prior) continue;
        const was = prior[key];
        expect(point(h.shoulderWorld).distanceTo(was.shoulderWorld)).toBeLessThan(1e-7);
        const before = point(was.wristWorld).sub(was.elbowWorld);
        const after = point(h.wristWorld).sub(h.elbowWorld);
        expect(before.angleTo(after),key+' at '+s.tick).toBeLessThan(0.25);
      }
      prior = g;
      return g;
    };
    for (let i=0; i<plan.drawTicks+10; i++) step();
    for (let i=0; i<40; i++) step({ moveZ:1, sprint:i>=20 });
    for (let i=0; i<28; i++) step();
    view.triggerIdleFlourish();
    for (let i=0; i<36; i++) step();
    expect(step().guideSlide).toBeCloseTo(solo ? 0 : -0.014,6);
    for (let i=0; i<20; i++) step({ ads:true });
    expect(step({ ads:true }).guideSlide).toBe(0);
    for (let i=0; i<28; i++) step();
    const rest = step();
    step({ primaryPressed:true, primaryHeld:true });
    for (let i=1; i<plan.chargeTicks; i++) step({ primaryHeld:true });
    const charge = step({ primaryReleased:true });
    let peak = charge;
    for (let i=0; i<plan.contactTicks; i++) {
      const g = step();
      expect(g.guideSlide).toBeGreaterThanOrEqual(peak.guideSlide);
      peak = g;
    }
    expect(sim.getSnapshot().weapon.thrust).toMatchObject({ heavy:true, progress:1 });
    expect(Math.hypot(view.muzzle.x,view.muzzle.y)).toBeLessThan(1e-6);
    expect(reach(charge.right)).toBeLessThan(reach(rest.right));
    expect(reach(peak.right)).toBeGreaterThan(reach(charge.right)+0.24);
    const elbow = point(peak.right.elbowWorld);
    const bend = point(peak.right.wristWorld).sub(elbow).angleTo(point(peak.right.shoulderWorld).sub(elbow));
    expect(bend*180/Math.PI).toBeGreaterThan(120);
    expect(bend*180/Math.PI).toBeLessThan(165);
    expect(charge.right.wristWorld.z-peak.right.wristWorld.z).toBeGreaterThan(0.25);
    if (!solo) {
      expect(reach(charge.left)).toBeLessThan(reach(rest.left));
      expect(peak.guideSlide).toBeCloseTo(0.238,6);
      const guide = point(charge.left.wristWorld).sub(peak.left.wristWorld);
      expect(guide.z).toBeGreaterThanOrEqual(0.15);
      expect(guide.length()).toBeLessThanOrEqual(0.22);
    }
    const recovery = sim.getSnapshot().weapon.lockTicks;
    for (let i=0; i<recovery; i++) {
      const next = step();
      expect(next.guideSlide).toBeLessThanOrEqual(peak.guideSlide);
      peak = next;
    }
    expect(peak.guideSlide).toBe(0);
    expect(point(peak.right.wristWorld).distanceTo(rest.right.wristWorld)).toBeLessThan(0.01);
  }
  view.dispose();
});

it.each(fittings)('aligns the actual %s / %s point to a glancing contact through both lenses', (haft,tip) => {
  const view = new ViewmodelRenderer('10x');
  const camera = new PerspectiveCamera(82,16/9,0.025,80);
  for (const yaw of [-18,-12,12,18]) {
    const sim = fittedSpear(haft,tip);
    sim.jumpToState('close-to-table');
    for (let i=0; i<30; i++) sim.step();
    sim.step({ primaryPressed:true, lookYaw:yaw*DEG, lookPitch:-0.355 });
    const plan = sim.getSnapshot().weapon.plans.spear;
    for (let i=0; i<plan.contactTicks; i++) sim.step();
    const s = sim.getSnapshot();
    expect(s.weapon.thrust?.progress).toBe(1);
    expect(s.range.thrustPoint).toBeTruthy();
    camera.position.copy(s.player.eye);
    camera.rotation.set(s.player.pitch,s.player.yaw,0,'YXZ');
    camera.updateMatrixWorld();
    const expected = new Vector3().copy(s.range.thrustPoint!).project(camera);
    expect(Math.abs(expected.x)).toBeGreaterThan(0.07);
    view.lightFrom(camera);
    for (const solo of [false,true]) {
      view.setDualWield(solo);
      view.update(s,camera.aspect,1/60);
      expect(view.muzzle.x).toBeCloseTo(expected.x,5);
      expect(view.muzzle.y).toBeCloseTo(expected.y,5);
      const grip = spearGripSnapshot(view.assembly.frame)!;
      for (const side of [grip.left,grip.right]) {
        if (!side.visible) continue;
        expect(reach(side)).toBeLessThan(side.upperLength+side.forearmLength);
        expect(point(side.shoulderWorld).distanceTo(side.elbowWorld)).toBeCloseTo(0.795,6);
        expect(point(side.elbowWorld).distanceTo(side.wristWorld)).toBeCloseTo(0.68,6);
      }
    }
  }
  view.dispose();
});
