import type { Box, Ramp } from '../movement/movementSim';
import type { Vec3 } from '../types';
import { rayBox } from './canSim';

export const PIT = { left: 18, right: 46, front: -18, back: 6 };
export const ANNEX_SPAWN = { x: 32, y: 0, z: 3.6 };
export function slab(id: string, x0: number, x1: number, z0: number, z1: number, height: number): Box {
  return { id, min: { x: x0, y: 0, z: z0 }, max: { x: x1, y: height, z: z1 } };
}

export const ANNEX_VISE = slab('annex-vise', 27.9, 29.5, 3.6, 4.5, 0.95);
export const CONSOLE = slab('console', 34.3, 35.7, 3.6, 4.5, 1.3);
export const ANNEX_RAIL = slab('annex-rail', 34.2, 36.2, -0.3, -0.1, 1.05);
export const CATWALK = slab('catwalk', 39.5, 45, -17, -14, 2.35);
export const CATWALK_RAMP: Ramp = {
  ...slab('catwalk-ramp', 42.8, 45, -14, -8.5, 2.35), degrees: Math.atan(2.35 / 5.5) * 180 / Math.PI,
};
export const COVER = [
  slab('ballast', 25, 28.6, -5.15, -4.1, 1.23),
  slab('bidon', 35.4, 38.9, -6.2, -5.1, 1.2),
  slab('boxcar', 22.6, 24.2, -12.4, -7.5, 2.7),
  slab('bulkhead', 39.8, 41.1, -10.8, -7.6, 2.35),
  slab('tie-stack', 28.7, 31.1, -11.2, -10.2, 1.15),
  slab('tooling', 33.6, 35.2, -13.2, -12.1, 1.32),
];
export const PIT_WALLS = [
  slab('north', 17.7, 46.3, -18.3, -18, 6),
  slab('south', 17.7, 46.3, 6, 6.3, 6),
  slab('west', 17.7, 18, -18, 3, 6),
  slab('east', 46, 46.3, -18, 6, 6),
  slab('west-post', 17.7, 18, 5.6, 6, 6),
];
export const PIT_SOLIDS = [...COVER, ANNEX_VISE, CONSOLE, ANNEX_RAIL, CATWALK, ...PIT_WALLS];
// The interior shutter seals the pit for all AI, projectiles and item physics.
export const ANNEX_SOLIDS = [...PIT_SOLIDS, CATWALK_RAMP, slab('inner-shutter', 17.7, 18, 3, 5.6, 6)];
export function annexDistance(origin: Vec3, dir: Vec3, padding = 0) {
  let distance = dir.y < 0 ? -origin.y / dir.y : Infinity;
  for (const b of ANNEX_SOLIDS) distance = Math.min(distance, rayBox(origin, dir, b, padding));
  return distance;
}
export function annexVisible(a: Vec3, b: Vec3) {
  const x = b.x - a.x, y = b.y - a.y, z = b.z - a.z;
  const d = Math.hypot(x, y, z);
  return !d || d < annexDistance(a, { x: x/d, y: y/d, z: z/d }) + 1e-5;
}
