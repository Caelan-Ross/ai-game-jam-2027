import { DEG, FIXED_DT, direction, type Attack, type SimEvent, type Vec3 } from '../types';
import { GRAVITY, RAMPS, RANGE, SOLIDS, TABLE, rampHeight, type Box, type Ramp } from '../movement/movementSim';

export const CAN_OFFSETS = [-1.7, -0.84, 0, 0.84, 1.7] as const;
export const CAN_RADIUS = 0.11;
export const CAN_HEIGHT = 0.28;
export const HIT_RADIUS = 0.13;
export const HIT_HEIGHT = 0.30;
export const AUTO_RESET_TICKS = 120;

const zero = (): Vec3 => ({ x: 0, y: 0, z: 0 });
const along = (o: Vec3, d: Vec3, t: number): Vec3 => ({ x: o.x + d.x * t, y: o.y + d.y * t, z: o.z + d.z * t });

function makeCans() {
  return CAN_OFFSETS.map((x, id) => {
    const position = { x, y: TABLE.max.y, z: (TABLE.min.z + TABLE.max.z) / 2 };
    return {
      id, position, previousPosition: { ...position }, rotation: zero(), previousRotation: zero(),
      velocity: zero(), angularVelocity: zero(), standing: true, rust: false, hitCount: 0,
      bounced: false, settled: false, travelRemaining: Infinity,
    };
  });
}
export type CanState = ReturnType<typeof makeCans>[number];

// Clip a forward ray against slabs. A wedge has one additional half-space.
export function rayBox(origin: Vec3, dir: Vec3, box: Box, padding = 0): number {
  let near = 0;
  let far = Infinity;
  for (const axis of ['x', 'y', 'z'] as const) {
    const pad = axis === 'y' ? 0 : padding;
    const low = box.min[axis] - pad - origin[axis];
    const high = box.max[axis] + pad - origin[axis];
    if (Math.abs(dir[axis]) < 1e-12) {
      if (low > 0 || high < 0) return Infinity;
    } else {
      const a = low / dir[axis];
      const b = high / dir[axis];
      near = Math.max(near, Math.min(a, b));
      far = Math.min(far, Math.max(a, b));
    }
  }
  if ('degrees' in box) {
    const slope = box.max.y / (box.max.z - box.min.z);
    const delta = dir.y + slope * dir.z;
    const height = slope * (box.max.z - origin.z) - origin.y;
    if (delta === 0 && height < 0) return Infinity;
    if (delta > 0) far = Math.min(far, height / delta);
    if (delta < 0) near = Math.max(near, height / delta);
  }
  return near <= far ? near : Infinity;
}

export function solidDistance(origin: Vec3, dir: Vec3, padding = 0) {
  let distance = dir.y < 0 ? (RANGE.floor - origin.y) / dir.y : Infinity;
  for (const box of SOLIDS) distance = Math.min(distance, rayBox(origin, dir, box, padding));
  for (const ramp of RAMPS) distance = Math.min(distance, rayBox(origin, dir, ramp, padding));
  return distance;
}

export function rayCan(origin: Vec3, dir: Vec3, base: Vec3, radius = 0) {
  const x = origin.x - base.x;
  const z = origin.z - base.z;
  const a = dir.x ** 2 + dir.z ** 2;
  const b = x * dir.x + z * dir.z;
  const c = x ** 2 + z ** 2 - (HIT_RADIUS + radius) ** 2;
  const disc = b * b - a * c;
  if (disc < 0 || (a === 0 && c > 0)) return Infinity;
  let near = a ? Math.max(0, (-b - Math.sqrt(disc)) / a) : 0;
  let far = a ? (-b + Math.sqrt(disc)) / a : Infinity;
  const bottom = base.y - radius - origin.y;
  const top = base.y + HIT_HEIGHT + radius - origin.y;
  if (dir.y === 0) {
    if (bottom > 0 || top < 0) return Infinity;
  } else {
    near = Math.max(near, Math.min(bottom / dir.y, top / dir.y));
    far = Math.min(far, Math.max(bottom / dir.y, top / dir.y));
  }
  return near <= far ? near : Infinity;
}

function surface(p: Vec3) {
  let y: number = RANGE.floor;
  for (const box of [...SOLIDS, ...RAMPS]) {
    if (p.x >= box.min.x && p.x <= box.max.x && p.z >= box.min.z && p.z <= box.max.z) {
      y = Math.max(y, 'degrees' in box ? rampHeight(box as Ramp, p.z) : box.max.y);
    }
  }
  return y;
}

function advanceCan(can: CanState) {
  can.previousPosition = { ...can.position };
  can.previousRotation = { ...can.rotation };
  if (can.standing || can.settled) return;
  const p = can.position;
  const v = can.velocity;
  const speed = Math.hypot(v.x, v.z);
  if (speed > 0) {
    const dir = { x: v.x / speed, y: 0, z: v.z / speed };
    const clearance = solidDistance({ ...p, y: p.y + 0.001 }, dir, CAN_RADIUS);
    const distance = Math.min(speed * FIXED_DT, can.travelRemaining, clearance);
    p.x += distance * dir.x;
    p.z += distance * dir.z;
    can.travelRemaining -= distance;
    if (distance >= clearance || can.travelRemaining <= 0) v.x = v.z = 0;
  }
  v.y -= GRAVITY * FIXED_DT;
  p.y += v.y * FIXED_DT;
  can.rotation = along(can.rotation, can.angularVelocity, FIXED_DT);
  const ground = surface(p);
  if (p.y > ground || v.y >= 0) return;
  p.y = ground;
  if (!can.bounced) {
    can.bounced = true;
    v.y *= -0.32;
    v.x *= 0.55;
    v.z *= 0.55;
  } else {
    can.settled = true;
    can.velocity = zero();
    can.angularVelocity = zero();
    can.rotation.x = Math.PI / 2;
    can.rotation.z = 0;
  }
}

export class CanSim {
  cans = makeCans();
  knockedCount = 0;
  hitCount = 0;
  totalHits = 0;
  totalShots = 0;
  resetTimerTicks = 0;

  constructor(public autoResetEnabled = true) {}

  getSnapshot() {
    return {
      cans: structuredClone(this.cans), knockedCount: this.knockedCount, hitCount: this.hitCount,
      totalHits: this.totalHits, totalShots: this.totalShots, resetTimerTicks: this.resetTimerTicks,
      autoResetEnabled: this.autoResetEnabled,
    };
  }

  reset(tick: number, events: SimEvent[], automatic = false) {
    this.cans = makeCans();
    this.knockedCount = this.hitCount = this.resetTimerTicks = 0;
    events.push({ type: 'cansReset', source: 'range', tick, automatic });
  }

  step(tick: number, events: SimEvent[]) {
    if (this.autoResetEnabled && this.resetTimerTicks && --this.resetTimerTicks === 0) {
      this.reset(tick, events, true);
    }
    for (const can of this.cans) advanceCan(can);
  }

  attack(origin: Vec3, attack: Attack, tick: number, events: SimEvent[]) {
    this.totalShots++;
    const fork = attack.type === 'spearThrust' && attack.width > 0;
    const lanes = attack.type === 'shot' ? attack.lanesDeg : fork ? [-1, 1] : [0];
    const hits = new Map<CanState, { point: Vec3; dir: Vec3; lanes: number }>();
    for (const lane of lanes) {
      const offset = fork ? lane * attack.width / 2 : 0;
      const start = along(origin, { x: Math.cos(attack.yaw), y: 0, z: -Math.sin(attack.yaw) }, offset);
      const dir = direction(attack.yaw - (fork ? 0 : lane * DEG), attack.pitch);
      let closest = solidDistance(start, dir);
      let victim: CanState | undefined;
      for (const can of this.cans) {
        if (!can.standing) continue;
        const t = rayCan(start, dir, can.position, attack.type === 'spearThrust' ? 0.08 : 0);
        if (t <= attack.range && t < closest) {
          closest = t;
          victim = can;
        }
      }
      if (!victim) continue;
      const prior = hits.get(victim);
      if (prior) prior.lanes++;
      else hits.set(victim, { dir, point: along(start, dir, closest), lanes: 1 });
    }

    for (const [can, hit] of hits) {
      const damage = fork ? attack.damage / hits.size : attack.damage * hit.lanes / lanes.length;
      const pull = attack.type === 'altFire' && attack.action === 'pull';
      const dx = pull ? origin.x - can.position.x : hit.dir.x;
      const dz = pull ? origin.z - can.position.z : hit.dir.z;
      const distance = Math.hypot(dx, dz);
      const speed = pull ? 14 : 4;
      if (attack.type === 'altFire' && attack.travel) {
        can.travelRemaining = pull ? Math.min(attack.travel, Math.max(0, distance - attack.separation)) : attack.travel;
      }
      can.velocity = { x: speed * dx / (distance || 1), y: 3.8, z: speed * dz / (distance || 1) };
      can.angularVelocity = { x: can.velocity.z * 2, y: 3 + can.id, z: -can.velocity.x * 2 };
      can.rust = attack.type === 'altFire' ? attack.action === 'impale' : attack.type === 'spearThrust' && attack.rust;
      can.standing = false;
      can.hitCount++;
      this.hitCount++;
      this.totalHits++;
      this.knockedCount++;
      const data = {
        tick, source: 'range' as const, canId: can.id, shotId: attack.shotId, weapon: attack.weapon,
        partIds: attack.partIds, damage, rust: can.rust, point: hit.point, weakPoint: false as const,
      };
      events.push({ ...data, type: 'canHit' }, { ...data, type: 'canKnocked' });
    }
    if (hits.size && this.knockedCount === this.cans.length && this.autoResetEnabled) {
      this.resetTimerTicks = AUTO_RESET_TICKS;
    }
  }
}
