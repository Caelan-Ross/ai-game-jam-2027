import * as T from 'three';
import { describe, expect, it } from 'vitest';
import { DETAIL_TIERS } from '../../src/render/detailTier';
import { buildPartModel, type DetailTier } from '../../src/render/weapons';
import { GameSim } from '../../src/sim';
import { BOLT_CYCLE as cycle } from '../../src/sim/weapons/boltCycle';

const radians = T.MathUtils.degToRad;
const lock = radians(208);

function action(tier: DetailTier) {
  const part = buildPartModel('bolt',tier);
  const moving = part.root.getObjectByName('elbow')!;
  const fixed = part.root.children.find(node => node instanceof T.Mesh) as T.Mesh;
  const w = new GameSim().getSnapshot().weapon;
  const step = (elapsed: number) => {
    w.cycleTicks = cycle.ticks-elapsed;
    part.hooks!.update!(w,1/60);
    part.root.updateMatrixWorld();
  };
  return { part, moving, fixed, step };
}

describe('bolt guide', () => {
  it.each(DETAIL_TIERS)('keeps the handle clear of the %s housing throughout the cycle', tier => {
    const { part, moving, fixed, step } = action(tier);
    const home = moving.position.clone();
    const open = home.z+0.183;
    const lifted = -radians(65);
    step(0);
    // Inspect the actual mesh through the wall. The shaft should span
    // the cut at radius 36 mm, with its two faces about 19 mm apart.
    const stem = new T.Vector3(0.036*Math.cos(lock),0.036*Math.sin(lock),0);
    for (const sign of [-1,1]) {
      const start = home.clone().add(stem);
      start.z += 0.02*sign;
      const ray = new T.Raycaster(start,new T.Vector3(0,0,-sign));
      const depth = ray.intersectObject(moving)[0].distance;
      expect(depth).toBeGreaterThan(0.01);
      expect(depth).toBeLessThan(0.012);
    }

    // Transform the fixed triangles into shaft space. Inflate the shaft
    // by 1 mm on every side, all the way from the sleeve to the flare.
    const clearance = new T.Box3(new T.Vector3(0.022,-0.0105,-0.0105),new T.Vector3(0.045,0.0105,0.0105));
    const triangle = new T.Triangle();
    const positions = fixed.geometry.getAttribute('position');
    const toShaft = new T.Matrix4();
    for (let tick=0; tick<=cycle.ticks; tick++) {
      const lastAngle = moving.rotation.z, lastZ = moving.position.z;
      step(tick);
      const angle = moving.rotation.z;
      const z = moving.position.z;
      expect(moving.position.x).toBe(home.x);
      expect(moving.position.y).toBe(home.y);
      if (tick <= cycle.liftStart || tick >= cycle.locked) expect(angle).toBeCloseTo(0,8);
      else if (tick >= cycle.unlocked && tick <= cycle.chambered) expect(angle).toBeCloseTo(lifted,8);
      else if (tick < cycle.unlocked) expect(angle).toBeLessThan(lastAngle);
      else expect(angle).toBeGreaterThan(lastAngle);
      if (tick <= cycle.unlocked || tick >= cycle.chambered) expect(z).toBeCloseTo(home.z,8);
      else if (tick >= cycle.ejected && tick <= cycle.returnStart) expect(z).toBeCloseTo(open,8);
      else if (tick < cycle.ejected) expect(z).toBeGreaterThan(lastZ);
      else expect(z).toBeLessThan(lastZ);
      toShaft.makeRotationZ(-lock).multiply(moving.matrix.clone().invert());
      for (let i=0; i<positions.count; i+=3) {
        triangle.setFromAttributeAndIndices(positions,i,i+1,i+2);
        triangle.a.applyMatrix4(toShaft);
        triangle.b.applyMatrix4(toShaft);
        triangle.c.applyMatrix4(toShaft);
        if (triangle.intersectsBox(clearance)) throw new Error('Bolt handle obstructed at tick '+tick);
      }
    }
    part.dispose();
  });

  it('exposes the sliding sleeve behind a beveled L and carries the rear hex on the grip assembly', () => {
    const { part, moving, fixed, step } = action('10x');
    const grip = part.hooks!.chargingHandle!;
    expect(grip.parent).toBe(moving);
    const origin = moving.position.clone();
    const probe = (angle: number, travel: number) => {
      const d = new T.Vector3(Math.cos(radians(angle)),Math.sin(radians(angle)),0);
      const start = origin.clone().addScaledVector(d,0.05);
      start.z += travel;
      return new T.Raycaster(start,d.negate(),0,0.03).intersectObject(part.root)[0];
    };
    step(0);
    // A straight slot through the upper cheek with a solid lower stop.
    for (const z of [0.04,0.083,0.15,0.183]) {
      const hit = probe(143,z);
      expect(hit.object.parent).toBe(moving);
      expect(hit.distance).toBeCloseTo(0.024,3);
      expect(probe(208,z).object).toBe(fixed);
    }
    const bevel = probe(167,0.12);
    expect(bevel.object).toBe(fixed);
    expect(bevel.distance).toBeGreaterThan(0.008);
    expect(bevel.distance).toBeLessThan(0.011);
    expect(probe(143,0.21).object).toBe(fixed);
    // The raised shaft vacates the vertical notch, exposing the sleeve.
    step(cycle.unlocked);
    for (const angle of [173,190,208]) expect(probe(angle,0).object.parent).toBe(moving);
    const rear = () => {
      const start = new T.Vector3(origin.x,origin.y+0.011,0.6);
      const hit = new T.Raycaster(start,new T.Vector3(0,0,-1)).intersectObject(part.root)[0];
      expect(hit.object.parent).toBe(moving);
      return hit.point.z;
    };
    const cap = rear();
    const hand = grip.getWorldPosition(new T.Vector3());
    step(cycle.ejected);
    expect(rear()-cap).toBeCloseTo(0.183,6);
    expect(grip.getWorldPosition(new T.Vector3()).sub(hand).toArray()).toEqual([0,0,expect.closeTo(0.183,6)]);
    part.dispose();
  });
});
