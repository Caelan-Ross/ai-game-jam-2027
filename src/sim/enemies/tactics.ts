import { annexVisible } from '../range/annexGeometry';
import type { Vec3 } from '../types';
import { Arsenal, clampedAim, muzzle } from './attacks';
import { controlled, enter, releaseCover, type Battle, type Fighter } from './combat';
import { pickCover, walk } from './navigation';
import { EnemyRegistry, nextStrike, strikes } from './registry';
import { above, bearing, distance, poseColliders, span } from './targeting';
import type { EnemyPose, Faction } from './types';

interface Target { id: number; position: Vec3; eye: Vec3; point: Vec3 }
const hunt: Record<Faction, Faction> = { Pipe: 'Flame', Flame: 'Pipe', Rail: 'Pipe' };

function see(b: Battle, f: Fighter) {
  const { tick, mode, position, eye } = b.input;
  const p = f.pose;
  let best: Target | undefined;
  let score = Infinity;
  for (const [id, until] of f.threats) if (tick >= until) f.threats.delete(id);
  const consider = (id: number, base: Vec3, head: Vec3) => {
    const direct = f.threats.has(id);
    const d = distance(p.position, base) - (direct ? 100 : 0);
    if (d > score || d === score && best && best.id < id) return;
    const chest = above(base, (head.y - base.y) * 0.8);
    const point = annexVisible(muzzle(p), chest) ? chest : head;
    if (!annexVisible(muzzle(p), point)) return;
    score = d;
    best = { id, position: base, eye: head, point };
  };
  if (!b.input.playerOutside && (mode === 'hostile' || f.threats.has(0))) consider(0, position, eye);
  if (mode === 'skirmish') {
    for (const t of b.poses) {
      if (t.hp && (t.faction === hunt[p.faction] || f.threats.has(t.id))) consider(t.id, t.position, t.head);
    }
  }
  if (best) {
    p.lastSeen = { ...best.position };
    p.memoryUntil = tick + 180;
    if (f.threats.has(best.id)) f.threats.set(best.id, p.memoryUntil);
  }
  return best;
}

export function report(b: Battle, origin: Vec3, range: number, actor = 0) {
  if (b.input.mode === 'passive') return;
  for (const p of b.poses) {
    if (!p.hp || p.id === actor || p.targetId !== null || distance(p.position, origin) > range) continue;
    p.lastSeen = { ...origin };
    p.memoryUntil = b.input.tick + 180;
  }
}

function search(f: Fighter, tick: number) {
  const p = f.pose;
  releaseCover(f);
  p.targetId = null;
  if (p.lastSeen && tick < p.memoryUntil) {
    if (p.state !== 'investigate') enter(p, 'investigate', tick, p.memoryUntil - tick);
    p.stateUntil = p.memoryUntil;
    if (span(p.position, p.lastSeen) > 0.8) {
      p.yaw = bearing(p.position, p.lastSeen);
      walk(p.position, p.lastSeen, EnemyRegistry[p.role].speed);
    }
    return;
  }
  p.lastSeen = null;
  p.memoryUntil = 0;
  if (p.state !== 'patrol' || tick >= p.stateUntil) {
    enter(p, 'patrol', tick, 120);
    f.patrolSide *= -1;
  }
  const dest = { ...f.home, x: f.home.x + f.patrolSide * 1.65 };
  if (span(p.position, dest) > 0.05) {
    p.yaw = bearing(p.position, dest);
    walk(p.position, dest, 1.4);
  }
}

// Move the colliders with the pose. Enter the crouch during the last stride
// or recoil, then rise over seven ticks before acquiring a firing lane.
function duck(p: EnemyPose, fraction = 1) {
  const t = Math.max(0,Math.min(1,fraction));
  p.crouch = (p.rig === 'Heavy' ? 1.1 : 0.86)*t*t*(3-2*t);
}

function ready(f: Fighter, tick: number) {
  const p = f.pose;
  p.strike = nextStrike(p.role, p.cycle);
  // The short grip advances immediately and the bell rises after the sweep.
  const follow = p.strike === 'choke' || p.strike === 'pole' && p.cycle > 2;
  if (!follow) releaseCover(f);
  enter(p, 'advance', tick);
}

function committed(b: Battle, f: Fighter, target: Target | undefined, weapons: Arsenal) {
  const { tick } = b.input;
  const p = f.pose, spec = strikes[p.strike];
  if (p.state === 'telegraph') {
    if (tick < p.stateUntil) {
      if (target?.id === p.targetId && tick - p.stateSince < (p.stateUntil - p.stateSince) / 2) {
        if (f.clampYaw !== undefined) clampedAim(f, target.point);
        else {
          p.aim = { ...target.point };
          p.yaw = bearing(p.position, p.aim);
        }
      }
      return true;
    }
    enter(p, 'attack', tick, spec.active);
  }
  if (p.state === 'attack') {
    if (tick < p.stateUntil) {
      if (target?.id === p.targetId && tick > p.stateSince && p.strike === 'hammer') {
        if (f.clampYaw !== undefined) clampedAim(f, target.point);
        else if ((tick - p.stateSince) % 40 < 20) {
          p.aim = { ...target.point };
          p.yaw = bearing(p.position, p.aim);
        }
      }
      weapons.fire(b, f);
      return true;
    }
    p.cycle++;
    const rip = f.clampYaw !== undefined;
    f.clampYaw = undefined;
    enter(p, 'recover', tick, rip ? 120 : spec.recover);
  }
  if (p.state === 'recover') {
    if (tick < p.stateUntil) {
      if (p.rig === 'Light' && spec.reload) duck(p,1-(p.stateUntil-tick)/7);
      return true;
    }
    if (spec.reload && nextStrike(p.role, p.cycle) !== 'choke') enter(p, 'reload', tick, spec.reload);
    else ready(f, tick);
  }
  if (p.state === 'reload') {
    if (tick < p.stateUntil) {
      if (p.rig === 'Light') {
        if (f.cover && span(p.position, f.cover.hide) > 0.06) walk(p.position, f.cover.hide, 3.6);
        duck(p,(p.stateUntil-tick)/7);
      }
      return true;
    }
    ready(f, tick);
  }
  return false;
}

function plan(b: Battle, f: Fighter, target: Target) {
  const p = f.pose, spec = strikes[p.strike];
  f.planned = true;
  const range = span(p.position, target.position);
  const clamp = p.role === 'rail_captain' && p.cycle >= 2;
  if (clamp || p.rig === 'Light' && spec.speed && p.position.y < 0.1 && range > 4) {
    f.cover = pickCover(p, target.eye, b.poses, spec.range);
    if (f.cover) {
      p.coverId = f.cover.id;
      f.goal = f.cover.hide;
      enter(p, 'advance', b.input.tick, 210);
      return;
    }
  }
  if (p.rig === 'Light' && range > 2.5 && p.position.y > 2.3) {
    f.goal = { ...p.position, x: p.position.x + (p.position.x < 42 ? 0.9 : -0.9) };
    enter(p, 'flank', b.input.tick, 35);
  } else if (p.rig === 'Light' && range > 2.5 && p.position.y < 0.1) {
    const lateral = (p.id + p.cycle) % 2 ? 1 : -1;
    const yaw = bearing(p.position, target.position);
    const across = p.role === 'bell_runner' || p.role === 'sweeper' ? 2.1 : 0.95;
    const close = Math.min(2, Math.max(0, range - spec.range * 0.75));
    f.goal = {
      x: p.position.x + Math.cos(yaw) * lateral * across + Math.sin(yaw) * close, y: p.position.y,
      z: p.position.z - Math.sin(yaw) * lateral * across + Math.cos(yaw) * close,
    };
    enter(p, 'flank', b.input.tick, 45);
  }
}

// A committed cover move survives loss of sight. Only a new, unobstructed
// firing solution from the actual peek can authorize the next wind-up.
function maneuver(f: Fighter, tick: number) {
  const p = f.pose, node = f.cover;
  if (p.state === 'take_cover') {
    if (tick < p.stateUntil) { duck(p,(p.stateUntil-tick)/7); return true; }
    f.goal = node!.peek;
    enter(p, 'flank', tick, 45);
  }
  if (!f.goal) return false;
  if (tick < p.stateUntil && span(p.position, f.goal) > 0.055) {
    walk(p.position, f.goal, EnemyRegistry[p.role].speed);
    if (node && p.state === 'advance') duck(p,1-(span(p.position,f.goal)-0.055)/0.39);
    return true;
  }
  if (node && p.state === 'advance' && span(p.position, node.hide) < 0.1) {
    enter(p, 'take_cover', tick, 18);
    duck(p);
    return true;
  }
  f.goal = undefined;
  if (node && span(p.position, node.peek) > 0.1) {
    f.cover = undefined;
    p.coverId = null;
  }
  enter(p, 'advance', tick);
  return false;
}

function mayStart(b: Battle, p: EnemyPose) {
  let active = 0;
  for (const other of b.poses) {
    if (p === other || other.targetId !== p.targetId) continue;
    if (other.state === 'telegraph' || other.state === 'attack') {
      if (other.state === 'telegraph' && b.input.tick - other.stateSince < 12) return false;
      active++;
    }
  }
  return active < 2;
}

export function think(b: Battle, f: Fighter, weapons: Arsenal) {
  const { mode, tick } = b.input;
  const p = f.pose;
  if (!p.hp || controlled(f, tick)) return;
  if (p.crouch && (tick >= p.stateUntil || mode === 'passive' || p.state !== 'reload' && p.state !== 'take_cover')) {
    p.crouch = 0;
    poseColliders(p);
  }
  if (mode === 'passive') return;
  const target = see(b, f);
  if (committed(b, f, target, weapons)) return;
  if (target) {
    p.yaw = bearing(p.position, target.point);
    if (target.id !== p.targetId) {
      // A short reacquisition is an opportunity to fire. Running back to
      // the same blocked corner can otherwise trap two patrols in a loop.
      const reacquired = p.state === 'investigate';
      releaseCover(f);
      f.planned = reacquired;
      p.targetId = target.id;
      enter(p, 'alert', tick, 12);
    }
  }
  if (p.state === 'alert' && tick < p.stateUntil && target) return;
  if (target && !f.planned) {
    enter(p, 'advance', tick);
    plan(b, f, target);
  }
  if (maneuver(f, tick)) return;
  if (!target) { search(f, tick); return; }
  const spec = strikes[p.strike];
  const d = distance(muzzle(p), target.point);
  if (d > spec.range - 0.1) {
    if (p.state !== 'advance') enter(p, 'advance', tick);
    walk(p.position, target.position, EnemyRegistry[p.role].speed);
    return;
  }
  if (!mayStart(b, p)) return;
  if (p.strike === 'hammer' && p.cycle >= 2 && f.cover) f.clampYaw = p.yaw;
  enter(p, 'telegraph', tick, p.rig === 'Heavy' && p.strike === 'lance' ? 54 : spec.tell);
  p.aim = { ...target.point };
  b.cues.push({ kind: 'telegraph', tick, actor: p.id, victim: target.id, point: p.aim,
    origin: muzzle(p), faction: p.faction, role: p.role, strike: p.strike });
}
