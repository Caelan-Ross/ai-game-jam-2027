import { describe, expect, it } from 'vitest';
import {
  EnemyRegistry, EnemySim, ROLES, type CombatInput, type EnemyFrame, type Role,
} from '../../src/sim/enemies';
import { enemyAnatomy } from '../../src/sim/enemies/anatomy';
import { ANNEX_SPAWN, CATWALK_RAMP, COVER, annexVisible } from '../../src/sim/range/annexGeometry';
import { rampHeight } from '../../src/sim/movement/movementSim';
import { getPart } from '../../src/sim/weapons/catalog';
import { WeaponSim } from '../../src/sim/weapons/weaponSim';
import type { Attack, SimEvent, Vec3 } from '../../src/sim/types';

const at = (x: number, z: number, y = 0) => ({ x, y, z });
const eyeAt = (pos: Vec3) => ({ ...pos, y: pos.y + 1.65 });
function input(tick: number, options: Partial<CombatInput> = {}): CombatInput {
  const position = options.position ?? ANNEX_SPAWN;
  return { tick, mode: 'passive', position, eye: eyeAt(position), yaw: 0, pitch: 0,
    guarding: false, ads: null, settledTicks: 0, ...options };
}

function aimed<T extends Attack>(shot: T, point: Vec3, position = ANNEX_SPAWN): T {
  const eye = eyeAt(position);
  const x = eye.x - point.x, z = eye.z - point.z;
  return { ...shot, yaw: Math.atan2(x, z), pitch: Math.atan2(point.y - eye.y, Math.hypot(x, z)) };
}

// Obtain real attacks (including the shared event trace array) from WeaponSim.
function rifle(...parts: string[]) {
  const w = new WeaponSim();
  for (const [i, id] of parts.entries()) {
    const part = getPart(id)!;
    if (w.rifle.partIds.includes(id)) continue;
    expect(w.equip('rifle', part.socket, id, part.mode, []).ok).toBe(true);
    w.step({}, (i + 1) * 18, 0, 0, []);
  }
  return w;
}
function shot(...parts: string[]) {
  return rifle(...parts).step({ primaryPressed: true, ads: true }, 150, 0, 0, []) as Extract<Attack, { type: 'shot' }>;
}
function alt(part: string) {
  return rifle(part).step({ altPressed: true }, 150, 0, 0, [])!;
}
function thrust(tip: string, heavy = true) {
  const w = new WeaponSim();
  w.equip('spear', 2, tip, 'field', []);
  w.step({ switchTo: 'spear' }, 20, 0, 0, []);
  w.step({ primaryPressed: true, primaryHeld: heavy }, 32, 0, 0, []);
  const release = heavy ? 56 : 32;
  if (heavy) w.step({ primaryReleased: true }, release, 0, 0, []);
  return w.step({}, release + 8, 0, 0, []) as Extract<Attack, { type: 'spearThrust' }>;
}
function pistol(part: 'knuckle_bow' | 'ticket_punch') {
  const w = new WeaponSim();
  w.equip('revolver', getPart(part)!.socket, part, getPart(part)!.mode, []);
  w.step({ switchTo: 'revolver' }, 20, 0, 0, []);
  return w.step(part === 'knuckle_bow' ? { altPressed: true } : { primaryPressed: true, ads: true }, 38, 0, 0, [])!;
}
function run(sim: EnemySim, ticks: number, opts: Partial<CombatInput> = {}) {
  let frame = sim.getSnapshot();
  for (let i = 0; i < ticks; i++) frame = sim.step(input(frame.tick + 1, opts));
  return frame;
}
function until(sim: EnemySim, check: (frame: EnemyFrame) => boolean, opts: Partial<CombatInput> = {}, limit = 600) {
  const start = sim.getSnapshot().tick;
  for (let t = 1; t <= limit; t++) {
    const frame = sim.step(input(start + t, { mode: 'hostile', ...opts }));
    if (check(frame)) return frame;
  }
  throw new Error('Expected combat beat did not occur in ' + limit + ' ticks');
}

describe('annex rigs and tactical behavior', () => {
  it('exposes canonical salvage and rotates the head and fastener with the mask', () => {
    const s = new EnemySim();
    expect(Object.keys(EnemyRegistry)).toEqual(ROLES);
    for (const role of ROLES) {
      const id = s.spawn(role, at(32, 0), Math.PI / 2);
      const p = s.getSnapshot().enemies[id - 1];
      const a = enemyAnatomy(role);
      expect(p.rig).toBe(a.rig);
      expect(p.weak.x).toBeCloseTo(32 + a.weak.z);
      expect(p.weak.z).toBeCloseTo(-a.weak.x);
      expect(p.head.y).toBe(p.rig === 'Light' ? 1.67 : 1.96);
      for (const part of p.parts) expect(getPart(part)?.origin).toBe(p.faction);
    }
    const frame = run(s, 220);
    expect(frame.enemies.every(p => p.state === 'idle' && !p.targetId)).toBe(true);
    frame.enemies[0].head.x = 200;
    expect(s.getSnapshot().enemies[0].head.x).toBeCloseTo(32.04);
    s.clear();
    expect(s.getSnapshot()).toEqual(new EnemySim().getSnapshot());
  });

  it('investigates a loud report for 180 ticks, never acquires through a wall and ignores a quiet report beyond 12 m', () => {
    const s = new EnemySim();
    s.spawn('brakeman', at(23.5, -14));
    const position = at(23.5, 3.6);
    const quiet = s.step(input(1, { mode: 'hostile', position, attack: shot('scrap_brake') })).enemies[0];
    expect(quiet.state).toBe('patrol');
    const loud = s.step(input(2, { mode: 'hostile', position, attack: shot() })).enemies[0];
    expect(loud).toMatchObject({ state: 'investigate', targetId: null, memoryUntil: 182, lastSeen: position });
    const moved = run(s, 24, { mode: 'hostile', position }).enemies[0];
    expect(moved.position).not.toEqual(loud.position);
    const end = s.step(input(182, { mode: 'hostile', position })).enemies[0];
    expect(end).toMatchObject({ state: 'patrol', lastSeen: null });
  });

  it('uses a covered hide, an exposed firing angle and a ducked reload', () => {
    const s = new EnemySim();
    s.spawn('reel_hand', at(27, -6.6));
    const hide = until(s, b => b.enemies[0].state === 'take_cover').enemies[0];
    expect(COVER.some(c => c.id === hide.coverId)).toBe(true);
    expect(annexVisible(eyeAt(ANNEX_SPAWN), hide.head)).toBe(false);
    const peek = until(s, b => b.enemies[0].state === 'telegraph').enemies[0];
    expect(annexVisible(eyeAt(ANNEX_SPAWN), peek.head)).toBe(true);
    expect(peek.crouch).toBe(0);
    const fire = until(s, b => b.projectiles.length > 0);
    expect(fire.tick).toBe(peek.stateUntil);
    const contact = until(s, b => b.cues.some(c => c.kind === 'pull'));
    expect(contact.tick).toBeGreaterThan(fire.tick);
    expect(contact.cues).toContainEqual(expect.objectContaining({ actor: 1, victim: 0, kind: 'hurt', origin: peek.position }));
    const reload = until(s, b => b.enemies[0].state === 'reload').enemies[0];
    expect(reload.crouch).toBeGreaterThan(0.5);
    expect(annexVisible(eyeAt(ANNEX_SPAWN), reload.head)).toBe(false);
  });

  it('freezes a survey shot halfway through the tell, allowing a late sidestep', () => {
    const s = new EnemySim();
    s.spawn('surveyor', at(32, -3.4));
    const tell = until(s, b => b.enemies[0].state === 'telegraph').enemies[0];
    expect(tell.stateUntil - tell.stateSince).toBe(54);
    const locked = run(s, 28, { mode: 'hostile' }).enemies[0].aim;
    for (let i = 0; i < 64; i++) {
      const position = at(32 - Math.min(i * 0.065, 1.6), 3.6);
      const b = s.step(input(tell.stateSince + 29 + i, { mode: 'hostile', position }));
      if (b.tick <= tell.stateUntil) expect(b.enemies[0].aim).toEqual(locked);
      expect(b.cues.some(c => c.kind === 'hurt')).toBe(false);
    }
  });

  it('honors directional hostility, squad-local provocation and neutral bystanders', () => {
    const s = new EnemySim();
    s.spawn('reel_hand', at(32, -2), 0, 1);
    s.spawn('bell_runner', at(31, -3), 0, 1);
    s.spawn('reel_hand', at(29, -2), 0, 2);
    s.spawn('brakeman', at(34, -2), 0, 3);
    const mode = 'skirmish';
    const passive = s.step(input(1, { mode }));
    expect(passive.enemies.map(p => p.targetId)).toEqual([null, null, null, 1]);
    const hit = s.step(input(2, { mode, attack: shot('ratchet') }));
    expect(hit.enemies.map(p => p.targetId)).toEqual([0, 0, null, 1]);
    s.clear();
    s.spawn('fan_gunner', at(32, 0));
    const cone = s.step(input(1, { mode, attack: alt('flame_lance') }));
    expect(cone.enemies[0].hp).toBe(cone.enemies[0].maxHp);
    expect(cone.enemies[0].targetId).toBeNull();
  });

  it('makes Rail fire first and the struck Pipe return fire, without charging the player', () => {
    const s = new EnemySim();
    s.spawn('reel_hand', at(30, -1));
    s.spawn('brakeman', at(34, -1));
    const mode = 'skirmish';
    const hit = until(s, b => b.cues.some(c => c.kind === 'impact' && c.victim === 1), { mode });
    expect(hit.enemies[0].hp).toBeLessThan(hit.enemies[0].maxHp);
    expect(hit.cues.some(c => c.kind === 'hurt')).toBe(false);
    const response = until(s, b => b.cues.some(c => c.kind === 'impact' && c.victim === 2), { mode });
    expect(response.enemies[1].hp).toBeLessThan(response.enemies[1].maxHp);
  });

  it('replays the mixed squad deterministically and every shooter moves, acquires and lands damage', () => {
    function replay() {
      const s = new EnemySim();
      const actors: [Role, number, number][] = [
        ['reel_hand', 27.2, -7.7], ['bell_runner', 25, -9], ['sweeper', 36, -8.3],
        ['fan_gunner', 38.7, -7.1], ['brakeman', 26, -15.5], ['surveyor', 41.2, -14.7],
      ];
      for (const [role, x, z] of actors) s.spawn(role, at(x, z));
      const moved = new Set<number>(), acquired = new Set<number>(), hits = new Set<number>();
      const log = [];
      for (let tick = 1; tick <= 1200; tick++) {
        const b = s.step(input(tick, { mode: 'hostile' }));
        for (const p of b.enemies) {
          if (Math.hypot(p.position.x - actors[p.id - 1][1], p.position.z - actors[p.id - 1][2]) > 0.25) moved.add(p.id);
          if (p.targetId === 0) acquired.add(p.id);
          for (const c of COVER) {
            if (p.position.x > c.min.x && p.position.x < c.max.x && p.position.z > c.min.z && p.position.z < c.max.z) {
              throw new Error(p.role + ' entered ' + c.id);
            }
          }
        }
        for (const c of b.cues) if (c.kind === 'hurt' && c.victim === 0 && c.amount! > 0) {
          hits.add(c.actor);
          log.push(c);
        }
      }
      for (const set of [moved, acquired, hits]) expect(set.size).toBe(actors.length);
      return log;
    }
    expect(replay()).toEqual(replay());
  });

  it.each([
    ['pipe_captain', ['pole', 'pole', 'barb', 'pole']],
    ['flame_captain', ['lance', 'lance', 'lance', 'choke']],
    ['rail_captain', ['hammer', 'hammer', 'hammer', 'hammer']],
  ] as const)('%s teaches twice, then changes hardware with no invulnerability', (role, strikes) => {
    const s = new EnemySim();
    s.spawn(role, at(32, -2.4));
    const tells = [], shots = [];
    let rip = false;
    for (let t = 1; t <= 1400 && tells.length < 4; t++) {
      const b = s.step(input(t, { mode: 'hostile' }));
      const p = b.enemies[0];
      for (const c of b.cues) {
        if (c.kind === 'telegraph') tells.push(c.strike);
        if (c.kind === 'attack') shots.push(t);
      }
      if (p.state === 'recover' && p.cycle === 3 && p.stateUntil - p.stateSince === 120 && p.coverId) rip = true;
    }
    expect(tells).toEqual(strikes);
    if (role === 'rail_captain') {
      expect(shots.slice(0, 3)).toEqual([shots[0], shots[0] + 40, shots[0] + 80]);
      expect(rip).toBe(true);
    }
  });

  it('guards a frontal pole, permits a rear thrust and emits a barb pull', () => {
    const s = new EnemySim();
    s.spawn('pipe_captain', at(32, 0.6));
    const guard = until(s, b => b.cues.some(c => c.kind === 'block'), { guarding: true });
    expect(guard.cues.some(c => c.kind === 'hurt')).toBe(false);
    const back = until(s, b => b.cues.some(c => c.kind === 'hurt'), { guarding: true, yaw: Math.PI });
    expect(back.cues.find(c => c.kind === 'hurt')?.strike).toBe('pole');
    const barb = until(s, b => b.cues.some(c => c.kind === 'pull'));
    expect(barb.cues.find(c => c.kind === 'pull')).toMatchObject({ actor: 1, victim: 0, strike: 'barb' });
  });
});

describe('player weapons against posed enemies', () => {
  it('shares event traces, stops at solids, pierces only two bodies and keeps a touched choke trunk whole', () => {
    const s = new EnemySim();
    for (const z of [-2, -6, -10]) s.spawn('reel_hand', at(32, z));
    const events: SimEvent[] = [];
    const gun = rifle('choke_cone', 'spade_stock', 'split_chute');
    const attack = gun.step({ primaryPressed: true, ads: true }, 100, 0, 0, events)!;
    const b = s.step(input(1, { attack }));
    expect(b.enemies.map(p => p.maxHp - p.hp)).toEqual([36, 36, 0]);
    const event = events.find(e => e.type === 'shot')!;
    expect(event.traces).toHaveLength(1);
    expect(event.traces![0].flightTicks).toBeGreaterThan(0);
    expect(b.cues.filter(c => c.kind === 'impact').map(c => c.zone)).toEqual(['head', 'head']);
    s.clear();
    s.spawn('reel_hand', at(23, -14));
    const blocked = shot('choke_cone', 'spade_stock');
    const wall = s.step(input(1, { position: at(23, 3), attack: blocked }));
    expect(blocked.traces).toHaveLength(1);
    expect(blocked.traces![0].wall).toBe(true);
    expect(wall.cues).toHaveLength(0);
  });

  it('branches at 12 m, conserves lane fractions and previews real endpoints on the wide sight', () => {
    const s = new EnemySim();
    s.spawn('reel_hand', at(32, -12.5));
    const parts = ['choke_cone', 'sawblade_sight', 'split_chute'];
    const ads = rifle(...parts).rifle;
    const preview = s.step(input(1, { ads }));
    const attack = shot(...parts);
    const fired = s.step(input(2, { ads, attack }));
    expect(attack.traces).toHaveLength(6);
    expect(attack.traces![0].end.z).toBeCloseTo(ANNEX_SPAWN.z - 12);
    expect(preview.guides).toEqual(attack.traces!.slice(1).map(t => t.end));
    expect(fired.enemies[0].maxHp - fired.enemies[0].hp).toBeCloseTo(36 / 5);
    expect(fired.cues.filter(c => c.kind === 'impact')).toHaveLength(1);
  });

  it('blocks frontal damage and status until an actual heavy wedge breaks the plate', () => {
    const s = new EnemySim();
    s.spawn('rail_captain', at(32, 0.5));
    const attacks = [shot(), alt('rusted_harpoon'), alt('flame_lance'), thrust('rusted_spike'), thrust('breaker_wedge', false)];
    expect(thrust('rusted_spike').guardBreak).toBe(true);
    for (const [i, attack] of attacks.entries()) {
      const b = s.step(input(i + 1, { attack }));
      const p = b.enemies[0];
      expect(p.hp).toBe(p.maxHp);
      expect(p.statuses).toEqual({});
      expect(b.cues.some(c => c.kind === 'block')).toBe(true);
    }
    const broken = s.step(input(6, { attack: thrust('breaker_wedge') }));
    expect(broken.cues.map(c => c.kind)).toEqual(['break', 'impact']);
    const p = broken.enemies[0];
    expect(p.maxHp - p.hp).toBe(34);
    expect(p).toMatchObject({ guard: false, guardBroken: true, state: 'idle' });
    expect(s.step(input(7, { attack: alt('tow_hook') })).enemies[0].position).toEqual(p.position);
  });

  it('allows rear attacks but a Heavy cannot be pinned, dragged, staggered or shoved', () => {
    const s = new EnemySim();
    s.spawn('pipe_captain', at(32, 2.4), Math.PI);
    const attacks = [thrust('rusted_spike'), thrust('crook_barb', false), alt('tow_hook'), pistol('knuckle_bow'), shot()];
    for (const [i, attack] of attacks.entries()) {
      const p = s.step(input(i + 1, { attack })).enemies[0];
      expect(p.state).toBe('idle');
      expect(p.position).toEqual(at(32, 2.4));
      expect(p.hp).toBeLessThan(p.maxHp);
    }
  });

  it.each([[90, 0, 60], [91, 0, 0], [120, 24, 96], [121, 24, 0]])(
    'pairs only consecutive exposed volleys at gap %i, settle %i and suppresses guard for %i ticks', (gap, settledTicks, duration) => {
      const s = new EnemySim();
      s.spawn('rail_captain', at(32, -3.4));
      const weak = s.getSnapshot().enemies[0].weak;
      const attack = aimed(shot('survey_barrel'), weak);
      const open = s.step(input(1, { attack, settledTicks })).enemies[0];
      expect(open.maxHp - open.hp).toBe(54);
      const finish = { ...aimed(shot(), weak), shotId: 2 };
      const p = s.step(input(1 + gap, { attack: finish, settledTicks })).enemies[0];
      expect(p.maxHp - p.hp).toBe(108);
      expect(p.guard).toBe(!duration);
      expect(p.state).toBe('idle');
      if (duration) {
        expect(p.statuses.shear?.until).toBe(1 + gap + duration);
        expect(run(s, duration - 1).enemies[0].guard).toBe(false);
        expect(run(s, 1).enemies[0].guard).toBe(true);
      }
    },
  );

  it('clears the weak pair after a miss or a blocked body shot and never multiplies head hits', () => {
    const s = new EnemySim();
    s.spawn('rail_captain', at(32, -3.4));
    const weak = s.getSnapshot().enemies[0].weak;
    const first = aimed(shot('ratchet'), weak);
    for (const [i, attack] of [first, shot(), first, { ...first, yaw: 1.5 }, first].entries()) {
      const p = s.step(input(i * 6 + 1, { attack: { ...attack, shotId: i + 1 } })).enemies[0];
      expect(p.statuses.shear).toBeUndefined();
    }
    expect(s.getSnapshot().enemies[0].hp).toBe(EnemyRegistry.rail_captain.hp - 22.5);
  });

  it('attaches a harpoon to the weak collider without awarding a firearm critical', () => {
    const s = new EnemySim();
    s.spawn('fan_gunner', at(32, -3.4));
    const attack = aimed(alt('rusted_harpoon'), s.getSnapshot().enemies[0].weak);
    const hit = s.step(input(1, { attack })).cues.find(c => c.kind === 'impact');
    expect(hit).toMatchObject({ amount: 9, zone: 'weak' });
    expect(hit?.critMultiplier).toBeUndefined();
  });

  it('keeps a single rust and scorch schedule, including final pulses and launcher FX timing', () => {
    const s = new EnemySim();
    s.spawn('pipe_captain', at(32, 0.5), Math.PI);
    const impale = alt('rusted_harpoon');
    const hit = s.step(input(1, { attack: impale }));
    expect(hit.cues.find(c => c.kind === 'impale')).toMatchObject({
      tick: 1, actor: 0, victim: 1, shotId: impale.shotId, flightTicks: expect.any(Number), point: expect.any(Object),
    });
    s.step(input(2, { attack: alt('flame_lance') }));
    const refresh = s.step(input(30, { attack: thrust('rusted_spike', false) }));
    expect(refresh.enemies[0].statuses.rust).toEqual({ next: 31, until: 210, source: 0, partId: 'rusted_spike' });
    const pulses = [];
    for (let tick = 31; tick <= 210; tick++) {
      for (const c of s.step(input(tick)).cues) if (c.kind === 'status') pulses.push([tick, c.amount]);
    }
    expect(pulses).toEqual([[31, 2], [32, 1.5], [61, 2], [62, 1.5], [91, 2], [92, 1.5], [121, 2], [122, 1.5], [151, 2], [181, 2]]);
    expect(s.getSnapshot().enemies[0].statuses).toEqual({});
  });

  it('pins two fork contacts for exactly 36 ticks, splits damage and never damages the row behind', () => {
    const s = new EnemySim();
    for (const x of [31.65, 32.35]) s.spawn('sweeper', at(x, 1));
    s.spawn('brakeman', at(31.65, 0));
    const b = s.step(input(1, { attack: thrust('stove_fork') }));
    expect(b.enemies.map(p => p.maxHp - p.hp)).toEqual([17, 17, 0]);
    expect(run(s, 35).enemies.map(p => p.state)).toEqual(['pinned', 'pinned', 'idle']);
    expect(run(s, 1).enemies.map(p => p.state)).toEqual(['idle', 'idle', 'idle']);
  });

  it('Ticket Punch interrupts a light tell before release', () => {
    const s = new EnemySim();
    s.spawn('fan_gunner', at(32, -3.4));
    const tell = until(s, b => b.enemies[0].state === 'telegraph');
    const hit = s.step(input(tell.tick + 1, {
      mode: 'hostile', attack: aimed(pistol('ticket_punch'), tell.enemies[0].head),
    }));
    expect(hit.cues.some(c => c.kind === 'interrupt')).toBe(true);
    expect(hit.enemies[0]).toMatchObject({ state: 'stagger', aim: null });
    expect(run(s, 24, { mode: 'hostile' }).projectiles).toHaveLength(0);
  });

  it('emits exactly one death with salvage still present and clears the corpse at 60 ticks', () => {
    const s = new EnemySim();
    s.spawn('bell_runner', at(32, -3));
    const weak = s.getSnapshot().enemies[0].weak;
    const first = s.step(input(1, { attack: aimed(shot(), weak) }));
    expect(first.enemies[0].hp).toBe(42);
    expect(first.cues.some(c => c.kind === 'death')).toBe(false);
    const b = s.step(input(55, { attack: { ...aimed(shot(), weak), shotId: 2 } }));
    expect(b.cues.filter(c => c.kind === 'death')).toHaveLength(1);
    expect(b.enemies[0]).toMatchObject({ hp: 0, state: 'dead', parts: ['fan_wheel', 'scrap_bell'], statuses: {} });
    expect(s.step(input(56, { attack: shot() })).cues).toHaveLength(0);
    expect(run(s, 58).enemies).toHaveLength(1);
    expect(run(s, 1).enemies).toHaveLength(0);
  });
});

describe('forced travel and sight tools', () => {
  it.each([
    [32, -7, -1], [32, 0, 2.1], [27, -7, -5.51],
  ])('reels from x=%i z=%i and stops at the travel, separation or cover limit', (x, z, end) => {
    const s = new EnemySim();
    s.spawn('reel_hand', at(x, z));
    const position = at(x, 3.6);
    const attack = alt('tow_hook');
    const hit = s.step(input(1, { position, attack }));
    const pull = hit.cues.find(c => c.kind === 'pull')!;
    expect(pull).toMatchObject({ actor: 0, victim: 1, shotId: attack.shotId, flightTicks: expect.any(Number) });
    expect(hit.enemies[0].state).toBe('reeled');
    expect(run(s, pull.flightTicks! - 1, { position }).enemies[0].position.z).toBe(z);
    const after = run(s, 28, { position }).enemies[0];
    expect(after.position.z).toBeCloseTo(end, 1);
    expect(after.state).toBe('idle');
  });

  it('shoves a light 2 m, or drags it 1.2 m over 12 ticks with the Crook Barb', () => {
    const s = new EnemySim();
    s.spawn('brakeman', at(32, 2.35));
    expect(s.step(input(1, { attack: pistol('knuckle_bow') })).enemies[0].state).toBe('shoved');
    expect(run(s, 11).enemies[0].position.z).toBeCloseTo(0.35);
    const hit = s.step(input(13, { attack: thrust('crook_barb', false) }));
    expect(hit.enemies[0].state).toBe('reeled');
    expect(run(s, 11).enemies[0].position.z).toBeCloseTo(1.55);
  });

  it('follows the ramp and falls when dragged over the exposed catwalk lip', () => {
    const s = new EnemySim();
    s.spawn('surveyor', at(43.9, -12));
    const position = at(43.9, -6);
    const pull = aimed(alt('tow_hook'), s.getSnapshot().enemies[0].head, position);
    s.step(input(1, { position, attack: pull }));
    for (let i = 0; i < 50; i++) {
      const p = run(s, 1, { position }).enemies[0].position;
      expect(p.y).toBeCloseTo(rampHeight(CATWALK_RAMP, p.z));
    }
    expect(s.getSnapshot().enemies[0].position.y).toBe(0);
    s.clear();
    s.spawn('surveyor', at(40.7, -14.8, 2.35));
    const from = at(36, -12);
    const attack = aimed(alt('tow_hook'), s.getSnapshot().enemies[0].head, from);
    const first = s.step(input(1, { position: from, attack }));
    expect(first.enemies[0].state).toBe('reeled');
    const after = run(s, 68, { position: from }).enemies[0].position;
    expect(after.x).toBeLessThan(39.5);
    expect(after.y).toBe(0);
  });

  it('holds one Wire Cage mark through cover without making a wall penetrable and expires at tick 180', () => {
    const s = new EnemySim();
    s.spawn('fan_gunner', at(23.5, -14));
    const position = at(23.5, -16);
    const ads = rifle('wire_cage').rifle;
    expect(run(s, 17, { position, yaw: Math.PI, ads }).enemies[0].markedUntil).toBe(0);
    expect(run(s, 1, { position, yaw: Math.PI, ads }).enemies[0].markedUntil).toBe(198);
    const hidden = s.step(input(19, { position: at(23.5, 2), attack: shot() })).enemies[0];
    expect(hidden.markedUntil).toBe(198);
    expect(hidden.hp).toBe(hidden.maxHp);
    expect(run(s, 179).enemies[0].markedUntil).toBe(0);
  });

  it('tips the mirror only for the nearest hostile behind the player inside 8 m', () => {
    const s = new EnemySim();
    const ads = rifle('widows_mirror').rifle;
    const position = at(32, -4);
    s.spawn('reel_hand', at(31, -5));
    s.spawn('brakeman', at(30, 4.5));
    expect(run(s, 1, { mode: 'hostile', position, ads }).mirror).toBeNull();
    s.spawn('fan_gunner', at(31, 0));
    expect(run(s, 1, { mode: 'hostile', position, ads }).mirror).toBe('left');
    s.spawn('sweeper', at(33, -3));
    expect(run(s, 1, { mode: 'hostile', position, ads }).mirror).toBe('right');
    expect(run(s, 1, { mode: 'passive', position, ads }).mirror).toBeNull();
  });
});

describe('attack geometry and mode transitions', () => {
  it.each([['bell_runner', 3], ['fan_gunner', 5]] as const)(
    '%s launches %i separate lanes and clears airborne rounds on disengagement', (role, count) => {
      const s = new EnemySim();
      s.spawn(role, at(32, -3.4));
      const launch = until(s, b => b.projectiles.length > 0);
      expect(launch.projectiles).toHaveLength(count);
      const flight = run(s, 2, { mode: 'hostile' });
      expect(new Set(flight.projectiles.map(r => r.position.x)).size).toBe(count);
      const peace = s.step(input(flight.tick + 1));
      expect(peace.projectiles).toHaveLength(0);
      expect(peace.enemies[0]).toMatchObject({ state: 'idle', aim: null, targetId: null });
      expect(run(s, 120).enemies[0].cycle).toBe(0);
    },
  );

  it('keeps the planted hammer within its 45° jaw arc when the target crosses its flank', () => {
    const s = new EnemySim();
    s.spawn('rail_captain', at(32, -2.4));
    const phase = until(s, b => {
      const p = b.enemies[0];
      return p.cycle === 2 && !!p.coverId && p.state === 'telegraph';
    }, {}, 1100);
    const p = phase.enemies[0];
    const position = at(p.position.x - 3 * Math.sin(p.yaw), p.position.z - 3 * Math.cos(p.yaw));
    for (let i = 1; i <= 140; i++) {
      const next = s.step(input(phase.tick + i, { mode: 'hostile', position })).enemies[0];
      expect(Math.cos(next.yaw - p.yaw)).toBeGreaterThanOrEqual(Math.SQRT1_2);
      expect(next.position).toEqual(p.position);
      if (next.state === 'attack') expect(next.guard).toBe(true);
    }
    const rip = until(s, b => b.enemies[0].state === 'recover');
    expect(rip.enemies[0].guard).toBe(false);
    expect(rip.enemies[0].stateUntil-rip.tick).toBe(120);
  });

  it('fans a clear choke trunk only after 12 m, while a close target absorbs it whole', () => {
    function launch() {
      const s = new EnemySim();
      s.spawn('flame_captain', at(32, -2.4));
      const tell = until(s, b => b.cues.some(c => c.kind === 'telegraph' && c.strike === 'choke'), {}, 900);
      return { s, tell };
    }
    const close = launch();
    const contact = until(close.s, b => b.cues.some(c => c.kind === 'hurt' && c.strike === 'choke'));
    expect(contact.projectiles).toHaveLength(0);
    const far = launch();
    const position = at(32, -16);
    const trunk = until(far.s, b => b.projectiles.length > 0, { position });
    expect(trunk.projectiles).toHaveLength(1);
    const branches = until(far.s, b => b.projectiles.length === 5, { position });
    const start = trunk.projectiles[0].origin, split = branches.projectiles[0].origin;
    expect(Math.hypot(split.x - start.x, split.y - start.y, split.z - start.z)).toBeCloseTo(12);
    expect(branches.projectiles.every(r => r.strike === 'choke')).toBe(true);
  });

  it('casts the actual lance sweep across the opening in six-tick pulses', () => {
    const s = new EnemySim();
    s.spawn('flame_captain', at(32, -1.4));
    const fire = until(s, b => b.cues.some(c => c.kind === 'attack'));
    const points: Vec3[] = [];
    const damage: number[] = [];
    for (let i = 0; i <= 36; i++) {
      const b = i === 0 ? fire : run(s, 1, { mode: 'hostile' });
      for (const c of b.cues) {
        if (c.kind === 'attack') points.push(c.point);
        if (c.kind === 'hurt') damage.push(i);
      }
    }
    expect(points).toHaveLength(7);
    expect(points[0].x).toBeLessThan(32);
    expect(points[6].x).toBeGreaterThan(32);
    expect(damage).toEqual([12, 18, 24]);
  });

  it('takes cover with clearance at the corner of the bidon, then reacquires and shoots', () => {
    const s = new EnemySim();
    s.spawn('brakeman', at(42, -6));
    const hide = until(s, b => b.enemies[0].state === 'take_cover');
    expect(annexVisible(hide.enemies[0].head, eyeAt(ANNEX_SPAWN))).toBe(false);
    expect(until(s, b => b.cues.some(c => c.kind === 'hurt')).enemies[0].targetId).toBe(0);
  });
});

describe('posed damage volumes', () => {
  it('hits every exposed fastener through the matching anatomy, including the knee', () => {
    for (const role of ROLES) {
      const s = new EnemySim();
      s.spawn(role, at(32, -3.4));
      const weak = s.getSnapshot().enemies[0].weak;
      const b = s.step(input(1, { attack: aimed(shot('ratchet'), weak) }));
      expect(b.cues.find(c => c.kind === 'impact'), role).toMatchObject({ amount: 7.5, zone: 'weak', critMultiplier: 1.5 });
    }
  });

  it('sweeps a planted Survey round into two crossing bodies and spends its penetration before the player', () => {
    const s = new EnemySim();
    s.spawn('surveyor', at(32, -9));
    const mode = 'skirmish';
    s.step(input(1, { mode, attack: shot('ratchet') }));
    const launch = until(s, b => b.projectiles.length === 1, { mode });
    const { origin } = launch.projectiles[0];
    for (const t of [0.23, 0.58]) {
      const x = origin.x + (32 - origin.x) * t;
      const z = origin.z + (ANNEX_SPAWN.z - origin.z) * t;
      s.spawn('bell_runner', at(x, z));
    }
    const struck = [];
    for (let i = 0; i < 30; i++) {
      const frame = run(s, 1, { mode });
      for (const c of frame.cues) {
        if (c.actor === 1 && (c.kind === 'impact' || c.kind === 'hurt')) struck.push(c.victim);
      }
    }
    expect(struck).toEqual([2, 3]);
  });
});
