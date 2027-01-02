import { WEAK_MULTIPLIER } from '../weapons/damage';
import { annexVisible } from '../range/annexGeometry';
import { launcherFlightTicks } from '../range/canSim';
import { direction, type Attack, type Trace, type Vec3 } from '../types';
import { applyStatus, damage, enter, force, provoke, releaseCover, stagger, type Battle, type Fighter } from './combat';
import { along, conePoint, guarding, lane, span, trace, type Contact } from './targeting';
import type { CombatCue, EnemyFrame, EnemyPose } from './types';

type Shot = Extract<Attack, { type: 'shot' }>;
type Thrust = Extract<Attack, { type: 'spearThrust' }>;

function thrustContacts(poses: EnemyPose[], eye: Vec3, attack: Thrust) {
  const { yaw, pitch, range, width, partIds } = attack;
  const forward = direction(yaw, pitch), right = direction(yaw - Math.PI / 2, 0);
  const fork = partIds[1] === 'stove_fork';
  const hits = new Map<EnemyPose, Contact>();
  for (const offset of fork ? [-width / 2, width / 2] : [0]) {
    const start = along(eye, right, offset);
    if (!annexVisible(eye, start)) continue;
    const hit = lane(poses, start, forward, range, 1, 0.08 + (fork ? 0 : width / 2)).hits[0];
    if (hit && !hits.has(hit.p)) hits.set(hit.p, hit);
  }
  return [...hits.values()];
}

function contacts(b: Battle, attack: Attack): Contact[][] {
  const { eye, mode } = b.input;
  if (attack.type === 'shot') return trace(b.poses, eye, attack, attack.traces ??= []);
  if (attack.type === 'spearThrust') return [thrustContacts(b.poses, eye, attack)];
  const d = direction(attack.yaw, attack.pitch);
  if (attack.action !== 'flameCone') return [lane(b.poses, eye, d, attack.range).hits];
  const hits: Contact[] = [];
  for (const { pose: p, threats } of b.fighters) {
    if (!p.hp || mode === 'skirmish' && !threats.has(0)) continue;
    const point = conePoint(eye, d, p.position, p.head, attack.range, attack.coneDeg);
    if (point) hits.push({ p, point, t: 0, zone: guarding(p, eye) ? 'guard' : 'body', flightTicks: 0 });
  }
  return [hits];
}

function affect(b: Battle, f: Fighter, a: Attack, hit: CombatCue) {
  const { tick, position } = b.input;
  const p = f.pose;
  if (a.type === 'spearThrust') {
    if (a.rust) applyStatus(b, p, 'rust', a.partIds[1], 180);
    if (a.heavy && p.rig === 'Light') {
      releaseCover(f);
      f.impulse = undefined;
      enter(p, 'pinned', tick, 36);
    } else if (a.pull) force(f, position, tick, a.pull.distance, a.pull.separation, a.pull.ticks);
    else stagger(f, tick, 12);
  } else if (a.type === 'altFire') {
    const part = a.partIds.at(-1)!;
    if (a.action === 'impale') applyStatus(b, p, 'rust', part, 180);
    if (a.action === 'flameCone') applyStatus(b, p, 'scorch', part, 120);
    if (a.action === 'pull') force(f, position, tick, a.travel, a.separation, 24, false, hit.flightTicks);
    if (a.action === 'shove') force(f, position, tick, a.travel, 0, 12, true);
  } else {
    if (a.scorch) applyStatus(b, p, 'scorch', a.partIds[0], 120);
    if (a.interrupt && p.rig === 'Light' && p.state === 'telegraph') {
      b.cues.push({ ...hit, kind: 'interrupt' });
      stagger(f, tick, 24);
    } else if (a.damage >= 27 && p.state !== 'telegraph') stagger(f, tick, 12);
  }
}

export class PlayerCombat {
  private centered = -1;
  private hold = 0;
  private pair?: { id: number; tick: number; shotId: number; until: number };

  private shear(b: Battle, shot: Shot, weak?: Fighter) {
    const { tick, settledTicks } = b.input;
    const prior = this.pair;
    this.pair = undefined;
    if (!weak || !weak.pose.hp || weak.pose.statuses.shear) return;
    const settled = shot.weapon === 'rifle' && settledTicks >= 24;
    if (prior?.id === weak.pose.id && prior.shotId !== shot.shotId && tick > prior.tick && tick <= prior.until) {
      const duration = settled && shot.partIds[0] === 'bolt' ? 96 : 60;
      applyStatus(b, weak.pose, 'shear', shot.partIds[0], duration);
      stagger(weak, tick, 24);
    } else {
      const until = tick + (settled && shot.partIds[1] === 'survey_barrel' ? 120 : 90);
      this.pair = { id: weak.pose.id, tick, shotId: shot.shotId, until };
    }
  }

  attack(b: Battle, a: Attack) {
    const { tick, eye, mode, position } = b.input;
    const lanes = contacts(b, a);
    const wedge = a.type === 'spearThrust' && a.heavy && a.partIds[1] === 'breaker_wedge';
    const split = a.type === 'spearThrust' ? lanes[0].filter(h => h.zone !== 'guard' || wedge).length : lanes.length;
    const hits = new Map<EnemyPose, { contact: Contact; damage: number }>();
    let weak: Fighter | undefined;
    for (const [i, line] of lanes.entries()) for (const contact of line) {
      const { p, zone } = contact;
      const f = b.fighters.find(v => v.pose === p)!;
      // In a skirmish an aimed lane is deliberate. Splash, side pellets and
      // penetration cannot enlist an otherwise uninvolved patrol.
      if (mode === 'skirmish' && a.type === 'shot' && !f.threats.has(0)
          && (i !== Math.floor(lanes.length / 2) || line[0] !== contact)) continue;
      const prior = hits.get(p);
      if (zone === 'guard' && !wedge) {
        if (!prior) hits.set(p, { contact, damage: 0 });
        continue;
      }
      const exposed = a.type === 'shot' && zone === 'weak';
      if (exposed && !p.statuses.shear) weak ??= f;
      const amount = a.damage * (exposed ? WEAK_MULTIPLIER : 1) / Math.max(1, split);
      const chosen = !prior || exposed || prior.contact.zone === 'guard' ? contact : prior.contact;
      hits.set(p, { contact: chosen, damage: (prior?.damage ?? 0) + amount });
    }
    for (const [p, { contact, damage: amount }] of hits) {
      const f = b.fighters.find(v => v.pose === p)!;
      const hit: CombatCue = { kind: 'impact', tick, actor: 0, victim: p.id, shotId: a.shotId,
        point: contact.point, origin: { ...eye }, zone: contact.zone, flightTicks: contact.flightTicks };
      if (a.type === 'shot' && contact.zone === 'weak') hit.critMultiplier = WEAK_MULTIPLIER;
      if (a.type === 'altFire' && (a.action === 'impale' || a.action === 'pull')) {
        hit.flightTicks = launcherFlightTicks(a.action, contact.t);
        b.cues.push({ ...hit, kind: a.action });
      }
      const deliberate = a.type === 'altFire' && (a.action === 'pull' || a.action === 'shove');
      if (amount > 0 || deliberate) provoke(b, f, 0, position);
      if (contact.zone === 'guard') {
        if (!wedge) {
          b.cues.push({ ...hit, kind: 'block' });
          continue;
        }
        p.guard = false;
        p.guardBroken = true;
        b.cues.push({ ...hit, kind: 'break' });
        hit.zone = 'body';
      }
      damage(b, p, hit, amount);
      if (p.hp) affect(b, f, a, hit);
    }
    if (a.type === 'shot') this.shear(b, a, weak);
  }

  sight(b: Battle): Pick<EnemyFrame, 'mirror' | 'rearTarget' | 'guides'> {
    const { ads, tick, eye, yaw, pitch, mode } = b.input;
    const forward = direction(yaw, pitch);
    const mark = ads?.markTargetTicks;
    const target = mark && lane(b.poses, eye, forward, Infinity).hits[0]?.p;
    if (mark && target) {
      this.hold = target.id === this.centered ? this.hold + 1 : 1;
      this.centered = target.id;
      if (this.hold >= mark.holdTicks) {
        for (const p of b.poses) p.markedUntil = p === target ? tick + mark.durationTicks : 0;
      }
    } else this.centered = -1;
    let mirror: EnemyFrame['mirror'] = null;
    let rearTarget: number | undefined;
    if (ads?.rearMirrorRange && mode !== 'passive') {
      let best = Infinity;
      for (const { pose: p, threats } of b.fighters) {
        if (!p.hp || mode === 'skirmish' && !threats.has(0)) continue;
        const x = p.position.x - eye.x, z = p.position.z - eye.z;
        const dist = span(p.position, eye);
        if (x * forward.x + z * forward.z >= 0 || dist > ads.rearMirrorRange || dist >= best) continue;
        best = dist;
        rearTarget = p.id;
        mirror = x * Math.cos(yaw) - z * Math.sin(yaw) < 0 ? 'left' : 'right';
      }
    }
    const traces: Trace[] = [];
    if (ads?.guideDeg) trace(b.poses, eye, { ...ads, yaw, pitch }, traces);
    return { mirror, rearTarget, guides: traces.slice(traces[1]?.start ? 1 : 0).map(t => t.end) };
  }
}
