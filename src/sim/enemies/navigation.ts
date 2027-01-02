import { GRAVITY, rampHeight, type Box } from '../movement/movementSim';
import { ANNEX_SOLIDS, CATWALK, CATWALK_RAMP as ramp, COVER, PIT, annexVisible } from '../range/annexGeometry';
import { rayBox } from '../range/canSim';
import { FIXED_DT, type Vec3 } from '../types';
import { above, along, span, toward } from './targeting';
import type { EnemyPose } from './types';

const radius = 0.36;
const flat = (p: Vec3) => ({ ...p, y: 0 });
const floor = (x: number, z: number) => ({ x, y: 0, z });
const inside = (p: Vec3, b: Box, pad = 0) => p.x >= b.min.x - pad && p.x <= b.max.x + pad
  && p.z >= b.min.z - pad && p.z <= b.max.z + pad;
const obstacles = ANNEX_SOLIDS.filter(b => b !== CATWALK && b !== ramp);
const groundObstacles = [...obstacles, CATWALK, { id: ramp.id, min: ramp.min, max: ramp.max }];
const free = (p: Vec3) => p.x > PIT.left + radius && p.x < PIT.right - radius
  && p.z > PIT.front + radius && p.z < PIT.back - radius && !groundObstacles.some(b => inside(p, b, radius));

export function surface(p: Vec3) {
  if (inside(p, CATWALK)) return CATWALK.max.y;
  if (inside(p, ramp)) return rampHeight(ramp, p.z);
  return 0;
}

// Free placement in the sandbox can land exactly on a prop. Choose the
// nearest unobstructed face so a newly placed actor can leave the obstacle.
export function spawnPoint(position: Vec3) {
  const feet = { ...position, y: Math.max(position.y, surface(position)) };
  const box = obstacles.find(b => inside(feet, b, radius));
  if (!box) return feet;
  const pad = radius + 0.01;
  const exits = [
    floor(box.min.x - pad, feet.z), floor(box.max.x + pad, feet.z),
    floor(feet.x, box.min.z - pad), floor(feet.x, box.max.z + pad),
  ];
  return exits.filter(free).sort((a, b) => span(a, feet) - span(b, feet))[0] ?? feet;
}

// Cast the whole displacement against expanded slabs, then sample the change
// of elevation. A high side of the ramp blocks entry but the lip permits falls.
export function move(p: Vec3, dir: Vec3, length: number) {
  const origin = above(flat(p), 0.01);
  let travel = length;
  for (const b of obstacles) travel = Math.min(travel, Math.max(0, rayBox(origin, dir, b, radius) - 1e-5));
  const count = Math.ceil(travel / 0.08);
  for (let i = 0; i < count; i++) {
    const next = along(p, dir, travel / count);
    const y = surface(next);
    if (y > p.y + 0.08) return false;
    if (inside(next, CATWALK, radius) && !inside(next, ramp) && !inside(p, CATWALK)
        && p.y < CATWALK.max.y - 0.08 && !inside(p, CATWALK, radius)) return false;
    p.x = next.x;
    p.z = next.z;
    if (Math.abs(p.y - y) <= 0.08) p.y = y;
  }
  return travel === length;
}

export function fall(p: Vec3, velocity: number) {
  const ground = surface(p);
  velocity -= GRAVITY * FIXED_DT;
  p.y = Math.max(ground, p.y + velocity * FIXED_DT);
  return p.y === ground ? 0 : velocity;
}

function direct(a: Vec3, b: Vec3) {
  const o = above(flat(a), 0.01), d = toward(flat(a), flat(b)), length = span(a, b);
  return groundObstacles.every(box => rayBox(o, d, box, radius - 1e-5) > length);
}

// The annex is static. Cache shortest distances between its walkable corners.
// Only the two endpoint links change as an enemy or its target moves.
const corners = groundObstacles.flatMap(b => [b.min.x - 0.46, b.max.x + 0.46].flatMap(x =>
  [b.min.z - 0.46, b.max.z + 0.46].map(z => floor(x, z)))).filter(free);
const costs = corners.map(a => corners.map(b => direct(a, b) ? span(a, b) : Infinity));
for (let k = 0; k < costs.length; k++) {
  for (const row of costs) for (let j = 0; j < row.length; j++) row[j] = Math.min(row[j], row[k] + costs[k][j]);
}

function groundCorner(a: Vec3, b: Vec3) {
  if (direct(a, b)) return b;
  const start = corners.map(p => direct(a, p) ? span(a, p) : Infinity);
  const end = corners.map(p => direct(b, p) ? span(b, p) : Infinity);
  let best = Infinity, next = b;
  for (let i = 0; i < corners.length; i++) {
    if (start[i] <= 0.03 || start[i] >= best) continue;
    for (let j = 0; j < corners.length; j++) {
      const cost = start[i] + costs[i][j] + end[j];
      if (cost < best) { best = cost; next = corners[i]; }
    }
  }
  return next;
}

const midX = (ramp.min.x + ramp.max.x) / 2;
const toe = floor(midX, ramp.max.z + 0.5);
const crest = floor(midX, ramp.min.z - 0.5);
function waypoint(a: Vec3, b: Vec3) {
  const high = inside(b, CATWALK), slope = inside(b, ramp);
  if (inside(a, CATWALK)) {
    if (high) return b;
    if (Math.abs(a.x - midX) > 0.05 || a.z < crest.z - 0.05) return crest;
    return slope ? b : toe;
  }
  if (inside(a, ramp)) return slope ? b : high ? crest : toe;
  if (high || slope) {
    if (span(a, toe) < 0.06 || inside(a, ramp, radius + 0.15) && Math.abs(a.x - midX) < 0.6) {
      return slope ? b : crest;
    }
    return groundCorner(a, toe);
  }
  if (inside(a, ramp, radius) && Math.abs(a.x - midX) < 0.6) return toe;
  return groundCorner(a, b);
}

export function walk(a: Vec3, b: Vec3, speed: number) {
  const next = waypoint(a, b);
  return move(a, toward(flat(a), flat(next)), Math.min(speed * FIXED_DT, span(a, next)));
}

export interface CoverNode {
  id: string;
  hide: Vec3;
  peek: Vec3;
  low: boolean;
}

// A low skin allows a standing peek. At a tall wall the gunner must actually
// step clear of a corner. Test both endpoints against the current threat.
const nodes: CoverNode[] = [];
for (const b of COVER) {
  const low = b.max.y < 1.5;
  for (const axis of ['x', 'z'] as const) {
    const side = axis === 'x' ? 'z' : 'x';
    for (const edge of [b.min[axis] - 0.52, b.max[axis] + 0.52]) {
      for (const sign of [-1, 1]) {
        const hide = floor(0, 0);
        hide[axis] = edge;
        hide[side] = sign < 0 ? b.min[side] + 0.38 : b.max[side] - 0.38;
        const peek = { ...hide };
        if (!low) peek[side] += sign * 1.05;
        if (free(hide) && free(peek)) nodes.push({ id: b.id, hide, peek, low });
      }
    }
  }
}

export function pickCover(p: EnemyPose, target: Vec3, poses: EnemyPose[], range: number) {
  let best = Infinity, chosen: CoverNode | undefined;
  for (const node of nodes) {
    if (p.rig === 'Heavy' && !node.low) continue;
    const travel = span(p.position, node.hide), shot = span(node.peek, target);
    if (travel > (p.rig === 'Heavy' ? 14 : 7) || shot > range - 0.25 || shot < 3) continue;
    if (poses.some(other => other !== p && other.hp > 0 && other.coverId === node.id)) continue;
    const score = travel + Math.abs(shot - Math.min(14, range * 0.8)) * 0.3 + (node.low ? 0 : 1);
    if (score >= best || !annexVisible(above(node.peek, p.rig === 'Heavy' ? 1.8 : 1.52), target)) continue;
    const hide = above(node.hide, 1.02);
    const dir = toward(hide, target);
    const across = { x: dir.z, y: 0, z: -dir.x };
    if (annexVisible(hide, target) || annexVisible(along(hide, across, 0.18), target)
        || annexVisible(along(hide, across, -0.18), target)) continue;
    best = score;
    chosen = node;
  }
  return chosen;
}
