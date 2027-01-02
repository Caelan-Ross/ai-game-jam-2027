import { PLAYER_RADIUS } from '../movement/movementSim';
import { annexDistance, annexVisible } from '../range/annexGeometry';
import { DEG, FIXED_DT, direction, type Vec3 } from '../types';
import { applyStatus, damage, force, provoke, stagger, type Battle, type Fighter } from './combat';
import { strikes } from './registry';
import { above, along, bearing, bodyDistance, conePoint, dot, enemyContact, guarding, span, toward } from './targeting';
import type { CombatCue, EnemyFrame, EnemyPose, Strike, Zone } from './types';

type Projectile = EnemyFrame['projectiles'][number];
interface Round {
  shot: Projectile;
  shooter: EnemyPose;
  dir: Vec3;
  remaining: number;
  pierced?: number;
  branch: boolean;
}
const fan = [-12, -6, 0, 6, 12];
const melee = (strike: Strike) => strike === 'barb' || strike === 'pole';
const offset = (dir: Vec3, angle: number) => {
  const c = Math.cos(angle * DEG), s = Math.sin(angle * DEG);
  return { x: dir.x * c + dir.z * s, y: dir.y, z: dir.z * c - dir.x * s };
};
export const muzzle = (p: EnemyPose) => above(p.head, -0.15);

function targets(b: Battle, p: EnemyPose) {
  const self = b.fighters.find(f => f.pose === p);
  const result: { id: number; position: Vec3; eye: Vec3; fighter?: Fighter }[] = [];
  if (!b.input.playerOutside && (b.input.mode === 'hostile' || self?.threats.has(0))) {
    result.push({ id: 0, position: b.input.position, eye: b.input.eye });
  }
  if (b.input.mode === 'skirmish') {
    for (const f of b.fighters) {
      const t = f.pose;
      if (t.hp && t.faction !== p.faction) result.push({ id: t.id, position: t.position, eye: t.head, fighter: f });
    }
  }
  return result;
}

export class Arsenal {
  private rounds: Round[] = [];
  private serial = 0;
  private guardReady = 0;

  canGuard(tick: number) { return tick >= this.guardReady; }
  snapshot() { return this.rounds.map(r => r.shot); }
  clearRounds() { this.rounds.length = 0; }

  private impact(b: Battle, actor: EnemyPose, strike: Strike, point: Vec3, zone: Zone, victim?: Fighter) {
    const { tick, position, yaw, guarding: guard } = b.input;
    const hit: CombatCue = { kind: 'impact', tick, actor: actor.id, victim: victim?.pose.id ?? 0, strike,
      point, zone, origin: { ...actor.position }, faction: actor.faction, role: actor.role };
    const amount = strikes[strike].damage;
    const pulling = strike === 'hook' || strike === 'barb';
    if (!victim) {
      const facing = dot(direction(yaw, 0), toward(position, { ...actor.position, y: position.y }));
      if (melee(strike) && guard && this.canGuard(tick) && facing >= Math.SQRT1_2) {
        this.guardReady = tick + 48;
        b.cues.push({ ...hit, kind: 'block', zone: 'guard' });
        return;
      }
      b.cues.push({ ...hit, kind: 'hurt', amount });
      if (pulling) b.cues.push({ ...hit, kind: 'pull', amount: strike === 'hook' ? 6 : 1.2 });
      return;
    }
    const p = victim.pose;
    if (zone === 'guard') {
      b.cues.push({ ...hit, kind: 'block' });
      return;
    }
    provoke(b, victim, actor.id, actor.position);
    damage(b, p, hit, amount);
    if (!p.hp) return;
    if (strike === 'lance') applyStatus(b, p, 'scorch', 'flame_lance', 120, actor.id);
    if (strike === 'punch') stagger(victim, tick, 24);
    if (strike === 'hook') force(victim, actor.position, tick, 6, 1.5, 24);
    if (strike === 'barb') force(victim, actor.position, tick, 1.2, 1, 12);
  }

  private launch(p: EnemyPose, origin: Vec3, dir: Vec3, remaining: number, branch = false) {
    const shot: Projectile = { id: ++this.serial, origin, previousPosition: origin, position: origin,
      actor: p.id, strike: branch ? 'choke' : p.strike };
    this.rounds.push({ shot, shooter: p, dir, remaining, branch });
  }

  fire(b: Battle, f: Fighter) {
    const p = f.pose;
    const { tick } = b.input;
    const age = tick - p.stateSince, strike = p.strike;
    const origin = muzzle(p), spec = strikes[strike];
    const repeat = strike === 'hammer' ? 40 : strike === 'lance' ? 6 : spec.active;
    if (!p.aim || age % repeat) return;
    const dir = toward(origin, p.aim);
    const sweep = strike === 'lance' ? offset(dir, (age - 18) * 1.5) : dir;
    const point = strike === 'lance' ? along(origin, sweep, Math.min(spec.range, annexDistance(origin, sweep))) : { ...p.aim };
    b.cues.push({ kind: 'attack', tick, actor: p.id, victim: p.targetId!, point,
      origin, strike, faction: p.faction, role: p.role });
    if (melee(strike)) {
      let nearest = Infinity;
      let first: ReturnType<typeof targets>[number] | undefined;
      for (const target of targets(b, p)) {
        const d = span(p.position, target.position);
        const t = bodyDistance(origin, dir, target.position, target.eye.y + 0.16, PLAYER_RADIUS + 0.1);
        if (d <= spec.range && t <= spec.range && t < nearest && t < annexDistance(origin, dir, 0.08)) {
          first = target;
          nearest = t;
        }
      }
      if (first) {
        const guard = first.fighter && guarding(first.fighter.pose, origin);
        this.impact(b, p, strike, along(origin, dir, nearest), guard ? 'guard' : 'body', first.fighter);
      }
      return;
    }
    if (strike === 'lance') {
      for (const target of targets(b, p)) {
        const point = conePoint(origin, sweep, target.position, target.eye, spec.range, 30);
        const guard = target.fighter && guarding(target.fighter.pose, origin);
        if (point) this.impact(b, p, strike, point, guard ? 'guard' : 'body', target.fighter);
      }
      return;
    }
    const angles = strike === 'fan' ? fan : strike === 'bell' ? [-9, 0, 9] : [0];
    for (const angle of angles) this.launch(p, origin, offset(dir, angle), spec.range);
  }

  private advance(b: Battle, r: Round) {
    const { shot, shooter, dir } = r;
    const { strike, position: start } = shot;
    const spec = strikes[strike];
    const trunk = strike === 'choke' && !r.branch;
    const splitAt = spec.range - 12;
    const travel = Math.min(spec.speed * FIXED_DT, r.remaining, trunk ? r.remaining - splitAt : Infinity);
    const wall = annexDistance(start, dir);
    const contacts = [];
    for (const t of targets(b, shooter)) {
      if (t.id === r.pierced) continue;
      const hit = t.fighter ? enemyContact(start, dir, t.fighter.pose)
        : { t: bodyDistance(start, dir, t.position, t.eye.y + 0.15, PLAYER_RADIUS), zone: 'body' as const };
      if (hit.t <= travel + 1e-9 && hit.t < wall) contacts.push({ ...hit, target: t });
    }
    contacts.sort((a, b) => a.t - b.t || a.target.id - b.target.id);
    for (const { t, zone, target } of contacts) {
      this.impact(b, shooter, strike, along(start, dir, t), zone, target.fighter);
      if (zone === 'guard' || r.pierced !== undefined || strike !== 'survey' && strike !== 'hammer') return;
      r.pierced = target.id;
    }
    if (wall <= travel + 1e-9) {
      b.cues.push({ kind: 'impact', tick: b.input.tick, actor: shooter.id, victim: -1, point: along(start, dir, wall), strike });
      return;
    }
    shot.previousPosition = start;
    shot.position = along(start, dir, travel);
    r.remaining -= travel;
    if (trunk && r.remaining <= splitAt + 1e-9) {
      for (const angle of fan) this.launch(shooter, shot.position, offset(dir, angle), r.remaining, true);
    } else if (r.remaining > 1e-9) this.rounds.push(r);
  }

  step(b: Battle) {
    const active = this.rounds;
    this.rounds = [];
    if (b.input.mode !== 'passive') for (const round of active) this.advance(b, round);
  }
}

// A clamped captain may keep following inside the jaw arc, but spends two
// seconds releasing if the player escapes round its side.
export function clampedAim(f: Fighter, point: Vec3) {
  const p = f.pose;
  if (f.clampYaw === undefined || !annexVisible(muzzle(p), point)) return;
  const yaw = bearing(p.position, point);
  if (Math.cos(yaw - f.clampYaw) >= Math.SQRT1_2) {
    p.yaw = yaw;
    p.aim = { ...point };
  }
}
