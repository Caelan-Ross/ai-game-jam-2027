import { clamp, type Prng } from '@toolkit/math/Prng';
import { GRAVITY, rampHeight, type Box } from '../movement/movementSim';
import { ANNEX_RAIL, ANNEX_VISE, CATWALK, CATWALK_RAMP, CONSOLE, COVER, PIT } from '../range/annexGeometry';
import { FIXED_DT, type Vec3 } from '../types';
import type { Drop } from './types';

const clearance = 0.26;
const blocked = [...COVER, ANNEX_RAIL, ANNEX_VISE, CONSOLE];
const inside = (x: number, z: number, b: Box, pad = 0) => x > b.min.x - pad && x < b.max.x + pad
  && z > b.min.z - pad && z < b.max.z + pad;

function support(x: number, z: number) {
  if (inside(x, z, CATWALK)) return CATWALK.max.y;
  return inside(x, z, CATWALK_RAMP) ? rampHeight(CATWALK_RAMP, z) : 0;
}

// Keep the entire flight over playable floors. In particular, never leave a
// cartridge on top of a narrow rail, or in the closed shutter between yards.
function safe(x: number, z: number, y: number) {
  return x >= PIT.left + clearance && x <= PIT.right - clearance
    && z >= PIT.front + clearance && z <= PIT.back - clearance
    && !blocked.some(b => inside(x, z, b, clearance))
    && (!inside(x, z, CATWALK, clearance) || y >= CATWALK.max.y)
    && (!inside(x, z, CATWALK_RAMP, clearance) || y >= rampHeight(CATWALK_RAMP, z));
}

function launchPoint(origin: Vec3) {
  const x = clamp(origin.x, PIT.left + clearance, PIT.right - clearance);
  const z = clamp(origin.z, PIT.front + clearance, PIT.back - clearance);
  if (safe(x, z, origin.y)) return { x, y: origin.y, z };
  // A dying body can straddle a corner, or be shoved against a ledge.
  for (let r = 0.1; r <= 2; r += 0.1) {
    for (let i = 0; i < 16; i++) {
      const dx = x + Math.cos(i * Math.PI / 8) * r;
      const dz = z + Math.sin(i * Math.PI / 8) * r;
      if (safe(dx, dz, origin.y)) return { x: dx, y: origin.y, z: dz };
    }
  }
  return { x, y: Math.max(origin.y, support(x, z)), z };
}

export function toss(id: number, origin: Vec3, angle: number, rng: Prng, eject = false) {
  const position = launchPoint(origin);
  position.y += eject ? 0.35 : 0.85;
  const speed = eject ? 0.75 : rng.range(1.65, 2.65);
  return {
    id, position, previousPosition: { ...position },
    rotation: { x: 0, y: angle, z: 0 },
    velocity: { x: speed * Math.cos(angle), y: eject ? 1 : rng.range(3.5, 5), z: speed * Math.sin(angle) },
    bounces: 0, settled: false,
  };
}

export function advance(drop: Drop) {
  const { position: p, previousPosition, velocity: v, rotation } = drop;
  Object.assign(previousPosition, p);
  if (drop.settled) return false;
  // At maximum launch speed a horizontal step covers < 5 cm, smaller
  // than even the bite rail. Resolve faces separately to slide along walls.
  const x = p.x + v.x * FIXED_DT, z = p.z + v.z * FIXED_DT;
  if (safe(x, p.z, p.y)) p.x = x;
  else v.x *= -0.42;
  if (safe(p.x, z, p.y)) p.z = z;
  else v.z *= -0.42;
  v.y -= GRAVITY * FIXED_DT;
  p.y += v.y * FIXED_DT;
  rotation.y += (drop.id % 2 ? 1 : -1) * Math.hypot(v.x, v.z) * 2 * FIXED_DT;
  rotation.z += 9 * FIXED_DT / (1 + drop.bounces);
  const floor = support(p.x, p.z);
  if (p.y > floor || v.y > 0) return false;
  p.y = floor;
  drop.bounces++;
  v.x *= 0.55;
  v.z *= 0.55;
  v.y *= -0.32;
  if (v.y < 1) {
    drop.settled = true;
    v.x = v.y = v.z = 0;
    rotation.z = 0;
  }
  return drop.bounces === 1;
}
