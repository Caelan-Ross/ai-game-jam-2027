import { describe, expect, it, vi } from 'vitest';
import { BITE_RAIL, CanSim, DEG, GameSim, HIT_RADIUS, PARTS, PLAYER_RADIUS, RANGE, SOCKETS, STARTERS, TABLE,
  createPartRegistry, getPart, hasPart, listParts, registerPart, resolveWeapon, unregisterPart,
  type Attack, type PartDefinition, type SimEvent, type SimInput, type WeaponId } from '../../src/sim';
import { ViewmodelRenderer } from '../../src/render/viewmodelRenderer';
import { createSpearFrame, WeaponAssembly, listRegisteredPartModels, registerAttachment, registerPartModel, unregisterPartModel } from '../../src/render/weapons';

const press = { primaryPressed: true };
const hold = { primaryHeld: true };
const reload = { reloadPressed: true };
const alt = { altPressed: true };
const aim = { ads: true };
const pitch = Math.atan2(-0.56, 8);
const state = (game: GameSim) => game.getSnapshot().weapon;
function run(game: GameSim, ticks: number, input: SimInput = {}) {
  const events: SimEvent[] = [];
  for (let i = 0; i < ticks; i++) events.push(...game.step(input).events);
  return events;
}

function fit(game: GameSim, id: string) {
  const { mode, weapon, socket } = PARTS[id];
  if (mode === 'bench') {
    game.jumpToState('at-vise');
    expect(game.dockVise()).toBe(true);
    expect(game.equipBenchPart(weapon, socket, id).ok).toBe(true);
    game.jumpToState('firing-line');
  } else {
    expect(game.equipFieldPart(weapon, socket, id).ok).toBe(true);
    run(game, 18);
  }
}
function rig(...parts: string[]) {
  const game = new GameSim();
  for (const id of parts) fit(game, id);
  const weapon = PARTS[parts[0]].weapon;
  if (weapon !== 'rifle') {
    game.step({ switchTo: weapon });
    run(game, state(game).drawTicks);
  }
  return game;
}

const tri = { id: 'test_tri_pipe', weapon: 'rifle', socket: 2, name: 'Tri Pipe', tier: 'C', origin: 'Pipe',
  summary: 'Three lanes', stats: { range: 35, lanesDeg: [-6,0,6], settleTicks: 0 } } satisfies PartDefinition;
const mega = { id: 'test_mega_brake', weapon: 'rifle', socket: 6, name: 'Mega Brake', tier: 'C', origin: 'Rail',
  summary: 'Long kick', stats: { alertRadius: 9, brakeDistance: 1.8, brakeTicks: 6 } } satisfies PartDefinition;

describe('open registration', () => {
  it('validates sockets, derives modes, isolates and freezes definitions', () => {
    const local = createPartRegistry();
    expect(local.listParts()).toEqual([]);
    for (const socket of [-1, 0, NaN, 1.1, 8]) {
      expect(() => local.registerPart({ ...tri, socket } as PartDefinition)).toThrow(/socket/);
    }
    local.registerPart({ ...tri, mode: 'field' });
    expect(local.hasPart(tri.id)).toBe(true);
    expect(local.listParts({ weapon: 'rifle', socket: 2, mode: 'bench' })).toHaveLength(1);
    expect(local.listParts({ mode: 'field' })).toHaveLength(0);
    expect(Object.isFrozen(local.getPart(tri.id)?.stats)).toBe(true);
    expect(() => local.registerPart(tri)).toThrow(/Duplicate/);
    local.registerPart({ ...tri, name: 'Replacement', override: true });
    expect(local.getPart(tri.id)?.name).toBe('Replacement');
    expect(hasPart(tri.id)).toBe(false);
    expect(local.unregisterPart(tri.id)).toBe(true);
    expect(local.getPart(tri.id)).toBeUndefined();
  });

  it('mounts a runtime barrel and brake, fires three lanes and sweeps recoil with no frame edits', () => {
    const renderer = new ViewmodelRenderer();
    const update = vi.fn();
    try {
      registerPart(tri);
      registerPartModel(tri.id, ({ kit }) => {
        for (const x of [-25, 0, 25]) kit.pipe(0xffff00, x, 0, -100, 12, 200);
        return { weapon: tri.weapon, socket: tri.socket, origin: tri.origin,
          frontCollar: kit.anchor('frontCollar', 0, 0, -200), hooks: { update } };
      });
      registerPart(mega);
      registerPartModel(mega.id, ({ kit }) => {
        kit.ring(0xff0000, 0, 0, -50, 40, 30, 100);
        return { weapon: mega.weapon, socket: mega.socket, origin: mega.origin,
          muzzleTip: kit.anchor('muzzleTip', 0, 0, -100), hooks: { update } };
      });
      const game = rig(tri.id, mega.id);
      expect(getPart(tri.id)?.mode).toBe('bench');
      expect(resolveWeapon('rifle', state(game).plan.partIds)).toMatchObject({ ok: true,
        value: { lanesDeg: [-6,0,6], damagePerLane: 12, brakeDistance: 1.8 } });
      renderer.update(game.getSnapshot(), 16 / 9, 1 / 60);
      expect(update).toHaveBeenCalledTimes(2);
      expect(renderer.muzzle.toArray().every(Number.isFinite)).toBe(true);
      const hits = game.step({ ...press, lookPitch: pitch }).events.filter(e => e.type === 'canHit');
      expect(hits.map(e => [e.canId, e.damage])).toEqual([[1,12],[2,12],[3,12]]);
      run(game, 5);
      expect(game.getSnapshot().player.position.z).toBeCloseTo(1.8);
      expect(game.getSnapshot().range.knockedCount).toBe(3);
    } finally {
      renderer.dispose();
      for (const { id } of [tri, mega]) { unregisterPartModel(id); unregisterPart(id); }
    }
  });

  it('offers a single registration call for model and behavior', () => {
    try {
      registerAttachment(mega, kit => ({ muzzleTip: kit.anchor('muzzleTip', 0, 0, -120) }));
      expect(listRegisteredPartModels()).toContain(mega.id);
      expect(listParts({ socket: 6, mode: 'field' }).at(-1)?.id).toBe(mega.id);
    } finally {
      unregisterPart(mega.id);
      unregisterPartModel(mega.id);
    }
  });

  it('resolves every assembly twice and covers exactly the modeled parts', () => {
    expect(listParts()).toHaveLength(43);
    expect(listParts().map(p => p.id).sort()).toEqual(listRegisteredPartModels().sort());
    const counts = { rifle: 3888, revolver: 64, spear: 16 };
    for (const weapon of Object.keys(counts) as WeaponId[]) {
      let tuples: string[][] = [[]];
      SOCKETS[weapon].forEach((_, i) => {
        const options = listParts({ weapon, socket: i + 1 });
        tuples = tuples.flatMap(ids => options.map(p => [...ids, p.id]));
      });
      expect(tuples).toHaveLength(counts[weapon]);
      for (const ids of tuples) {
        const first = resolveWeapon(weapon, ids);
        if (!first.ok) throw new Error(ids.join() + first.error);
        expect(first).toEqual(resolveWeapon(weapon, [...ids]));
        expect(first.value.partIds).toEqual(ids);
        if (first.value.weapon !== 'spear') {
          expect(first.value.damagePerLane * first.value.lanesDeg.length).toBeCloseTo(first.value.damage);
        }
      }
    }
  });
});

describe('gunshot profiles', () => {
  it.each([
    ['bolt', 'boltShot', 36], ['ratchet', 'ratchetShot', 5], ['pile_driver', 'pileShot', 29],
    ['gate_six', 'gate_six', 18], ['fan_wheel', 'fan_wheel', 18], ['slag_three', 'slag_three', 42], ['flash_drum', 'flash_drum', 9],
  ] as const)('routes %s through the fitted shot plan', (id, cue, damage) => {
    const g = new GameSim();
    const { weapon } = PARTS[id];
    if (STARTERS[weapon][0] !== id) fit(g, id);
    if (weapon === 'revolver') {
      g.step({ switchTo: weapon });
      run(g, state(g).drawTicks);
      g.step(reload);
      run(g, 120);
    }
    expect(g.step(press).events.find(e => e.type === 'shot')).toMatchObject({ weapon, audioCue: cue, damage });
  });
});

describe('rifle policies', () => {
  it('cycles a held hammer at 40 ticks with 8° rise', () => {
    const g = rig('pile_driver');
    g.step(hold);
    expect(state(g).recoil.pitch).toBeCloseTo(8 * DEG);
    const shots = run(g, 80, hold).filter(e => e.type === 'shot');
    expect(shots.map(e => [e.tick, e.damage])).toEqual([[41,29],[81,29]]);
  });

  it.each([['survey_barrel',24,30,100], ['counterweight',18,18,65]] as const)(
    '%s requires uninterrupted stationary ADS', (id, ticks, short, long) => {
      const g = rig(id);
      run(g, ticks - 1, aim);
      expect(state(g).effectiveRange).toBe(short);
      expect(g.step({ ...aim, ...press }).events.find(e => e.type === 'shot')?.range).toBe(long);
      g.step({ ...aim, moveX: 1 });
      expect(state(g).effectiveRange).toBe(short);
      run(g, ticks + 4, aim);
      expect(state(g).effectiveRange).toBe(long);
      g.step();
      expect(state(g).effectiveRange).toBe(short);
    });

  it('magnet starts empty, refuses R, respects minimum speed, caps at 18 and leaves excess', () => {
    const g = rig('magnet_mag');
    expect(g.step(reload).events).toEqual([]);
    run(g, 10, { moveZ: 0.1 });
    expect(state(g).ammo.rifle).toEqual({ loaded: 0, reserve: 54 });
    run(g, 8, { moveZ: 1 });
    expect(state(g).ammo.rifle).toEqual({ loaded: 18, reserve: 54 });
    expect(g.getSnapshot().range.pickups.reduce((a,b) => a + b)).toBe(18);
    run(g, 8);
    g.step(press);
    g.step(reload);
    run(g, 72);
    expect(state(g).ammo.rifle.loaded).toBe(17);
    g.step({ moveX: 1 });
    expect(state(g).ammo.rifle.loaded).toBe(17);
    g.step({ moveX: 1 });
    expect(state(g).ammo.rifle.loaded).toBe(18);
    expect(g.getSnapshot().range.pickups.reduce((a,b) => a + b)).toBe(17);
    g.resetRange();
    expect(g.getSnapshot().range.pickups).toEqual([6,6,6,6,6,6]);
  });

  it('can spend a magnet pickup on the same tick it enters the mag', () => {
    const g = rig('magnet_mag');
    expect(g.step({ moveZ: 1 }).events).toEqual([]); // Still below the 1 m/s pickup threshold.
    const events = g.step({ moveZ: 1, ...press }).events;
    expect(events.map(e => e.type)).toEqual(['ammoPickup', 'shot']);
    expect(state(g).ammo.rifle).toEqual({ loaded: 11, reserve: 54 });
  });

  it('manual pickup goes to reserve once, while a holstered magnet cannot vacuum', () => {
    const g = new GameSim();
    g.jumpToState('fan-line');
    run(g, 2);
    expect(state(g).ammo.rifle).toEqual({ loaded: 18, reserve: 66 });
    fit(g, 'magnet_mag');
    g.step({ switchTo: 'spear' });
    run(g, 14, { moveX: 1 });
    expect(state(g).ammo.rifle).toEqual({ loaded: 0, reserve: 66 });
  });

  it('blocks sprint while the 48-round drum winds and conserves ammo across refits', () => {
    const g = rig('drum_feed');
    const sprint = { moveZ: 1, sprint: true };
    g.step({ ...sprint, ...reload, lookYaw: Math.PI / 2 }); // Face away from loose ammo.
    expect(g.getSnapshot().player.sprinting).toBe(false);
    run(g, 131, sprint);
    expect(state(g).ammo.rifle.loaded).toBe(0);
    expect(g.getSnapshot().player.sprinting).toBe(false);
    g.step(sprint);
    expect(g.getSnapshot().player.sprinting).toBe(true);
    expect(state(g).ammo.rifle).toEqual({ loaded: 48, reserve: 6 });
    g.step(press);
    fit(g, 'box_mag');
    expect(state(g).ammo.rifle.loaded).toBe(18);
    fit(g, 'drum_feed');
    expect(state(g).ammo.rifle.loaded).toBe(47);
  });

  it('plants and absorbs brake only on grounded ADS, with one extra body', () => {
    const g = rig('spade_stock','scrap_brake');
    const shot = g.step({ ...aim, ...press, moveZ: 1, jumpPressed: true }).events.find(e => e.type === 'shot')!;
    expect(shot.pierceExtra).toBe(1);
    expect(state(g).planted).toBe(true);
    expect(g.getSnapshot().player.position).toEqual({ x: 0, y: 0, z: 0 });
    const range = new CanSim();
    for (let i = 0; i < 3; i++) range.cans[i].position = { x: 0, y: 1, z: -i - 2 };
    range.attack({ x: 0, y: 1.1, z: 0 }, shot, 1, []);
    expect(range.knockedCount).toBe(2);
    run(g, 54);
    g.step({ jumpHeld: true });
    const air = g.step({ ...aim, ...press, moveX: 1, jumpHeld: true });
    expect(air.events.find(e => e.type === 'shot')?.pierceExtra).toBe(0);
    expect(state(g).planted).toBe(false);
    expect(g.getSnapshot().player.position.x).toBeGreaterThan(0);
  });

  it('slides straight for 18 ticks and will not slide again before tick 60', () => {
    const g = rig('spring_sling');
    const sprint = { moveZ: 1, sprint: true };
    run(g, 5, sprint);
    const z = g.getSnapshot().player.position.z;
    run(g, 18, { ...aim, moveX: 1 });
    expect(g.getSnapshot().player.position.z).toBeCloseTo(z - 2);
    expect(g.getSnapshot().player.position.x).toBe(0);
    expect(state(g).toolCooldowns.spring_sling).toBe(43);
    g.step(sprint);
    g.step(aim);
    expect(state(g).toolCooldowns.spring_sling).toBe(41);
    run(g, 40);
    g.step(sprint);
    g.step(aim);
    expect(state(g).toolCooldowns.spring_sling).toBe(60);
  });

  it('marks exactly one centered can at 18 ticks and tips the mirror only to the rear', () => {
    const g = rig('wire_cage');
    g.step({ ...aim, lookPitch: pitch });
    run(g, 16, aim);
    expect(g.getSnapshot().range.cans[2].markedUntil).toBe(0);
    g.step(aim);
    expect(g.getSnapshot().range.cans[2].markedUntil).toBe(g.ticks + 180);
    fit(g, 'widows_mirror');
    g.jumpToState('fan-line');
    g.step(aim);
    expect(g.getSnapshot().range.mirror).toBeNull();
    g.step({ ...aim, lookYaw: Math.PI - 0.1 });
    expect(g.getSnapshot().range.mirror).toBe('right');
    g.step({ ...aim, lookYaw: 0.2 });
    expect(g.getSnapshot().range.mirror).toBe('left');
    g.step();
    expect(g.getSnapshot().range.mirror).toBeNull();
  });
});

describe('muzzle paths and tools', () => {
  const eye = { x: 0, y: 1.65, z: 0 };
  const bolt: Extract<Attack, { type: 'shot' }> = {
    weapon: 'rifle', type: 'shot', partIds: STARTERS.rifle, yaw: 0, pitch: 0, range: 50, damage: 36,
    shotId: 1, lanesDeg: [0], alertRadius: 12, chokeBurst: { splitRange: 12, fallbackLanesDeg: [-4,0,4] },
  };
  it.each([11.99, 12, 12.01, 13.8])('keeps a full trunk through 12 m inclusive (%s m)', distance => {
    const range = new CanSim();
    range.cans[2].position = { x: 0, y: 1.5, z: -distance - 0.13 };
    const events: SimEvent[] = [];
    const shot = { ...bolt, traces: [] };
    range.attack(eye, shot, 1, events);
    expect(shot.traces).toHaveLength(distance > 12 ? 4 : 1);
    // At 1 cm beyond the split all three lanes still touch the same can.
    expect(events).toHaveLength(2);
    expect(events[0]).toMatchObject({ type: 'canHit', damage: distance > 13 ? 12 : 36 });
  });
  it('uses five barrel angles on a clear trunk, keeps an obstructed or piercing trunk single', () => {
    const g = rig('split_chute','choke_cone');
    const shot = g.step(press).events.find(e => e.type === 'shot')!;
    expect(shot.traces).toHaveLength(6);
    expect(shot.traces![0].end.z).toBe(-12);
    expect(shot.traces!.slice(1).map(t => t.start?.z)).toEqual([-12,-12,-12,-12,-12]);
    expect(shot.traces!.at(-1)!.end.x).toBeCloseTo(2 * Math.tan(12 * DEG));
    const range = new CanSim();
    expect(range.trace({ ...eye, z: -2 }, shot)).toHaveLength(1);
    range.cans[0].position = { x: 0, y: 1.5, z: -5 };
    range.cans[1].position = { x: 0, y: 1.5, z: -13 };
    const events: SimEvent[] = [];
    range.attack(eye, { ...shot, pierceExtra: 1 }, 1, events);
    expect(events.filter(e => e.type === 'canHit').map(e => e.damage)).toEqual([36,36]);
  });

  it('burns through 20 pulses in a 30° visible cone, owns both hands, then regenerates', () => {
    const g = rig('flame_lance');
    g.jumpToState('fan-line');
    const start = g.ticks + 1;
    const first = g.step({ altHeld: true, lookPitch: Math.atan2(-0.56,5.3) });
    expect(first.events.find(e => e.type === 'altFire')).toMatchObject({ range: 6, damage: 2, coneDeg: 30 });
    expect(first.events.filter(e => e.type === 'canHit').map(e => e.canId)).toEqual([1,2,3]);
    const rest = run(g, 120, { altHeld: true, ...hold });
    expect(rest.filter(e => e.type === 'shot')).toHaveLength(0);
    expect(rest.filter(e => e.type === 'altFire').map(e => e.tick - start)).toEqual(
      Array.from({ length: 19 }, (_, i) => 6 * (i + 1)));
    expect(g.getSnapshot().range.cans[2]).toMatchObject({ scorch: false, damage: 8 });
    expect(state(g).fuel).toBe(0);
    run(g, 11);
    expect(state(g).fuel).toBe(0);
    g.step();
    expect(state(g).fuel).toBe(1);
    fit(g, 'tow_hook');
    fit(g, 'flame_lance');
    expect(state(g).fuel).toBe(4);
    const outside = rig('flame_lance');
    outside.step(alt);
    expect(outside.getSnapshot().range.knockedCount).toBe(0);
  });

  it('requires the thin rail, locks yaw and movement, absorbs the brake and releases on tick 120', () => {
    expect(BITE_RAIL.max.z - BITE_RAIL.min.z).toBeCloseTo(0.2);
    const g = rig('pile_driver','scrap_brake','barrier_clamp');
    expect(g.step(alt).events.at(-1)).toMatchObject({ state: 'miss' });
    g.jumpToState('at-bite-rail');
    g.step({ ...alt, lookYaw: Math.PI });
    expect(state(g).clamped).toBe(false);
    g.step({ ...alt, lookYaw: -Math.PI });
    const pos = g.getSnapshot().player.position;
    expect(state(g).clamped).toBe(true);
    expect(g.equipFieldPart('rifle', 7, 'tow_hook')).toEqual({ ok: false, error: 'busy' });
    g.step({ ...press, lookYaw: 2, jumpPressed: true, moveZ: 1 });
    expect(g.getSnapshot().player.yaw).toBeCloseTo(45 * DEG);
    expect(state(g).recoil.pitch).toBeCloseTo(0.4 * DEG);
    g.step({ switchTo: 'spear', lookYaw: -3 });
    expect(g.getSnapshot().player.yaw).toBeCloseTo(-45 * DEG);
    g.step(reload);
    expect(state(g).reloadTicks).toBe(72);
    g.step(alt);
    expect(state(g)).toMatchObject({ ripTicks: 120, reloadTicks: 0 });
    run(g, 119, { ...press, ...reload, ...alt, ...aim, moveZ: 1, jumpHeld: true, switchTo: 'spear' });
    expect(g.getSnapshot().player.position).toEqual(pos);
    expect(state(g)).toMatchObject({ active: 'rifle', clamped: true, ripTicks: 1, ads: false, reloadTicks: 0 });
    expect(g.getSnapshot().range.totalShots).toBe(1);
    g.step({ ...press, moveX: 1 });
    expect(state(g).clamped).toBe(false);
    expect(g.getSnapshot().range.totalShots).toBe(2);
    expect(g.getSnapshot().player.position).not.toEqual(pos);
  });
  it('adds penetration only with the foot and cuts both axes of automatic recoil', () => {
    const g = rig('ratchet','spade_stock','barrier_clamp');
    g.jumpToState('at-bite-rail');
    g.step(alt);
    expect(g.step(press).events.find(e => e.type === 'shot')?.pierceExtra).toBe(0);
    expect(state(g).recoil.pitch).toBeCloseTo(0.08 * DEG);
    expect(state(g).recoil.yaw).toBeCloseTo(-0.03 * DEG);
    run(g, 2);
    expect(g.step({ ...press, ...aim }).events.find(e => e.type === 'shot')?.pierceExtra).toBe(1);
    expect(state(g)).toMatchObject({ planted: true, clamped: true });
  });
});

describe('cylinder, barrel and grip', () => {
  it('uses whole caps from five reserve rounds, splits 42 three ways and latches for one cycle', () => {
    const g = rig('slag_three','scrap_bell','palm_brake');
    // Spend 18 reserve rounds on three complete cylinders, then seat one Gate Six round.
    for (let i = 0; i < 3; i++) {
      g.step(reload);
      run(g, 96);
      for (let j = 0; j < 3; j++) { g.step(press); run(g, 42); }
    }
    fit(g, 'gate_six');
    g.step(press);
    g.step(reload);
    run(g, 24);
    fit(g, 'slag_three');
    expect(state(g).ammo.revolver).toEqual({ loaded: 0, reserve: 5 });
    g.step(reload);
    run(g, 63);
    expect(state(g).ammo.revolver.loaded).toBe(1);
    g.step();
    expect(state(g).ammo.revolver).toEqual({ loaded: 2, reserve: 1 });
    expect(state(g).reloadTicks).toBe(0);
    g.jumpToState('fan-line');
    g.step(alt);
    const volley = g.step({ ...press, lookPitch: Math.atan2(-0.56,5.3) }).events;
    expect(volley.find(e => e.type === 'shot')).toMatchObject({ range: 12, lanesDeg: [-9,0,9] });
    expect(volley.filter(e => e.type === 'canHit').map(e => e.damage)).toEqual([14,14,14]);
    expect(state(g).recoil.pitch).toBeCloseTo(3.5 * DEG);
    expect(state(g).cycleTicks).toBe(54);
    run(g, 53);
    g.step(press);
    expect(state(g).cycleTicks).toBe(42);
    expect(state(g).recoil.pitch).toBeCloseTo(7 * DEG);
    g.step(reload);
    expect(state(g).reloadTicks).toBe(0);
  });
  it.each([['fan_wheel',108],['flash_drum',120]] as const)('%s seats as a batch, cancel seats nothing', (id, ticks) => {
    const g = rig(id);
    g.step(reload);
    run(g, ticks - 2);
    g.step({ cancel: true });
    expect(state(g).ammo.revolver).toEqual({ loaded: 0, reserve: 24 });
    g.step(reload);
    run(g, ticks - 1);
    expect(state(g).ammo.revolver.loaded).toBe(0);
    g.step();
    expect(state(g).ammo.revolver).toEqual({ loaded: 6, reserve: 18 });
    g.step({ ...hold, lookPitch: pitch });
    if (id === 'fan_wheel') {
      const start = g.ticks;
      expect(state(g).recoil.yaw).toBeCloseTo(-3 * DEG);
      expect(run(g, 45, hold).filter(e => e.type === 'shot').map(e => e.tick - start)).toEqual([9,18,27,36,45]);
    } else {
      expect(g.getSnapshot().range.cans[2]).toMatchObject({ scorch: true, damage: 9 });
      expect(state(g).cycleTicks).toBe(18);
    }
  });
  it('Ticket Punch only interrupts while aiming and stops sprint', () => {
    const g = rig('ticket_punch');
    const hip = g.step({ ...press, sprint: true, moveZ: 1 }).events.find(e => e.type === 'shot')!;
    expect(hip).toMatchObject({ range: 30, interrupt: false });
    expect(g.getSnapshot().player.sprinting).toBe(false);
    run(g, 20);
    const shot = g.step({ ...aim, ...press, lookPitch: pitch }).events.find(e => e.type === 'shot')!;
    expect(shot).toMatchObject({ range: 45, interrupt: true });
    const range = new CanSim();
    range.cans[2].windingUp = true;
    range.attack({ x: 0, y: 1.65, z: 0 }, shot, 1, []);
    expect(range.cans[2]).toMatchObject({ windingUp: false, interrupted: true });
  });
  it('steps 1.2 m in 12 ticks, locks for 24, resets after 180 and sweeps walls', () => {
    const g = rig('ripcord_grip');
    g.step(alt);
    expect(state(g).lockTicks).toBe(24);
    run(g, 11, { moveX: -1 });
    expect(g.getSnapshot().player.position.x).toBeCloseTo(1.2);
    run(g, 12);
    g.step(alt);
    expect(state(g).lockTicks).toBe(0);
    run(g, 155, { moveX: -1 });
    g.step({ ...alt, moveX: -1 });
    run(g, 11);
    expect(g.getSnapshot().player.position.x).toBeCloseTo(RANGE.left + PLAYER_RADIUS);
    expect(state(g).toolCooldowns.ripcord_grip).toBe(169);
  });
});

describe('charged handles and tips', () => {
  it.each([
    ['track_haft', 3.6, 4.2], ['piston_haft', 3.2, 4], ['slide_pole', 3.6, 5.6], ['dock_haft', 2.8, 2.8],
  ] as const)('%s uses the selected reach for the whole strike and stops beyond the swept point', (id, light, heavy) => {
    const g = new GameSim();
    if (id !== 'track_haft') fit(g, id);
    g.step({ switchTo: 'spear' });
    run(g, state(g).drawTicks);
    for (const charged of [false, true]) {
      const reach = charged ? heavy : light;
      expect(state(g).effectiveRange).toBe(light);
      if (charged) run(g, 24, hold);
      expect(state(g).effectiveRange).toBe(reach);
      g.step({ primaryPressed: !charged, primaryReleased: true });
      expect(state(g).effectiveRange).toBe(reach);
      const events = run(g, state(g).plans.spear.contactTicks);
      const contact = events.find(e => e.type === 'spearThrust')!;
      expect(contact).toMatchObject({ heavy: charged, range: reach });
      expect(state(g)).toMatchObject({ effectiveRange: reach, thrust: { progress: 1 } });
      // Measure against the near face of the can plus the 8 cm sweep radius.
      for (const margin of [-0.01, 0.01]) {
        const range = new CanSim();
        range.attack({ x: 0, y: 1.09, z: -8 + reach + HIT_RADIUS + 0.08 + margin }, contact, 1, []);
        expect(range.cans[2].standing).toBe(margin > 0);
      }
      expect(run(g, state(g).lockTicks).some(e => e.type === 'spearThrust')).toBe(false);
      expect(state(g)).toMatchObject({ effectiveRange: light, thrust: null });
    }
  });

  it('taps Track Haft from the spear line and lunges into Piston range from the fan line', () => {
    const starter = new GameSim();
    starter.jumpToState('spear-line');
    starter.step({ switchTo: 'spear', lookPitch: Math.atan2(-0.56, 3.5) });
    run(starter, 12);
    starter.step({ ...press, primaryReleased: true });
    expect(run(starter, 8)[1]).toMatchObject({ type: 'canHit', canId: 2, damage: 16 });
    const piston = rig('piston_haft');
    piston.jumpToState('fan-line');
    run(piston, 24, hold);
    piston.step({ lookPitch: Math.atan2(-0.56, 5.3 - 2) });
    run(piston, 11);
    expect(piston.getSnapshot().player.position.z).toBeCloseTo(-4.7);
    expect(piston.step().events[1]).toMatchObject({ type: 'canHit', canId: 2, damage: 34 });
  });

  it('clips the Piston lunge at the table without adding the blocked distance to reach', () => {
    const g = rig('piston_haft');
    g.jumpToState('close-to-table');
    run(g, 24, hold);
    g.step();
    const contact = run(g, 12).find(e => e.type === 'spearThrust');
    expect(g.getSnapshot().player.position.z).toBeCloseTo(TABLE.max.z + PLAYER_RADIUS);
    expect(contact).toMatchObject({ heavy: true, range: 4 });
  });

  it.each([23,24])('Piston + Breaker at %i ticks sweeps travel and adds recovery only for heavy', ticks => {
    const g = rig('piston_haft', 'breaker_wedge');
    run(g, ticks, hold);
    g.step();
    expect(state(g).lockTicks).toBe(ticks === 24 ? 60 : 36);
    const events = run(g, 12);
    expect(g.getSnapshot().player.position.z).toBeCloseTo(ticks === 24 ? -2 : 0);
    const contact = events.find(e => e.type === 'spearThrust')!;
    expect(contact).toMatchObject({ range: ticks === 24 ? 4 : 3.2, heavy: ticks === 24, guardBreak: ticks === 24 });
    const range = new CanSim();
    range.cans[2].guard = true;
    range.attack({ x: 0, y: 1.1, z: -6.5 }, contact, 1, []);
    expect(range.knockedCount).toBe(ticks === 24 ? 1 : 0);
  });
  it('roots Slide Pole through heavy contact and pins a can at 5.3 m', () => {
    const g = rig('slide_pole');
    g.jumpToState('fan-line');
    run(g, 24, hold);
    g.step({ lookPitch: Math.atan2(-0.56, 5.3), moveX: 1 });
    const hits = run(g, 14, { moveX: 1 });
    expect(hits[0]).toMatchObject({ type: 'spearThrust', range: 5.6 });
    expect(g.getSnapshot().player.position.x).toBe(0);
    expect(g.getSnapshot().range.cans[2].pinnedUntil).toBe(g.ticks + 36);
    g.step({ moveX: 1 });
    expect(g.getSnapshot().player.position.x).toBeGreaterThan(0);
  });
  it('moves a retained tip with the extending sleeve and restores its original socket on refit', () => {
    const g = rig('slide_pole');
    const kit = new WeaponAssembly(createSpearFrame());
    kit.fit(state(g).plan.partIds);
    const tip = kit.parts.get(2)!;
    const shaft = kit.parts.get(1)!;
    expect(tip.root.parent?.parent).toBe(shaft.tipCarrier);
    run(g, 24, hold);
    run(g, 12);
    shaft.hooks!.update!(state(g), 1 / 60);
    expect(shaft.tipCarrier!.position.z).toBeLessThan(-0.4);
    kit.fit(STARTERS.spear);
    expect(kit.parts.get(2)).toBe(tip);
    expect(tip.root.parent?.parent).toBe(kit.frame.root);
    expect(tip.root.children.length).toBeGreaterThan(0);
    kit.dispose();
  });

  it('Dock makes contact at 6, recovers at 20/32 and retreats 0.9 m even on miss', () => {
    const g = rig('dock_haft');
    g.step(press);
    expect(state(g).lockTicks).toBe(20);
    expect(run(g, 6)[0]).toMatchObject({ type: 'spearThrust', heavy: false });
    run(g, 14);
    run(g, 24, hold);
    g.step();
    expect(state(g).lockTicks).toBe(32);
    run(g, 5);
    expect(g.getSnapshot().player.position.z).toBe(0);
    run(g, 9, { moveX: 1 });
    expect(g.getSnapshot().player.position.z).toBeCloseTo(0.9);
    expect(g.getSnapshot().player.position.x).toBeCloseTo(0);
  });
  it.each([2.3, 1.5])('Crook drags from %s m for 12 ticks and stops at 1 m separation', distance => {
    const g = rig('crook_barb');
    g.step(press);
    const contact = run(g, 8).find(e => e.type === 'spearThrust')!;
    const range = new CanSim();
    range.attack({ x: 0, y: 1.1, z: -8 + distance }, contact, 1, []);
    const can = range.cans[2];
    for (let i = 2; i <= 13; i++) range.step(i, []);
    const z = -8 + Math.min(distance - 1, 1.2);
    expect(can.position.z).toBeCloseTo(z);
    range.step(14, []);
    expect(can.position.z).toBeCloseTo(z);
  });
});
