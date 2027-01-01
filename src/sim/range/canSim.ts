import type { RifleShotPlan } from '../weapons/resolver';
import { DEG, FIXED_DT, direction, type Attack, type SimEvent, type Trace, type Vec3 } from '../types';
import { BITE_RAIL, EYE_HEIGHT, GRAVITY, RAMPS, RANGE, SOLIDS, TABLE, rampHeight, type Box, type Ramp } from '../movement/movementSim';

export const CAN_OFFSETS = [-1.7, -0.84, 0, 0.84, 1.7] as const;
export const CAN_RADIUS = 0.11;
export const CAN_HEIGHT = 0.28;
export const HIT_RADIUS = 0.13;
export const HIT_HEIGHT = 0.30;
export const AUTO_RESET_TICKS = 120;

const zero = (): Vec3 => ({ x: 0, y: 0, z: 0 });
const along = (o: Vec3, d: Vec3, t: number): Vec3 => ({ x: o.x + d.x * t, y: o.y + d.y * t, z: o.z + d.z * t });

export const AMMO_POSITIONS = [-2, -1.2, -0.4, 0.4, 1.2, 2].map(x => ({ x, y: 0.09, z: -2.8 - 0.06 * x * x }));

function makeCans() {
  return CAN_OFFSETS.map((x, id) => {
    const position = { x, y: TABLE.max.y, z: (TABLE.min.z + TABLE.max.z) / 2 };
    return {
      id, position, previousPosition: { ...position }, rotation: zero(), previousRotation: zero(),
      velocity: zero(), angularVelocity: zero(), standing: true, rust: false, hitCount: 0,
      scorch: false, scorchUntil: 0, rustUntil: 0, damage: 0, pinnedUntil: 0,
      // End cans stand in for a winding-up foe (left) and a melee guard (right).
      guard: id === CAN_OFFSETS.length - 1, windingUp: id === 0, interrupted: false, markedUntil: 0,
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

// Keep both jaw pads on the lip and the bore clear of the far edge.
export function biteDistance(pos: Vec3, yaw: number, pitch: number) {
  const { min, max } = BITE_RAIL;
  const dir = direction(yaw, 0);
  const near = rayBox({ ...pos, y: pos.y + 1 }, dir, BITE_RAIL);
  if (!Number.isFinite(near) || Math.abs(dir.z) < 1e-6) return Infinity;
  const x = pos.x + near * dir.x;
  const far = near + (max.z - min.z) / Math.abs(dir.z);
  return x >= min.x + 0.07 && x <= max.x - 0.07 && pos.y + EYE_HEIGHT + Math.tan(pitch) * far > max.y
    ? near : Infinity;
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

function toward(origin: Vec3, point: Vec3) {
  const x = point.x - origin.x, y = point.y - origin.y, z = point.z - origin.z;
  const distance = Math.hypot(x, y, z);
  return { distance, dir: { x: x / distance, y: y / distance, z: z / distance } };
}

type Paths = Pick<RifleShotPlan, 'lanesDeg' | 'range' | 'chokeBurst'> & {
  yaw: number; pitch: number; pierceExtra?: number;
};
type Hit = { can: CanState; point: Vec3; dir: Vec3 };

export class CanSim {
  pickups = AMMO_POSITIONS.map(() => 6);
  private centered = -1;
  private holdTicks = 0;
  private mirror: 'left' | 'right' | null = null;
  private guides: Vec3[] = [];
  cans = makeCans();
  knockedCount = 0;
  hitCount = 0;
  totalHits = 0;
  totalShots = 0;
  resetTimerTicks = 0;

  constructor(public autoResetEnabled = true) {}

  getSnapshot() {
    return {
      pickups: [...this.pickups], mirror: this.mirror, guides: structuredClone(this.guides),
      cans: structuredClone(this.cans), knockedCount: this.knockedCount, hitCount: this.hitCount,
      totalHits: this.totalHits, totalShots: this.totalShots, resetTimerTicks: this.resetTimerTicks,
      autoResetEnabled: this.autoResetEnabled,
    };
  }

  reset(tick: number, events: SimEvent[], automatic = false) {
    this.cans = makeCans();
    if (!automatic) this.pickups.fill(6);
    this.centered = -1;
    this.holdTicks = 0;
    this.mirror = null;
    this.guides = [];
    this.knockedCount = this.hitCount = this.resetTimerTicks = 0;
    events.push({ type: 'cansReset', source: 'range', tick, automatic });
  }

  step(tick: number, events: SimEvent[]) {
    if (this.autoResetEnabled && this.resetTimerTicks && --this.resetTimerTicks === 0) {
      this.reset(tick, events, true);
    }
    for (const can of this.cans) {
      if (can.scorch && (can.scorchUntil - tick) % 30 === 0) can.damage += 3;
      if (can.rust && (can.rustUntil - tick) % 30 === 0) can.damage += 4;
      can.scorch = can.scorchUntil > tick;
      can.rust = can.rustUntil > tick;
      if (can.markedUntil <= tick) can.markedUntil = 0;
      if (tick >= can.pinnedUntil) advanceCan(can);
    }
  }

  collect(eye: Vec3, speed: number, magnet: RifleShotPlan['magnetPickup'],
    accept: (rounds: number) => number, tick: number, events: SimEvent[]) {
    if (magnet && speed < magnet.minSpeed) return;
    let rounds = 0;
    const points: Vec3[] = [];
    for (const [i, point] of AMMO_POSITIONS.entries()) {
      if (!this.pickups[i] || Math.hypot(point.x - eye.x, point.z - eye.z) > (magnet?.radius ?? 0.48)) continue;
      const { dir, distance } = toward(eye, point);
      if (distance > solidDistance(eye, dir)) continue;
      const taken = accept(this.pickups[i]);
      if (taken) points.push({ ...point });
      rounds += taken;
      this.pickups[i] -= taken;
    }
    if (rounds) events.push({ type: 'ammoPickup', source: 'range', tick, rounds, magnet: !!magnet, points });
  }

  private lane(start: Vec3, dir: Vec3, range: number, limit = 1, radius = 0) {
    const wall = solidDistance(start, dir);
    const contacts = this.cans.filter(c => c.standing)
      .map(can => ({ can, t: rayCan(start, dir, can.position, radius) }))
      .filter(h => h.t <= range && h.t < wall)
      .sort((a, b) => a.t - b.t || a.can.id - b.can.id).slice(0, limit);
    const hits = contacts.map(({ can, t }) => ({ can, dir, point: along(start, dir, t) }));
    const stopped = hits.length === limit;
    const end = stopped ? hits.at(-1)!.point : along(start, dir, Math.min(wall, range));
    return { hits, end, wall: !stopped && wall <= range };
  }

  // The sight preview, FX and damage share the same first-surface queries.
  trace(origin: Vec3, path: Paths, traces: Trace[] = []) {
    const { yaw, pitch, chokeBurst, range } = path;
    const limit = 1 + (path.pierceExtra ?? 0);
    let start = origin, length = range, lanes = path.lanesDeg;
    if (chokeBurst) {
      const forward = direction(yaw, pitch);
      const trunk = this.lane(origin, forward, range, limit);
      const split = chokeBurst.splitRange;
      const first = trunk.hits[0];
      if (range <= split || solidDistance(origin, forward) <= split ||
        (first && toward(origin, first.point).distance <= split + 1e-9)) {
        traces.push({ end: trunk.end, wall: trunk.wall });
        return [trunk.hits];
      }
      start = along(origin, forward, split);
      traces.push({ end: start, wall: false });
      length -= split;
      if (lanes.length === 1) lanes = chokeBurst.fallbackLanesDeg;
    }
    return lanes.map(lane => {
      const { hits, end, wall } = this.lane(start, direction(yaw - lane * DEG, pitch), length, limit);
      traces.push({ start: start === origin ? undefined : start, end, wall });
      return hits;
    });
  }

  sight(origin: Vec3, yaw: number, pitch: number, plan: RifleShotPlan | null, tick: number) {
    const forward = direction(yaw, pitch);
    const mark = plan?.markTargetTicks;
    const target = mark && this.lane(origin, forward, Infinity).hits[0]?.can;
    if (mark && target) {
      this.holdTicks = this.centered === target.id ? this.holdTicks + 1 : 1;
      this.centered = target.id;
      if (this.holdTicks >= mark.holdTicks) {
        for (const c of this.cans) c.markedUntil = c === target ? tick + mark.durationTicks : 0;
      }
    } else this.centered = -1;
    this.mirror = null;
    if (plan?.rearMirrorRange) {
      let best = plan.rearMirrorRange;
      for (const c of this.cans) {
        const x = c.position.x - origin.x, z = c.position.z - origin.z;
        const distance = Math.hypot(x, z);
        if (!c.standing || x * forward.x + z * forward.z >= 0 || distance > best) continue;
        best = distance;
        this.mirror = x * Math.cos(yaw) - z * Math.sin(yaw) < 0 ? 'left' : 'right';
      }
    }
    this.guides = [];
    if (plan?.guideDeg) {
      const traces: Trace[] = [];
      this.trace(origin, { ...plan, yaw, pitch }, traces);
      this.guides = traces.slice(traces[1]?.start ? 1 : 0).map(t => t.end);
    }
  }

  private contacts(origin: Vec3, attack: Attack): Hit[][] {
    const { yaw, pitch, range } = attack;
    if (attack.type === 'shot') return this.trace(origin, attack, attack.traces);
    const forward = direction(yaw, pitch);
    if (attack.type === 'altFire' && attack.action === 'flameCone') {
      const threshold = Math.cos(attack.coneDeg * DEG / 2);
      const hits: Hit[] = [];
      for (const can of this.cans) {
        if (!can.standing) continue;
        const point = { ...can.position, y: can.position.y + CAN_HEIGHT / 2 };
        const { dir, distance } = toward(origin, point);
        const dot = dir.x * forward.x + dir.y * forward.y + dir.z * forward.z;
        if (distance <= range && dot >= threshold && distance < solidDistance(origin, dir)) hits.push({ can, dir, point });
      }
      return [hits];
    }
    const spear = attack.type === 'spearThrust';
    const offsets = spear && attack.width ? [-attack.width / 2, attack.width / 2] : [0];
    return offsets.map(offset => {
      const start = along(origin, { x: Math.cos(yaw), y: 0, z: -Math.sin(yaw) }, offset);
      return this.lane(start, forward, range, 1, spear ? 0.08 : 0).hits;
    });
  }

  attack(origin: Vec3, attack: Attack, tick: number, events: SimEvent[]) {
    this.totalShots++;
    const lanes = this.contacts(origin, attack);
    const hits = new Map<CanState, Hit & { lanes: number }>();
    for (const lane of lanes) for (const hit of lane) {
      const prior = hits.get(hit.can);
      if (prior) prior.lanes++;
      else hits.set(hit.can, { ...hit, lanes: 1 });
    }
    for (const [can, hit] of hits) {
      const spear = attack.type === 'spearThrust';
      const guardBroken = spear && can.guard && !!attack.guardBreak;
      if (spear && can.guard) {
        if (!attack.guardBreak) continue;
        can.guard = false;
      }
      if (attack.type === 'shot' && attack.interrupt && can.windingUp) {
        can.windingUp = false;
        can.interrupted = true;
      }
      const damage = spear ? attack.damage / hits.size : attack.damage * hit.lanes / lanes.length;
      const drag = spear ? attack.pull : undefined;
      const pull = drag || (attack.type === 'altFire' && attack.action === 'pull');
      const dx = pull ? origin.x - can.position.x : hit.dir.x;
      const dz = pull ? origin.z - can.position.z : hit.dir.z;
      const distance = Math.hypot(dx, dz);
      const speed = drag ? drag.distance / (drag.ticks * FIXED_DT) : pull ? 14 : 4;
      if (drag) can.travelRemaining = Math.min(drag.distance, Math.max(0, distance - drag.separation));
      if (attack.type === 'altFire' && attack.action !== 'flameCone' && attack.travel) {
        can.travelRemaining = pull ? Math.min(attack.travel, Math.max(0, distance - attack.separation)) : attack.travel;
      }
      can.velocity = { x: speed * dx / (distance || 1), y: 3.8, z: speed * dz / (distance || 1) };
      can.angularVelocity = { x: can.velocity.z * 2, y: 3 + can.id, z: -can.velocity.x * 2 };
      can.rust = attack.type === 'altFire' ? attack.action === 'impale' : spear && attack.rust;
      can.scorch = attack.type === 'altFire' ? attack.action === 'flameCone' : attack.type === 'shot' && !!attack.scorch;
      if (can.scorch) can.scorchUntil = tick + 120;
      if (can.rust) can.rustUntil = tick + 180;
      if (spear && attack.heavy) can.pinnedUntil = tick + 36;
      can.damage += damage;
      can.standing = false;
      can.hitCount++;
      this.hitCount++;
      this.totalHits++;
      this.knockedCount++;
      const data = {
        tick, source: 'range' as const, canId: can.id, shotId: attack.shotId, weapon: attack.weapon,
        interrupted: can.interrupted, guardBroken,
        partIds: attack.partIds, damage, rust: can.rust, scorch: can.scorch, point: hit.point, weakPoint: false as const,
      };
      events.push({ ...data, type: 'canHit' }, { ...data, type: 'canKnocked' });
    }
    if (hits.size && this.knockedCount === this.cans.length && this.autoResetEnabled) {
      this.resetTimerTicks = AUTO_RESET_TICKS;
    }
  }
}
