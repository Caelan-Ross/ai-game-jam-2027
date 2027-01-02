import { PLAYER_PULSE } from '../weapons/damage';
import type { RifleShotPlan } from '../weapons/resolver';
import { DEG, FIXED_DT, FIXED_HZ, direction, type Attack, type SimEvent, type Trace, type Vec3 } from '../types';
import { BITE_RAIL, EYE_HEIGHT, GRAVITY, RAMPS, RANGE, SOLIDS, TABLE, rampHeight, type Box, type Ramp } from '../movement/movementSim';

export const CAN_OFFSETS = [-1.7, -0.84, 0, 0.84, 1.7] as const;
export const CAN_RADIUS = 0.11;
export const CAN_HEIGHT = 0.28;
export const HIT_RADIUS = 0.13;
export const HIT_HEIGHT = 0.30;
export const AUTO_RESET_TICKS = 120;

// A hit reserves the can immediately. Keep it on the bench until the steel
// reaches it, then release its existing impulse and travel budget unchanged.
export function launcherFlightTicks(action: 'impale' | 'pull', distance: number) {
  return Math.max(6, Math.ceil(distance / ((action === 'pull' ? 24 : 32) * FIXED_DT)));
}

// One clock for the painted target, the streak, the spark and the sound.
// The eye is a stable datum even when a sight or recoil moves the muzzle.
export function bulletFlightTicks(distance: number, heavy: boolean) {
  return Math.min(14, Math.max(4, Math.round(distance / ((heavy ? 52 : 74) * FIXED_DT))));
}

const zero = (): Vec3 => ({ x: 0, y: 0, z: 0 });
const along = (o: Vec3, d: Vec3, t: number): Vec3 => ({ x: o.x + d.x * t, y: o.y + d.y * t, z: o.z + d.z * t });

export const AMMO_POSITIONS = [-2, -1.2, -0.4, 0.4, 1.2, 2].map(x => ({ x, y: 0.09, z: -2.8 - 0.06 * x * x }));

// A separate supply on either side of the rifle trays. These stay on the
// ground when a tray is hooked or the Magnet Mag pulls in rifle rounds.
export const PISTOL_BOXES = [
  { x: -0.38, y: 0.08, z: -0.94, yaw: 0.18 },
  { x: 0.26, y: 0.08, z: -4.16, yaw: -0.23 },
];
export const PISTOL_RESTOCK_TICKS = 4 * FIXED_HZ;
export const PISTOL_BOX_ROUNDS = 18;

// Give the near rail crown room. The hook and the instanced cartridges
// use the same tilted tray footprints, including the first offset tie.
export const AMMO_TRAYS = AMMO_POSITIONS.map(({x,y,z},i) => ({
  x:x-(i ? 0 : 0.157), y, z, yaw:i ? 0.18*Math.sin(3.7*i) : -0.37,
}));
const trayBounds: Box = { id:'tray', min:{x:-0.175,y:0,z:-0.125}, max:{x:0.175,y:0.253,z:0.125} };
const reelTicks = 24;

function trayDistance(eye: Vec3, dir: Vec3, tray: typeof AMMO_TRAYS[number], padding = 0) {
  const c = Math.cos(tray.yaw), s = Math.sin(tray.yaw);
  const local = (x: number, y: number, z: number) => ({ x:c*x-s*z, y, z:s*x+c*z });
  return rayBox(local(eye.x-tray.x,eye.y,eye.z-tray.z),local(dir.x,dir.y,dir.z),trayBounds,padding);
}

function makeCans() {
  return CAN_OFFSETS.map((x, id) => {
    const position = { x, y: TABLE.max.y, z: (TABLE.min.z + TABLE.max.z) / 2 };
    return {
      id, position, previousPosition: { ...position }, rotation: zero(), previousRotation: zero(),
      velocity: zero(), angularVelocity: zero(), standing: true, rust: false, hitCount: 0,
      scorch: false, scorchUntil: 0, rustUntil: 0, damage: 0, pinnedUntil: 0, contactTick: 0,
      // End cans stand in for a winding-up foe (left) and a melee guard (right).
      guard: id === CAN_OFFSETS.length - 1, windingUp: id === 0, interrupted: false, markedUntil: 0,
      bounced: false, settled: false, travelRemaining: Infinity, restPitch: Math.PI / 2,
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
export function biteDistance(pos: Vec3, yaw: number, pitch: number, rail = BITE_RAIL) {
  const { min, max } = rail;
  const dir = direction(yaw, 0);
  const near = rayBox({ ...pos, y: pos.y + 1 }, dir, rail);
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
    can.rotation.x = can.restPitch;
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
type Hit = { can: CanState; point: Vec3; dir: Vec3; flightTicks?: number };
type Stroke = { origin: Vec3; yaw: number; pitch: number; extension: number };
type Thrust = Extract<Attack, { type: 'spearThrust' }>;
const SWEEP_TICKS = 6;
const CONE = Math.tan(25 * DEG);

export class CanSim {
  pickups = AMMO_POSITIONS.map(() => 6);
  private pistolRestock = PISTOL_BOXES.map(() => 0);
  private trays = AMMO_TRAYS.map(t => ({...t}));
  private tow?: { id:number; from:Vec3; to:Vec3; contact:number };
  private centered = -1;
  private holdTicks = 0;
  private mirror: 'left' | 'right' | null = null;
  private guides: Vec3[] = [];
  private stroke: Stroke[] = [];
  private thrustPoint: Vec3 | null = null;
  cans = makeCans();
  knockedCount = 0;
  hitCount = 0;
  totalHits = 0;
  totalShots = 0;
  resetTimerTicks = 0;

  constructor(public autoResetEnabled = true) {}

  getSnapshot() {
    return {
      pistolBoxes: PISTOL_BOXES.map((box,i) => ({ ...box, respawnTicks: this.pistolRestock[i] })),
      pickups: [...this.pickups], trays: this.trays.map(t => ({...t})), mirror: this.mirror, guides: structuredClone(this.guides),
      thrustPoint: this.thrustPoint && { ...this.thrustPoint },
      cans: structuredClone(this.cans), knockedCount: this.knockedCount, hitCount: this.hitCount,
      totalHits: this.totalHits, totalShots: this.totalShots, resetTimerTicks: this.resetTimerTicks,
      autoResetEnabled: this.autoResetEnabled,
    };
  }

  reset(tick: number, events: SimEvent[], automatic = false) {
    this.stroke.length = 0;
    this.thrustPoint = null;
    this.cans = makeCans();
    this.tow = undefined;
    if (!automatic) {
      this.pickups.fill(6);
      this.pistolRestock.fill(0);
      this.trays = AMMO_TRAYS.map(t => ({...t}));
    }
    this.centered = -1;
    this.holdTicks = 0;
    this.mirror = null;
    this.guides = [];
    this.knockedCount = this.hitCount = this.resetTimerTicks = 0;
    events.push({ type: 'cansReset', source: 'range', tick, automatic });
  }

  step(tick: number, events: SimEvent[]) {
    for (let box = 0; box < this.pistolRestock.length; box++) {
      if (this.pistolRestock[box] && --this.pistolRestock[box] === 0) {
        // Wake the reduced-motion renderer even if the player is idle.
        events.push({ type: 'pistolRestock', source: 'range', tick, box });
      }
    }
    if (this.autoResetEnabled && this.resetTimerTicks && --this.resetTimerTicks === 0) {
      this.reset(tick, events, true);
    }
    if (this.tow && tick >= this.tow.contact) {
      const { id, from, to, contact } = this.tow;
      const t = Math.min(1,(tick-contact)/reelTicks);
      const slide = t*t*(3-2*t);
      this.trays[id].x = from.x + (to.x-from.x)*slide;
      this.trays[id].z = from.z + (to.z-from.z)*slide;
      if (t === 1) this.tow = undefined;
    }
    for (const can of this.cans) {
      if (can.scorch && (can.scorchUntil - tick) % 30 === 0) can.damage += PLAYER_PULSE.scorch;
      if (can.rust && (can.rustUntil - tick) % 30 === 0) can.damage += PLAYER_PULSE.rust;
      can.scorch = can.scorchUntil > tick;
      can.rust = can.rustUntil > tick;
      if (can.markedUntil <= tick) can.markedUntil = 0;
      if (tick >= can.pinnedUntil) advanceCan(can);
    }
  }

  collectPistol(eye: Vec3, accept: (rounds: number) => number, tick: number, events: SimEvent[]) {
    for (const [box, point] of PISTOL_BOXES.entries()) {
      if (this.pistolRestock[box] || Math.hypot(point.x-eye.x, point.z-eye.z) > 0.56) continue;
      const rounds = accept(PISTOL_BOX_ROUNDS);
      if (!rounds) continue;
      this.pistolRestock[box] = PISTOL_RESTOCK_TICKS;
      events.push({ type: 'pistolPickup', source: 'range', tick, box, rounds });
    }
  }

  collect(eye: Vec3, speed: number, magnet: RifleShotPlan['magnetPickup'],
    accept: (rounds: number) => number, tick: number, events: SimEvent[]) {
    if (magnet && speed < magnet.minSpeed) return;
    let rounds = 0;
    const points: Vec3[] = [];
    for (const [i, tray] of this.trays.entries()) {
      if (this.tow?.id === i) continue;
      // Keep the original pickup radii and markers until a tray moves.
      const point = tray.x === AMMO_TRAYS[i].x && tray.z === AMMO_TRAYS[i].z ? AMMO_POSITIONS[i] : tray;
      if (!this.pickups[i] || Math.hypot(point.x - eye.x, point.z - eye.z) > (magnet?.radius ?? 0.48)) continue;
      const { dir, distance } = toward(eye, point);
      if (distance > solidDistance(eye, dir)) continue;
      const taken = accept(this.pickups[i]);
      if (taken) points.push({ x:point.x, y:point.y, z:point.z });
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

  // Loose trays can skid over the dirt. A table, rail or wall takes the
  // load without moving. Only an ordinary pickup can grant ammunition.
  private hookTray(eye: Vec3, dir: Vec3, limit: number, travel: number, separation: number, tick: number) {
    let distance = Math.min(limit,solidDistance(eye,dir)), id = -1;
    for (const [i,tray] of this.trays.entries()) {
      if (!this.pickups[i]) continue;
      const t = trayDistance(eye,dir,tray);
      if (t < distance) { id = i; distance = t; }
    }
    if (id < 0) return;
    const tray = this.trays[id];
    const dx = eye.x-tray.x, dz = eye.z-tray.z;
    const span = Math.hypot(dx,dz);
    const back = { x:dx/(span || 1), y:0, z:dz/(span || 1) };
    let stop = Math.min(travel,Math.max(0,span-separation),solidDistance(tray,back,0.215));
    for (const [i,other] of this.trays.entries()) {
      if (i !== id && this.pickups[i]) stop = Math.min(stop,trayDistance(tray,back,other,0.215));
    }
    this.tow = { id, from:{...tray}, to:along(tray,back,stop), contact:tick+launcherFlightTicks('pull',distance) };
    return { trayId:id, point:along(eye,dir,distance) };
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

  // Preserve the weapon's single contact beat and damage budget. Track the
  // actual path to that beat over the last 100 ms, including lunge and look.
  private extendThrust(origin: Vec3, yaw: number, pitch: number, ticksLeft: number) {
    if (ticksLeft >= SWEEP_TICKS) return;
    if (ticksLeft === SWEEP_TICKS - 1) this.stroke.length = 0;
    this.stroke.push({ origin: { ...origin }, yaw, pitch, extension: 1 - ticksLeft * 0.11 });
  }

  // The pose previews exactly the same nearest surface and guard preference
  // as the damage sweep. Keep that point fixed as the can leaves the bench.
  guideThrust(eye: Vec3, yaw: number, pitch: number, ticksLeft: number | undefined, range: number, width: number) {
    if (ticksLeft === undefined) {
      this.thrustPoint = null;
      this.stroke.length = 0;
    } else if (ticksLeft > 0) {
      this.extendThrust(eye,yaw,pitch,ticksLeft);
      this.thrustPoint = this.candidates(eye,yaw,pitch,range,width)[0]?.point ?? null;
    }
  }

  private candidates(start: Vec3, yaw: number, pitch: number, range: number, width: number) {
    const halfWidth = width / 2;
    const candidates: (Hit & { offset: number; distance: number })[] = [];
    const right = direction(yaw - Math.PI / 2, 0);
    const up = direction(yaw, pitch + Math.PI / 2);
    const forward = direction(yaw, pitch);
    for (const can of this.cans) {
      if (!can.standing) continue;
      const centre = { ...can.position, y: can.position.y + CAN_HEIGHT / 2 };
      const { dir, distance } = toward(start, centre);
      const dot = (axis: Vec3) => distance * (axis.x * dir.x + axis.y * dir.y + axis.z * dir.z);
      const depth = dot(forward);
      if (depth <= 0) continue;
      // End caps preserve each haft's longitudinal reach. The capsule
      // forgives close vertical error and opens into a cone further out.
      const t = rayCan(start, dir, can.position);
      if (t > range + 0.08) continue;
      const across = Math.max(0, Math.abs(dot(right)) - halfWidth);
      const above = Math.abs(dot(up));
      const offset = Math.hypot(across, above);
      if (offset > Math.max(0.62 + HIT_RADIUS, depth * CONE)) continue;
      if (t >= solidDistance(start, dir)) continue;
      candidates.push({ can, point: along(start, dir, t), dir, offset, distance: t });
    }
    candidates.sort((a, b) => a.offset - b.offset || a.can.id - b.can.id);
    // Keep testing previously touched cans so a stationary jab doesn't
    // advance through an entire row as each sample is taken.
    const cleave = halfWidth && !candidates[0]?.can.guard;
    return candidates.slice(0,cleave ? 2 : 1);
  }

  private sweep(origin: Vec3, attack: Thrust): Hit[] {
    const struck = new Map<CanState, Hit>();
    const sample = (start: Vec3, yaw: number, pitch: number, extension: number) => {
      const hits = this.candidates(start,yaw,pitch,attack.range,attack.width);
      for (const h of hits) {
        if (h.distance <= attack.range * extension + 0.08) {
          struck.set(h.can,h);
          if (h === hits[0]) this.thrustPoint = h.point;
        }
      }
    };
    this.extendThrust(origin, attack.yaw, attack.pitch, 0);
    let prev = this.stroke[0];
    for (const pose of this.stroke) {
      const angle = pose.yaw - prev.yaw;
      const yaw = Math.atan2(Math.sin(angle), Math.cos(angle));
      const pitch = pose.pitch - prev.pitch;
      // Subdivide a fast mouse flick until even the longest tip can't skip
      // over the forgiving volume between adjacent fixed ticks.
      const steps = Math.max(1, Math.ceil(attack.range * Math.hypot(yaw, pitch) / 0.6));
      for (let i = 1; i <= steps; i++) {
        const f = i / steps;
        const position = i === steps ? pose.origin : {
          x: prev.origin.x + f * (pose.origin.x - prev.origin.x),
          y: prev.origin.y + f * (pose.origin.y - prev.origin.y),
          z: prev.origin.z + f * (pose.origin.z - prev.origin.z),
        };
        sample(position, prev.yaw + yaw * f, prev.pitch + pitch * f, prev.extension + f * (pose.extension - prev.extension));
      }
      prev = pose;
    }
    this.stroke.length = 0;
    return [...struck.values()].sort((a, b) => a.can.id - b.can.id);
  }

  private contacts(origin: Vec3, attack: Attack): Hit[][] {
    const { yaw, pitch, range } = attack;
    if (attack.type === 'shot') return this.trace(origin, attack, attack.traces);
    if (attack.type === 'spearThrust') return [this.sweep(origin, attack)];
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
    return [this.lane(origin, forward, range).hits];
  }

  attack(origin: Vec3, attack: Attack, tick: number, events: SimEvent[]) {
    this.totalShots++;
    const lanes = this.contacts(origin, attack);
    if (attack.type === 'altFire' && attack.action === 'pull') {
      const first = lanes[0][0];
      const limit = first ? toward(origin,first.point).distance : attack.range;
      const tray = this.hookTray(origin,direction(attack.yaw,attack.pitch),limit,attack.travel,attack.separation,tick);
      if (tray) {
        events.push({ type:'trayHooked', source:'range', tick, shotId:attack.shotId, ...tray });
        return;
      }
    }
    if (attack.type === 'shot' && attack.traces) {
      const traces = attack.traces, heavy = attack.audioCue === 'slag_three';
      // A split has a shared trunk before the secondary trajectories.
      const firstLane = traces.length-lanes.length;
      for (const [i,trace] of traces.entries()) {
        const start = trace.start ?? origin;
        const distance = toward(start,trace.end).distance;
        trace.flightTicks = bulletFlightTicks(distance,heavy);
        const delay = trace.start ? traces[0].flightTicks! : 0;
        // Piercing rounds can touch cans before the end of the same lane.
        for (const hit of lanes[i-firstLane] ?? []) {
          const fraction = toward(start,hit.point).distance / Math.max(distance,1e-6);
          hit.flightTicks = delay + Math.max(1,Math.round(trace.flightTicks*fraction));
        }
      }
    }
    const hits = new Map<CanState, Hit & { lanes: number }>();
    for (const lane of lanes) for (const hit of lane) {
      const prior = hits.get(hit.can);
      if (prior) prior.lanes++;
      else hits.set(hit.can, { ...hit, lanes: 1 });
    }
    const victims = attack.type === 'spearThrust' && !attack.guardBreak
      ? [...hits.keys()].filter(c => !c.guard).length : hits.size;
    for (const [can, hit] of hits) {
      const spear = attack.type === 'spearThrust';
      const guardBroken = spear && can.guard && !!attack.guardBreak;
      if (spear && can.guard) {
        if (!attack.guardBreak) {
          events.push({ type: 'guardHit', source: 'range', tick, canId: can.id, shotId: attack.shotId, point: hit.point });
          continue;
        }
        can.guard = false;
      }
      if (attack.type === 'shot' && attack.interrupt && can.windingUp) {
        can.windingUp = false;
        can.interrupted = true;
      }
      const damage = spear ? attack.damage / victims : attack.damage * hit.lanes / lanes.length;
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
      // Reserve hits on the authoritative attack tick. Physical projectiles
      // delay the impulse, paint, counter and hit marker until contact.
      can.contactTick = tick + (hit.flightTicks ?? 0);
      if (spear && attack.heavy && !guardBroken) can.pinnedUntil = tick + 36;
      if (attack.type === 'altFire' && (attack.action === 'impale' || attack.action === 'pull')) {
        // Roll onto the opposite face so the shaft stays above the floor.
        if (attack.action === 'impale' && hit.dir.z < 0) can.restPitch = -Math.PI / 2;
        can.contactTick = tick + launcherFlightTicks(attack.action, toward(origin, hit.point).distance);
      }
      if (can.contactTick > tick) can.pinnedUntil = can.contactTick;
      can.damage += damage;
      can.standing = false;
      can.hitCount++;
      this.hitCount++;
      this.totalHits++;
      this.knockedCount++;
      const data = {
        tick, source: 'range' as const, canId: can.id, shotId: attack.shotId, weapon: attack.weapon,
        contactTick: can.contactTick,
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
