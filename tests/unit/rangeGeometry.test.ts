import * as T from 'three';
import { expect, it } from 'vitest';
import { RangeScene } from '../../src/render/rangeScene';
import { GameSim, MovementSim, PLAYER_RADIUS, SCRAP_BINS, SHED, solidDistance, TABLE, VISE } from '../../src/sim';
import { makePickups, makePistolPickups, racks } from '../../src/render/yard/targets';
import { disposeObjectTree } from '../../src/render/lowPolyFactory';

it('meets the shed and scrap bins at the same wall on foot, in a shot and on screen', () => {
  const range = new RangeScene('10x');
  const props = range.scene.getObjectByName('salvage')!;
  props.updateWorldMatrix(true, true);
  for (const b of [SHED, ...SCRAP_BINS]) {
    // Approach the outside panel at shin height, clear of scattered loose scrap.
    const side = b.min.x < 0 ? -1 : 1;
    const wall = side < 0 ? b.max.x : b.min.x;
    const start = new T.Vector3(wall - 1.7*side, 0, (b.min.z + b.max.z)/2);
    const body = new MovementSim(start);
    for (let t = 1; t <= 42; t++) body.step({ moveX: side }, t, []);
    expect(body.position.x + PLAYER_RADIUS*side, b.id).toBeCloseTo(wall, 5);
    start.y = 0.3;
    const direction = new T.Vector3(side,0,0);
    const physical = solidDistance(start, direction);
    expect(physical, b.id).toBeCloseTo(1.7);
    const [panel] = new T.Raycaster(start,direction).intersectObject(props);
    expect(panel, b.id).toBeDefined();
    // Allow the folded sheet and projecting trim to sit in front of the box.
    expect(Math.abs(panel.distance - physical), b.id).toBeLessThan(0.13);
  }
  range.dispose();
});

it('spends individual instanced cartridges, including partial trays and reset', () => {
  const scene = new T.Scene();
  const update = makePickups(scene);
  const trays = scene.getObjectByName('pickup-carriers') as T.InstancedMesh;
  const rounds = scene.getObjectByName('loose-cartridges') as T.InstancedMesh;
  const amounts = racks.map(() => 6);
  expect(update(amounts)).toBe(true);
  expect(update([...amounts])).toBe(false);
  expect(rounds.count).toBe(6*racks.length);
  amounts[0] = 0;
  amounts[1] = 2;
  expect(update(amounts)).toBe(true);
  expect(trays.count).toBe(racks.length-1);
  expect(rounds.count).toBe(6*racks.length - 10);
  expect(update(amounts.fill(0))).toBe(true);
  expect(rounds.visible || trays.visible).toBe(false);
  expect(update(amounts.fill(6))).toBe(true);
  expect(rounds.visible && trays.visible).toBe(true);
  expect(trays.count).toBe(racks.length);
  disposeObjectTree(scene);
});

it('shows each stocked pistol tin on its ground marker and only rebakes when visibility changes', () => {
  const scene = new T.Scene();
  const update = makePistolPickups(scene);
  const tins = scene.getObjectByName('six-shooter-boxes') as T.InstancedMesh;
  const boxes = new GameSim().getSnapshot().range.pistolBoxes;
  const m = new T.Matrix4();
  expect(update(boxes)).toBe(true);
  expect(tins.count).toBe(2);
  expect(tins.castShadow && tins.receiveShadow).toBe(true);
  boxes[0].respawnTicks = 2;
  expect(update(boxes)).toBe(true);
  expect(tins.count).toBe(1);
  tins.getMatrixAt(0,m);
  expect(m.elements[12]).toBeCloseTo(boxes[1].x,6);
  expect(m.elements[14]).toBeCloseTo(boxes[1].z,6);
  boxes[0].respawnTicks--;
  expect(update(boxes)).toBe(false);
  boxes[1].respawnTicks = 1;
  expect(update(boxes)).toBe(true);
  expect(tins.visible).toBe(false);
  boxes[0].respawnTicks--;
  expect(update(boxes)).toBe(true);
  expect(tins.visible).toBe(true);
  tins.getMatrixAt(0,m);
  expect(m.elements[12]).toBeCloseTo(boxes[0].x,6);
  disposeObjectTree(scene);
});

it('reuses the static sun shadow across all interpolation phases and invalidates it on a hit', () => {
  const world = new RangeScene('3x');
  const { range } = new GameSim().getSnapshot();
  const key = world.scene.children.find(n => n instanceof T.DirectionalLight) as T.DirectionalLight;
  world.update(range,0,1);
  key.shadow.needsUpdate = false;
  for (let i = 0; i <= 100; i++) world.update(range,i/100,i+2);
  expect(key.shadow.needsUpdate).toBe(false);
  range.cans[2].standing = false;
  world.update(range,0.5,103);
  expect(key.shadow.needsUpdate).toBe(true);
  world.dispose();
});

// Separating axes of two upward-facing triangles. Touching along a seam is fine.
function separated(a: T.Vector3[], b: T.Vector3[]) {
  return a.some((p, i) => {
    const q = a[(i + 1) % 3];
    return b.every(v => (q.x-p.x)*(v.z-p.z) - (q.z-p.z)*(v.x-p.x) >= -1e-7);
  });
}

it.each([TABLE, VISE])('$id has no overlapping coplanar top faces in the baked geometry', bench => {
  const range = new RangeScene();
  const yard = range.scene.getObjectByName('yard') as T.Mesh;
  const position = yard.geometry.attributes.position;
  const tops: T.Vector3[][] = [];
  for (let i = 0; i < position.count; i += 3) {
    const y = position.getY(i);
    if (y !== position.getY(i+1) || y !== position.getY(i+2)) continue;
    const tri = [0,1,2].map(j => new T.Vector3().fromBufferAttribute(position, i+j));
    if (T.Triangle.getNormal(tri[0], tri[1], tri[2], new T.Vector3()).y < 0.99) continue;
    const bounds = new T.Box3().setFromPoints(tri);
    if (bounds.min.x >= bench.max.x || bounds.max.x <= bench.min.x ||
        bounds.min.z >= bench.max.z || bounds.max.z <= bench.min.z) continue;
    for (const other of tops) {
      if (Math.abs(other[0].y-y) < 1e-5) expect(separated(tri, other) || separated(other, tri)).toBe(true);
    }
    tops.push(tri);
  }
  const planks = tops.filter(([p]) => Math.abs(p.y - bench.max.y) < 1e-5);
  expect(planks.length).toBeGreaterThanOrEqual(2);
  range.dispose();
});
