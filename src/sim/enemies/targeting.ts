import { COVER, annexDistance, annexVisible } from '../range/annexGeometry';
import { bulletFlightTicks } from '../range/canSim';
import { DEG, direction, type Trace, type Vec3 } from '../types';
import type { RifleShotPlan } from '../weapons/resolver';
import { enemyAnatomy } from './anatomy';
import type { EnemyPose, Role, Zone } from './types';

export const span = (a: Vec3, b: Vec3) => Math.hypot(a.x - b.x, a.z - b.z);
export const distance = (a: Vec3, b: Vec3) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
export const above = (p: Vec3, h: number): Vec3 => ({ ...p, y: p.y + h });
export const along = (p: Vec3, d: Vec3, t: number): Vec3 =>
  ({ x: p.x + d.x * t, y: p.y + d.y * t, z: p.z + d.z * t });
export const dot = (a: Vec3, b: Vec3) => a.x * b.x + a.y * b.y + a.z * b.z;
export const bearing = (a: Vec3, b: Vec3) => Math.atan2(b.x - a.x, b.z - a.z);
export function toward(a: Vec3, b: Vec3) {
  const d = distance(a, b) || 1;
  return { x: (b.x - a.x) / d, y: (b.y - a.y) / d, z: (b.z - a.z) / d };
}

function ramp(t: number) {
  t = Math.max(0, Math.min(1, t));
  return t * t * (3 - 2 * t);
}

// Height above the lip needed to clear the magazine and supporting hand
// at full extension. These four weapons carry the exposed fastener.
const pinHeight: Partial<Record<Role, number>> = {
  reel_hand: 0.25, bell_runner: 0.29, fan_gunner: 0.43, surveyor: 0.34,
};

// Turn the weapon parallel to the nearest steel face, clear the lip before
// swinging it out to aim, then tuck it away before dropping to a knee. Use
// geometry rather than the selected AI node so a passive dummy does it too.
function coverCarry(p: EnemyPose, tick: number, c: number, s: number): EnemyPose['carry'] {
  if (p.rig !== 'Light' || !p.hp) return;
  for (const { min, max } of COVER) {
    const dx = Math.max(min.x, Math.min(max.x, p.position.x)) - p.position.x;
    const dz = Math.max(min.z, Math.min(max.z, p.position.z)) - p.position.z;
    const d = Math.hypot(dx, dz), lip = max.y - p.position.y;
    if (d >= 1.35 || lip <= 0 || !d) continue;
    const forward = (dx * s + dz * c) / d, across = (dx * c - dz * s) / d;
    const near = ramp((1.35 - d) / 0.62) * ramp((forward - 0.12) / 0.55);
    if (!near) continue;
    const age = tick - p.stateSince;
    const open = p.state === 'attack' ? 1 : p.state === 'recover' ? 1 - ramp(age / 6)
      : p.state === 'telegraph' ? ramp(age / 14) : 0;
    return {
      fold: near * (1 - open), lip, yaw: Math.atan2(across, forward) + Math.PI / 2,
      lift: lip < 1.5 ? near * ramp(open * 4) : 0, reach: Math.min(0.31, d - 0.215),
    };
  }
}

export function poseColliders(p: EnemyPose, tick = p.stateSince) {
  const { head, weak } = enemyAnatomy(p.role);
  const c = Math.cos(p.yaw), s = Math.sin(p.yaw);
  const world = (v: Vec3, drop: number) => ({
    x: p.position.x + v.x * c + v.z * s, y: p.position.y + v.y - drop, z: p.position.z + v.z * c - v.x * s,
  });
  p.head = world(head, p.crouch);
  const height = pinHeight[p.role];
  p.carry = coverCarry(p, tick, c, s);
  if (p.carry && height !== undefined) {
    // These four pins live on moving hardware. Keep the collision sphere
    // and the socket driving both wrists in the same reference frame.
    const { fold, yaw, lip, lift, reach } = p.carry;
    const nx = -Math.cos(yaw), nz = Math.sin(yaw);
    // Bring the breech within reach of the support hand for the reload.
    weak.x += (0.10 + 0.21 * Math.max(0, nx)) * fold;
    const offset = Math.max(0, weak.x * nx + weak.z * nz - reach) * fold;
    weak.x -= nx * offset;
    weak.z -= nz * offset;
    weak.y += Math.max(0, lip + height - weak.y) * lift;
  }
  p.weak = world(weak, p.role === 'brakeman' ? 0 : p.crouch);
}

function sphere(o: Vec3, dir: Vec3, center: Vec3, radius: number) {
  const x = center.x - o.x, y = center.y - o.y, z = center.z - o.z;
  const t = x * dir.x + y * dir.y + z * dir.z;
  const disc = t * t - (x * x + y * y + z * z - radius * radius);
  if (disc < 0 || t + Math.sqrt(disc) < 0) return Infinity;
  return Math.max(0, t - Math.sqrt(disc));
}

// A finite vertical cylinder, including its caps when looking down from the gantry.
export function bodyDistance(o: Vec3, d: Vec3, base: Vec3, top: number, radius: number) {
  const x = o.x - base.x, z = o.z - base.z;
  const a = d.x * d.x + d.z * d.z, b = x * d.x + z * d.z;
  const c = x * x + z * z - radius * radius;
  const disc = b * b - a * c;
  if (disc < 0 || (!a && c > 0)) return Infinity;
  let near = a ? Math.max(0, (-b - Math.sqrt(disc)) / a) : 0;
  let far = a ? (-b + Math.sqrt(disc)) / a : Infinity;
  if (!d.y) {
    if (o.y < base.y || o.y > top) return Infinity;
  } else {
    const low = (base.y - o.y) / d.y, high = (top - o.y) / d.y;
    near = Math.max(near, Math.min(low, high));
    far = Math.min(far, Math.max(low, high));
  }
  return near <= far ? near : Infinity;
}

export function guarding(p: EnemyPose, from: Vec3) {
  return p.guard && Math.cos(p.yaw - bearing(p.position, from)) >= 0.5;
}

export function enemyContact(o: Vec3, d: Vec3, p: EnemyPose, padding = 0) {
  const heavy = p.rig === 'Heavy';
  const head = sphere(o, d, p.head, (heavy ? 0.285 : 0.235) + padding);
  const body = bodyDistance(o, d, p.position, p.head.y - 0.17 + padding, (heavy ? 0.44 : 0.32) + padding);
  const weak = sphere(o, d, p.weak, p.weakRadius + padding);
  const t = Math.min(head, body, weak);
  // A fastener on the far side of the torso cannot be shot through it.
  const zone: Zone = t === weak ? 'weak' : guarding(p, o) ? 'guard' : t === head ? 'head' : 'body';
  return { p, t, zone, point: along(o, d, t), flightTicks: 0 };
}
export type Contact = ReturnType<typeof enemyContact>;

export function lane(poses: EnemyPose[], o: Vec3, d: Vec3, range: number, limit = 1, radius = 0) {
  const wall = annexDistance(o, d, radius);
  const hits = poses.filter(p => p.hp > 0).map(p => enemyContact(o, d, p, radius))
    .filter(h => h.t <= range && h.t < wall)
    .sort((a, b) => a.t - b.t || a.p.id - b.p.id).slice(0, limit);
  const guard = hits.findIndex(h => h.zone === 'guard');
  if (guard >= 0) hits.length = guard + 1;
  const stopped = hits.length === limit || guard >= 0;
  const end = stopped ? hits.at(-1)!.point : along(o, d, Math.min(range, wall));
  return { hits, end, wall: !stopped && wall <= range };
}

type Path = Pick<RifleShotPlan, 'lanesDeg' | 'range' | 'chokeBurst'> & {
  yaw: number; pitch: number; pierceExtra?: number; audioCue?: RifleShotPlan['audioCue'];
};

// Sawblade and live fire share the same split point, lane order and body budget.
export function trace(poses: EnemyPose[], eye: Vec3, path: Path, traces: Trace[]) {
  const { yaw, pitch, chokeBurst } = path;
  const forward = direction(yaw, pitch);
  const limit = 1 + (path.pierceExtra ?? 0);
  let start = eye, range = path.range, angles = path.lanesDeg, delay = 0;
  function record(result: ReturnType<typeof lane>) {
    const { hits, end, wall } = result;
    const length = distance(start, end);
    const flightTicks = bulletFlightTicks(length, path.audioCue === 'slag_three');
    traces.push({ start: start === eye ? undefined : start, end, wall, flightTicks });
    for (const h of hits) h.flightTicks = delay + Math.max(1, Math.round(flightTicks * h.t / Math.max(length, 1e-6)));
    return hits;
  }
  if (chokeBurst) {
    const split = chokeBurst.splitRange;
    const trunk = lane(poses, eye, forward, range, limit);
    if (range <= split || annexDistance(eye, forward) <= split || trunk.hits[0]?.t <= split + 1e-9) {
      return [record(trunk)];
    }
    start = along(eye, forward, split);
    delay = bulletFlightTicks(split, false);
    traces.push({ end: start, wall: false, flightTicks: delay });
    range -= split;
    if (angles.length === 1) angles = chokeBurst.fallbackLanesDeg;
  }
  return angles.map(angle => record(lane(poses, start, direction(yaw - angle * DEG, pitch), range, limit)));
}

// Test exposed upper and lower body samples so a low barrier masks the legs
// without sheltering a visible face, and a sweep close to the nozzle still hits.
export function conePoint(o: Vec3, d: Vec3, base: Vec3, eye: Vec3, range: number, coneDeg: number) {
  const threshold = Math.cos(coneDeg * DEG / 2);
  for (const point of [above(base, (eye.y - base.y) * 0.75), eye, above(base, 0.45)]) {
    if (distance(o, point) <= range && dot(d, toward(o, point)) >= threshold && annexVisible(o, point)) return point;
  }
}
