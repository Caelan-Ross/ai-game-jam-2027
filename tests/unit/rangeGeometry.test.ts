import * as T from 'three';
import { expect, it } from 'vitest';
import { RangeScene } from '../../src/render/rangeScene';
import { TABLE, VISE } from '../../src/sim';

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
