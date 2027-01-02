import * as T from 'three';
import { describe, expect, it } from 'vitest';
import { ViewmodelRenderer } from '../../src/render/viewmodelRenderer';
import { GameSim, resolveWeapon, type SimInput } from '../../src/sim';
import { atlasRect, atlasSize, surface } from '../../src/render/materials/textures';
import { buildPartModel, createRevolverFrame, createSpearFrame, disposeHardware, ScrapKit, WeaponAssembly } from '../../src/render/weapons';
import { palmBrake } from '../../src/render/weapons/parts/palmBrake';
import { SPEAR_CROSS_SECTION } from '../../src/render/weapons/parts/spearParts';

// Test the brake's actual seat on the curved wrist. The shared handle itself
// is deliberately in contact with the fingers, so scope this to the yoke.
function faces(root: T.Object3D) {
  const faces: { bounds: T.Box3; triangle: T.Triangle }[] = [];
  root.traverse(node => {
    if (!(node instanceof T.Mesh)) return;
    const { position } = node.geometry.attributes;
    const point = (i: number) => new T.Vector3().fromBufferAttribute(position,i).applyMatrix4(node.matrixWorld);
    for (let i = 0; i < position.count; i+=3) {
      const triangle = new T.Triangle(point(i),point(i+1),point(i+2));
      const bounds = new T.Box3().setFromPoints([triangle.a,triangle.b,triangle.c]);
      faces.push({ triangle, bounds });
    }
  });
  return faces;
}

function firstIntersection(brake: T.Object3D, hand: T.Object3D) {
  const glove = faces(hand), yoke = faces(brake);
  const ray = new T.Ray(), hit = new T.Vector3();
  function crosses(from: T.Vector3, to: T.Vector3, face: T.Triangle) {
    ray.origin.copy(from);
    ray.direction.subVectors(to,from).normalize();
    return ray.intersectTriangle(face.a,face.b,face.c,false,hit) && hit.distanceToSquared(from) <= from.distanceToSquared(to);
  }
  const pierces = ({ a,b,c }: T.Triangle, other: T.Triangle) =>
    crosses(a,b,other) || crosses(b,c,other) || crosses(c,a,other);
  // Neighbouring faces in the sculpt share a small volume. Reject a
  // packet only when its entire box misses, preserving every edge test.
  for (let i=0; i<glove.length; i+=32) {
    const packet = glove.slice(i,i+32);
    const bounds = packet.reduce((box,face) => box.union(face.bounds),new T.Box3());
    for (const a of yoke) {
      if (!a.bounds.intersectsBox(bounds)) continue;
      for (const b of packet) {
        if (!a.bounds.intersectsBox(b.bounds)) continue;
        if (pierces(a.triangle,b.triangle) || pierces(b.triangle,a.triangle)) return hit;
      }
    }
  }
  return null;
}

// Test the sliced mesh rather than its overall bounding box. In particular
// a long flat rail can cross the grip without a single vertex in the hand.
function gripRadius(root: T.Object3D, near: number, far: number) {
  let radius = 0;
  const include = (x: number, y: number) => { radius = Math.max(radius, Math.hypot(x, y)); };
  root.updateMatrixWorld();
  root.traverse(node => {
    if (!(node instanceof T.Mesh)) return;
    const { position } = node.geometry.attributes;
    const a = new T.Vector3(), b = new T.Vector3();
    for (let i = 0; i < position.count; i++) {
      a.fromBufferAttribute(position,i).applyMatrix4(node.matrixWorld);
      b.fromBufferAttribute(position,i%3 === 2 ? i-2 : i+1).applyMatrix4(node.matrixWorld);
      if (a.z >= near && a.z <= far) include(a.x,a.y);
      if (a.z === b.z) continue;
      for (const plane of [near,far]) {
        const t = (plane-a.z)/(b.z-a.z);
        if (t > 0 && t < 1) include(a.x+t*(b.x-a.x),a.y+t*(b.y-a.y));
      }
    }
  });
  return radius;
}

describe.each(['2x','3x','10x'] as const)('%s hand and tool clearance', tier => {
  it('keeps the rolled index pad seated through both edges of the one-handed wrap', () => {
    const kit = new WeaponAssembly(createSpearFrame(tier));
    const hand = kit.frame.root.getObjectByName('hand-right')!;
    kit.frame.setDualWield(true);
    for (const id of ['track_haft','piston_haft','slide_pole','dock_haft']) {
      kit.fit([id,'rusted_spike']);
      kit.frame.root.updateMatrixWorld(true);
      const shaft = kit.parts.get(1)!.root;
      // The opposed thumb takes the original pair of pressure points at
      // 10×. Also sample both edges of the new index pad on the near side.
      const points = [[0.21,0.061],[0.32,0.054]];
      if (tier === '10x') points.push([-4.7,0.061],[-5,0.054]);
      for (const [x, offset] of points) {
        const start = new T.Vector3(0,0,hand.position.z - offset);
        const outward = new T.Vector3(x,1,0).normalize();
        const [skin] = new T.Raycaster(start,outward).intersectObject(hand);
        const end = start.clone().addScaledVector(outward,0.13);
        const [surfaceHit] = new T.Raycaster(end,outward.negate()).intersectObject(shaft);
        const compression = 0.13 - skin.distance - surfaceHit.distance;
        expect(compression, id).toBeGreaterThanOrEqual(0);
        expect(compression, id).toBeLessThan(0.015);
      }
    }
    kit.dispose();
  });

  it('keeps the Palm Brake yoke and its linkage outside the sculpted glove', () => {
    const frame = createRevolverFrame(tier);
    const yoke = new ScrapKit(tier);
    palmBrake(yoke);
    frame.sockets.get(3)!.add(yoke.finish());
    frame.root.updateMatrixWorld();
    const glove = frame.root.getObjectByName('hand-right')!;
    expect(firstIntersection(yoke.root,glove)).toBeNull();
    disposeHardware(frame.root);
  });

  it('keeps the Stove Fork tines straight and the raised weld clear of both prongs', () => {
    const part = buildPartModel('stove_fork',tier);
    const ray = new T.Raycaster(), axis = new T.Vector3(0,0,1);
    const scale = SPEAR_CROSS_SECTION;
    for (const s of [-1,1]) for (const z of [-0.215,-0.231,-0.258,-0.285,-0.319,-0.339]) {
      const from = new T.Vector3(s*0.148*scale,0.08*scale,z).applyAxisAngle(axis,0.762);
      ray.set(from,new T.Vector3(0,-1,0).applyAxisAngle(axis,0.762));
      const radius = 0.08*scale - ray.intersectObject(part.root)[0].distance;
      if (tier === '2x') expect(radius).toBeCloseTo(0.037*scale,4);
      else expect(radius).toBeGreaterThan(0.042*scale);
    }
    part.dispose();
  });

  it('routes the knuckle bow outside the thumb and curled finger pads', () => {
    const part = buildPartModel('knuckle_bow',tier);
    // Grip socket space, in metres. Check faces, including long spans whose
    // endpoints lie outside both volumes.
    const thumb = new T.Box3(new T.Vector3(-0.117,-0.055,-0.02), new T.Vector3(-0.062,0.003,0.044));
    const fingers = new T.Box3(new T.Vector3(-0.105,-0.174,-0.067), new T.Vector3(-0.067,-0.083,0.027));
    const face = new T.Triangle();
    let intersections = 0;
    part.root.updateMatrixWorld();
    part.root.traverse(node => {
      if (!(node instanceof T.Mesh)) return;
      const { position } = node.geometry.attributes;
      for (let i = 0; i < position.count; i += 3) {
        face.a.fromBufferAttribute(position,i).applyMatrix4(node.matrixWorld);
        face.b.fromBufferAttribute(position,i+1).applyMatrix4(node.matrixWorld);
        face.c.fromBufferAttribute(position,i+2).applyMatrix4(node.matrixWorld);
        if (thumb.intersectsTriangle(face) || fingers.intersectsTriangle(face)) intersections++;
      }
    });
    expect(intersections).toBe(0);
    part.dispose();
  });

  it('seats the Dock Haft ferrule and covers the wood around the rear binding', () => {
    const part = buildPartModel('dock_haft',tier);
    const ray = new T.Raycaster();
    const cloth = atlasRect(surface.cloth);
    part.root.updateMatrixWorld();
    for (let i = 0; i < 24; i++) {
      const angle = (i+0.5)*Math.PI/12;
      const axis = new T.Vector3(Math.cos(angle),Math.sin(angle),0);
      const start = axis.clone().multiplyScalar(0.039*SPEAR_CROSS_SECTION);
      ray.set(start.setZ(-0.91), new T.Vector3(0,0,1));
      expect(ray.intersectObject(part.root)[0]?.point.z).toBeCloseTo(-0.882,4);
      ray.set(axis.clone().multiplyScalar(0.2).setZ(0.193), axis.negate());
      const hit = ray.intersectObject(part.root)[0];
      expect(0.2-hit.distance).toBeGreaterThan(0.056*SPEAR_CROSS_SECTION);
      expect(Math.abs(hit.uv!.x*atlasSize-cloth.x-cloth.width/2)).toBeLessThanOrEqual(cloth.width/2);
      expect(Math.abs((1-hit.uv!.y)*atlasSize-cloth.y-cloth.height/2)).toBeLessThanOrEqual(cloth.height/2);
    }
    part.dispose();
  });

  it.each(['track_haft','piston_haft','slide_pole','dock_haft'])('%s leaves an unobstructed support grip', id => {
    const part = buildPartModel(id,tier);
    // The gloved palm encloses a 75 mm radius. This also keeps the pressure
    // hose out of the thumb and the steel rail under the canvas bindings.
    const radius = gripRadius(part.root,-0.57,-0.4);
    // The 10× hand slides back 238 mm from the carry seat. No rings or
    // hoses may enter this section, even where the hand is just passing.
    if (tier === '10x') expect(gripRadius(part.root,-0.57,-0.155)).toBeLessThan(0.064);
    expect(radius).toBeGreaterThan(0.055);
    expect(radius).toBeLessThan(0.075);
    if (part.tipCarrier) expect(gripRadius(part.tipCarrier,-1.06,0)).toBeLessThan(0.061);
    part.dispose();
  });

  it('separates the fork points vertically in the carried and inspection poses', () => {
    const part = buildPartModel('stove_fork',tier);
    const tips = new T.Box3();
    part.root.traverse(node => {
      if (!(node instanceof T.Mesh)) return;
      const { position } = node.geometry.attributes;
      for (let i = 0; i < position.count; i++) {
        if (position.getZ(i) < -0.5) tips.expandByPoint(new T.Vector3().fromBufferAttribute(position,i));
      }
    });
    expect(tips.max.y - tips.min.y).toBeGreaterThan(0.25);
    expect(tips.getCenter(new T.Vector3()).distanceTo(part.muzzleTip!.position)).toBeLessThan(0.001);
    part.dispose();
  });

  it('keeps the yellow ripcord spring below the grip heel', () => {
    const part = buildPartModel('ripcord_grip',tier);
    const slot = atlasRect(surface.yellow);
    let top = -Infinity;
    part.root.traverse(node => {
      if (!(node instanceof T.Mesh)) return;
      const { uv, position } = node.geometry.attributes;
      for (let i = 0; i < uv.count; i++) {
        const u = uv.getX(i)*atlasSize, v = (1-uv.getY(i))*atlasSize;
        if (Math.abs(u-slot.x-slot.width/2) <= slot.width/2+1 &&
            Math.abs(v-slot.y-slot.height/2) <= slot.height/2+1) {
          top = Math.max(top, position.getY(i));
        }
      }
    });
    expect(top).toBeGreaterThan(-0.3);
    expect(top).toBeLessThan(-0.19);
    part.dispose();
  });
});

// Shoot opposing rays through the same cross-section of a pad and its grip.
// Both meshes are in the current animated pose, including sleeve morphs.
function checkContact(hand: T.Object3D, handle: T.Object3D, start: T.Vector3, out: T.Vector3, label: string) {
  const [pad] = new T.Raycaster(start,out).intersectObject(hand);
  const end = start.clone().addScaledVector(out,0.14);
  const [seat] = new T.Raycaster(end,out.negate()).intersectObject(handle);
  expect(!!pad && !!seat, label).toBe(true);
  const compression = 0.14 - pad.distance - seat.distance;
  expect(compression, label).toBeGreaterThanOrEqual(0);
  expect(compression, label).toBeLessThan(0.015);
}

it('continues the back of each 10× spear glove around the bend into its cuff', () => {
  const kit = new WeaponAssembly(createSpearFrame('10x'));
  kit.frame.root.updateMatrixWorld();
  for (const side of ['left','right']) {
    const hand = kit.frame.root.getObjectByName('hand-'+side)!;
    // Probe the rigid glove alone. A sleeve overlapping the palm cannot
    // substitute for leather spanning the heel and the wrist joint.
    const glove = hand.children.find(node => node instanceof T.Mesh)!;
    const wrist = hand.getObjectByName('wrist')!.getWorldPosition(new T.Vector3());
    const palm = hand.getObjectByName('palm')!.getWorldPosition(new T.Vector3());
    const inside = palm.clone().lerp(hand.position,0.28);
    expect(wrist.z-palm.z).toBeGreaterThan(0.06);
    expect(Math.abs(wrist.x-palm.x)).toBeGreaterThan(0.1);
    for (const t of [0.2,0.4,0.6,0.8,1]) {
      const center = inside.clone().lerp(wrist,t);
      for (const out of [new T.Vector3(0,-1,0),new T.Vector3(0,0,1)]) {
        const start = center.clone().addScaledVector(out,0.15);
        const [hit] = new T.Raycaster(start,out.negate()).intersectObject(glove);
        expect(hit,side+' glove at '+t).toBeDefined();
        expect(0.15-hit.distance).toBeGreaterThan(0.025);
      }
    }
  }
  kit.dispose();
});

// Unlike the soft palm pads, neither wrist buckle can compress into a haft.
// Probe the rigid cuffs and forearms in shaft space, allowing for the wider
// band around the butt and the thinner guide on the other side of the grip.
function cuffClearance(hand: T.Object3D) {
  const arm = hand.getObjectByName('forearm')!;
  const mesh = arm.children.find(node => node instanceof T.Mesh) as T.Mesh;
  const p = mesh.geometry.attributes.position, v = new T.Vector3();
  const toShaft = hand.parent!.matrixWorld.clone().invert().multiply(mesh.matrixWorld);
  let clearance = Infinity;
  for (let i=0; i<p.count; i++) {
    v.fromBufferAttribute(p,i).applyMatrix4(toShaft);
    if (v.z > 0.75) continue;
    const radius = v.z < -0.15 ? 0.064 : v.z < 0.315 ? 0.076 : 0.094;
    clearance = Math.min(clearance, Math.hypot(v.x,v.y)-radius);
  }
  return clearance;
}

it('keeps both 10× cuffs clear when tracking a glancing hit across the screen', () => {
  const view = new ViewmodelRenderer('10x'), state = new GameSim().getSnapshot();
  const plan = resolveWeapon('spear',['piston_haft','crook_barb']);
  if (!plan.ok) throw new Error(plan.error);
  state.weapon.active = 'spear';
  state.weapon.plan = state.weapon.plans.spear = plan.value;
  state.weapon.thrust = { heavy:false, contact:0, progress:1 };
  const world = new T.PerspectiveCamera(82,16/9,0.025,80);
  view.lightFrom(world);
  for (const solo of [false,true]) {
    view.setDualWield(solo);
    for (const [x,y] of [[-0.33,0.36],[0.52,0.36],[-0.52,-0.15],[0.52,0.66]]) {
      state.range.thrustPoint = new T.Vector3(x,y,0).unproject(world);
      view.update(state,world.aspect,1/60);
      expect(view.muzzle.x).toBeCloseTo(x,6);
      expect(view.muzzle.y).toBeCloseTo(y,6);
      for (const name of ['hand-left','hand-right']) {
        const hand = view.assembly.frame.root.getObjectByName(name)!;
        if (hand.visible) expect(cuffClearance(hand),name).toBeGreaterThan(0);
      }
    }
  }
  view.dispose();
});

// Project the entire sleeve end after deformation. Cache only the fixed
// indices since the same hand is checked on every frame of a stroke.
function sleeveTop(hand: T.Object3D, camera: T.Camera) {
  const upper = hand.getObjectByName('upper-arm');
  const mesh = (upper ?? hand).children.find(node => node instanceof T.Mesh) as T.Mesh;
  const rim: number[] = [];
  if (upper) {
    // A rigid articulated arm ends at the shoulder, not at the hinge.
    const end = upper.getObjectByName('shoulder')!.position.z;
    const p = mesh.geometry.attributes.position;
    for (let i=0; i<p.count; i++) if (Math.abs(p.getZ(i)-end) < 1e-6) rim.push(i);
  } else {
    const blend = mesh.geometry.morphAttributes.position![0];
    for (let i = 0; i < blend.count; i++) if (blend.getX(i) >= 0.99999) rim.push(i);
  }
  expect(rim.length).toBeGreaterThan(3);
  const vertex = new T.Vector3();
  return () => {
    let highest = -Infinity;
    for (const i of rim) {
      mesh.getVertexPosition(i,vertex).applyMatrix4(mesh.matrixWorld);
      // The trailing shoulder is behind the eye. Its cap is clipped by
      // the near plane before perspective division on the GPU.
      if (vertex.z >= 0) continue;
      vertex.project(camera);
      highest = Math.max(highest,vertex.y);
    }
    return highest;
  };
}

it.each([
  ['track_haft','rusted_spike'], ['piston_haft','crook_barb'],
  ['slide_pole','stove_fork'], ['dock_haft','breaker_wedge'],
])('keeps the rear cuff clear and sleeves offscreen through 10× %s guard and strokes with %s', (haft,tip) => {
  const sim = new GameSim(), view = new ViewmodelRenderer('10x');
  sim.jumpToState('at-vise');
  expect(sim.dockVise()).toBe(true);
  if (haft !== 'track_haft') expect(sim.equipBenchPart('spear',1,haft).ok).toBe(true);
  sim.undockVise();
  if (tip !== 'rusted_spike') {
    expect(sim.equipFieldPart('spear',2,tip).ok).toBe(true);
    for (let i = 0; i < 18; i++) sim.step();
  }
  sim.jumpToState('firing-line');
  sim.step({ switchTo: 'spear' });
  const plan = sim.getSnapshot().weapon.plans.spear;
  for (let i = 0; i < plan.drawTicks; i++) sim.step();
  view.update(sim.getSnapshot(),16/9,0);
  const root = view.assembly.frame.root;
  const rearHand = root.getObjectByName('hand-right')!;
  const rear = sleeveTop(rearHand,view.camera);
  const lead = sleeveTop(root.getObjectByName('hand-left')!,view.camera);
  for (const solo of [false,true]) {
    view.setDualWield(solo);
    const step = (input: SimInput = {}) => {
      sim.step(input);
      const snapshot = sim.getSnapshot();
      view.update(snapshot,16/9,1/60);
      expect(rear(), 'rear at tick ' + snapshot.tick).toBeLessThan(-1);
      expect(cuffClearance(rearHand), 'rear cuff at tick ' + snapshot.tick).toBeGreaterThan(0);
      if (!solo) expect(lead(), 'support at tick ' + snapshot.tick).toBeLessThan(-1);
      return snapshot.weapon;
    };
    for (let i=0; i<20; i++) step({ ads:true });
    for (let i=0; i<20; i++) step();
    for (const heavy of [false,true]) {
      step({ primaryPressed: true, primaryHeld: true });
      if (heavy) for (let i = 0; i < plan.chargeTicks; i++) step({ primaryHeld: true });
      const release = step({ primaryReleased: true });
      expect(release.thrust?.heavy).toBe(heavy);
      for (let i = 0; i < release.lockTicks; i++) step();
    }
  }
  view.dispose();
});

describe.each(['1x','2x','3x','10x'] as const)('%s fitted grips', tier => {
  it('seats the six-shooter thumb on every grip', () => {
    const kit = new WeaponAssembly(createRevolverFrame(tier));
    const hand = kit.frame.root.getObjectByName('hand-right')!;
    for (const id of ['rag_grip','knuckle_bow','palm_brake','ripcord_grip']) {
      kit.fit(['gate_six','stub_iron',id]);
      kit.frame.root.updateMatrixWorld(true);
      for (const z of [0.2,0.21]) {
        checkContact(hand,kit.parts.get(3)!.root,new T.Vector3(0,-0.207,z),new T.Vector3(-1,0,0),id);
      }
    }
    kit.dispose();
  });

  it.each(['track_haft','piston_haft','slide_pole','dock_haft'])('%s supports every visible fingertip during the stroke', id => {
    const view = new ViewmodelRenderer(tier);
    const state = new GameSim().getSnapshot();
    const w = state.weapon;
    const plan = resolveWeapon('spear',[id,'rusted_spike']);
    if (!plan.ok) throw new Error(plan.error);
    w.active = 'spear';
    w.plan = w.plans.spear = plan.value;
    w.effectiveRange = plan.value.heavyRange ?? plan.value.range;
    for (const solo of [false,true]) {
      view.setDualWield(solo);
      for (const pose of ['carry','heft','guard','charge','thrust','recovery']) {
        w.guarding = pose === 'guard';
        w.chargeTicks = pose === 'charge' ? plan.value.chargeTicks : 0;
        w.thrust = pose === 'thrust' || pose === 'recovery'
          ? { heavy: true, contact: 10, progress: pose === 'thrust' ? 1 : 0.35 } : null;
        if (pose === 'heft') view.triggerIdleFlourish();
        view.update(state,16/9,pose === 'heft' ? 0.6 : 0.4);
        if (pose === 'heft') expect(view.getIdleSnapshot().weight).toBeCloseTo(1);
        const root = view.assembly.frame.root;
        const shaft = view.assembly.parts.get(1)!.root;
        for (const rear of [true,false]) {
          const hand = root.getObjectByName(rear ? 'hand-right' : 'hand-left')!;
          expect(hand.visible).toBe(rear || !solo);
          if (!hand.visible) continue;
          expect(sleeveTop(hand,view.camera)(), [id,pose,solo,hand.name].join(' ')).toBeLessThan(-1);
          if (tier === '10x') expect(cuffClearance(hand),[id,pose,solo,hand.name].join(' ')).toBeGreaterThan(0);
          // Sample the pad of each finger and thumb, including both edge
          // fingers. Check the underside of the 10× rear wrap as well as
          // the tips so all four fingers must curl up from below the shaft.
          const pads = tier !== '10x' ? [[71,-65],[63,-20],[67,25],[79,66],[3,-67]]
            : rear ? [[-110,-68],[-110,-23],[-110,22],[-110,63],
              [173,-65],[170,-20],[173,25],[176,66],[94,-83]]
            : [[67,-65],[73,-20],[71,25],[54,66],[145,-45]];
          for (const [angle,mm] of pads) {
            // Follow the guide pads as the shaft turns in the front palm.
            const a = (angle - (solo ? 5 : 0))*Math.PI/180 + (rear ? 0 : hand.rotation.z);
            const out = new T.Vector3(Math.cos(a),Math.sin(a),0).applyQuaternion(root.quaternion);
            const start = new T.Vector3(0,0,hand.position.z + (rear || tier === '10x' ? mm : -mm)/1000).applyMatrix4(root.matrixWorld);
            checkContact(hand,shaft,start,out,[id,pose,solo,hand.name,mm].join(' '));
          }
        }
      }
    }
    view.dispose();
  });
});
