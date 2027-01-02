import { PLAYER_PULSE } from '../weapons/damage';
import type { Vec3 } from '../types';
import { enemyAnatomy } from './anatomy';
import { move, spawnPoint, type CoverNode } from './navigation';
import { EnemyRegistry } from './registry';
import { above, poseColliders, span } from './targeting';
import type { Behavior, CombatCue, CombatInput, EnemyPose, Role, Status } from './types';

type Impulse = { dir: Vec3; start: number; perTick: number; source?: Vec3; separation: number };
export interface Fighter {
  pose: EnemyPose;
  home: Vec3;
  squad: number;
  threats: Map<number, number>;
  cover?: CoverNode;
  goal?: Vec3;
  clampYaw?: number;
  impulse?: Impulse;
  fallSpeed: number;
  staggerUntil: number;
  patrolSide: number;
  planned: boolean;
}
export interface Battle {
  input: CombatInput;
  fighters: Fighter[];
  poses: EnemyPose[];
  cues: CombatCue[];
}

export function spawnFighter(id: number, role: Role, position: Vec3, yaw: number, squad: number, tick: number): Fighter {
  const { hp, faction, parts, rig, strike } = EnemyRegistry[role];
  const feet = spawnPoint(position);
  const pose: EnemyPose = {
    id, role, faction, parts, rig, strike, hp, maxHp: hp, yaw, position: feet, previousPosition: { ...feet },
    state: 'idle', stateSince: tick, stateUntil: tick, targetId: null, lastSeen: null, memoryUntil: 0,
    coverId: null, crouch: 0, guard: rig === 'Heavy', guardBroken: false,
    head: { ...feet }, weak: { ...feet }, weakRadius: enemyAnatomy(role).weakRadius, aim: null, cycle: 0,
    markedUntil: 0, flashUntil: 0, statuses: {},
  };
  poseColliders(pose);
  return { pose, squad, home: { ...feet }, threats: new Map(), fallSpeed: 0, staggerUntil: 0,
    patrolSide: id % 2 ? 1 : -1, planned: false };
}

export function enter(p: EnemyPose, state: Behavior, tick: number, duration = 0) {
  p.state = state;
  p.stateSince = tick;
  p.stateUntil = tick + duration;
  if (state !== 'telegraph' && state !== 'attack') p.aim = null;
}

export function releaseCover(f: Fighter) {
  f.pose.coverId = null;
  f.cover = undefined;
  f.goal = undefined;
  f.planned = false;
}

export function disengage(f: Fighter, tick: number) {
  const p = f.pose;
  releaseCover(f);
  f.threats.clear();
  f.clampYaw = undefined;
  p.lastSeen = null;
  p.memoryUntil = 0;
  p.targetId = null;
  if (p.hp && !['idle', 'pinned', 'reeled', 'shoved', 'stagger'].includes(p.state)) {
    p.crouch = 0;
    poseColliders(p);
    enter(p, 'idle', tick);
  }
}

export function provoke(b: Battle, victim: Fighter, source: number, origin: Vec3) {
  if (b.input.mode !== 'skirmish') return;
  for (const f of b.fighters) {
    const other = f.pose;
    if (other.hp && other.faction === victim.pose.faction && f.squad === victim.squad) {
      f.threats.set(source, b.input.tick + 180);
      other.memoryUntil = b.input.tick + 180;
      other.lastSeen = { ...origin };
    }
  }
}

export function damage(b: Battle, p: EnemyPose, hit: CombatCue, amount: number) {
  if (p.hp <= 0) return;
  p.hp = Math.max(0, p.hp - amount);
  p.flashUntil = hit.tick + 6;
  b.cues.push({ ...hit, amount });
  if (p.hp) return;
  enter(p, 'dead', hit.tick, 60);
  p.guard = false;
  p.markedUntil = 0;
  p.statuses = {};
  p.targetId = null;
  p.coverId = null;
  b.cues.push({ ...hit, kind: 'death', role: p.role, faction: p.faction, point: { ...p.position } });
}

export function applyStatus(b: Battle, p: EnemyPose, status: Status, partId: string, duration: number, source = 0) {
  const tick = b.input.tick;
  const next = p.statuses[status]?.next ?? tick + 30;
  p.statuses[status] = { source, partId, next: status === 'shear' ? tick + duration : next, until: tick + duration };
  if (status === 'shear') p.guard = false;
  b.cues.push({ kind: 'status', actor: source, victim: p.id, tick, status, point: { ...p.weak } });
}

export function expire(b: Battle, p: EnemyPose) {
  const tick = b.input.tick;
  if (p.markedUntil <= tick) p.markedUntil = 0;
  for (const status of ['rust', 'scorch', 'shear'] as const) {
    const effect = p.statuses[status];
    if (!effect) continue;
    while (p.hp && status !== 'shear' && effect.next <= tick && effect.next <= effect.until) {
      effect.next += 30;
      damage(b, p, { kind: 'status', tick, actor: effect.source, victim: p.id, point: above(p.position, 1), status },
        effect.source === 0 ? PLAYER_PULSE[status] : status === 'rust' ? 4 : 3);
    }
    if (tick >= effect.until) delete p.statuses[status];
  }
}

export function updateGuard(p: EnemyPose) {
  // The planted hammer shoots over the pilot. Only its recovery, the
  // clamp rip or a broken plate exposes the captain's whole front.
  p.guard = p.rig === 'Heavy' && !p.guardBroken && !p.statuses.shear && p.hp > 0
    && (p.state !== 'attack' || p.strike === 'hammer') && p.state !== 'recover' && p.state !== 'reload';
}

export function stagger(f: Fighter, tick: number, duration: number) {
  const p = f.pose;
  if (p.rig === 'Heavy' || !p.hp) return;
  f.staggerUntil = Math.max(f.staggerUntil, tick + duration);
  if (p.state === 'pinned' || p.state === 'reeled' || p.state === 'shoved') return;
  releaseCover(f);
  enter(p, 'stagger', tick, f.staggerUntil - tick);
}

export function force(f: Fighter, from: Vec3, tick: number, travel: number, separation: number,
  ticks: number, push = false, delay = 0) {
  const p = f.pose;
  if (p.rig === 'Heavy' || !p.hp || p.state === 'pinned' && tick < p.stateUntil) return;
  const d = span(from, p.position);
  const scale = (push ? -1 : 1) / (d || 1);
  const dir = { x: (from.x - p.position.x) * scale, y: 0, z: (from.z - p.position.z) * scale };
  releaseCover(f);
  enter(p, push ? 'shoved' : 'reeled', tick, ticks + delay);
  f.impulse = { dir, start: tick + delay, perTick: travel / ticks, source: push ? undefined : { ...from }, separation };
}

// Pin and stagger own independent deadlines. A second stagger can outlive a
// pin but must never move the pin's release tick.
export function controlled(f: Fighter, tick: number) {
  const p = f.pose;
  if (p.state === 'pinned' || p.state === 'reeled' || p.state === 'shoved' || p.state === 'stagger') {
    if (tick < p.stateUntil) {
      const impulse = f.impulse;
      if (impulse && tick >= impulse.start) {
        const { dir, perTick, source, separation } = impulse;
        const left = source ? span(source, p.position) - separation : Infinity;
        if (left <= 0 || !move(p.position, dir, Math.min(left, perTick))) f.impulse = undefined;
      }
      return true;
    }
    f.impulse = undefined;
    if (tick < f.staggerUntil) {
      enter(p, 'stagger', tick, f.staggerUntil - tick);
      return true;
    }
    enter(p, 'idle', tick);
  }
  return false;
}
