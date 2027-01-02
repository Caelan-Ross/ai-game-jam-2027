import { describe, expect, it } from 'vitest';
import { DEG, GameSim, PISTOL_RESTOCK_TICKS, type SimEvent, type SimInput } from '../../src/sim';

const press = { primaryPressed: true };
const hold = { primaryHeld: true };
const reload = { reloadPressed: true };
const alt = { altPressed: true };
const rifle = (sim: GameSim) => sim.getSnapshot().weapon.ammo.rifle;
const pistol = (sim: GameSim) => sim.getSnapshot().weapon.ammo.revolver;

function run(sim: GameSim, n: number, input: SimInput = {}) {
  const events: SimEvent[] = [];
  for (let i = 0; i < n; i++) events.push(...sim.step(input).events);
  return events;
}

function ratchet() {
  const sim = new GameSim();
  sim.jumpToState('at-vise');
  sim.dockVise();
  expect(sim.equipBenchPart('rifle', 1, 'ratchet').ok).toBe(true);
  sim.jumpToState('firing-line');
  sim.step({ ...press, ...hold });
  return sim;
}

function selectPistol() {
  const sim = new GameSim();
  sim.step({ switchTo: 'revolver' });
  expect(sim.getSnapshot().weapon.drawTicks).toBe(9);
  run(sim, 8);
  return sim;
}

describe('Six-Shooter floor boxes', () => {
  const walk = { moveZ: 1 };
  const boxes = (sim: GameSim) => sim.getSnapshot().range.pistolBoxes;

  it('recovers a dry cylinder, restocks on the exact live tick and caps a second pickup', () => {
    const sim = selectPistol();
    sim.setAutoReset(false);
    const rifleBefore = rifle(sim);
    for (let cylinder=0; cylinder<5; cylinder++) {
      if (cylinder) {
        sim.step(reload);
        run(sim,6*24);
      }
      for (let i=0;i<6;i++) {
        expect(sim.step(press).events[0]).toMatchObject({ type: 'shot', weapon: 'revolver' });
        run(sim,20);
      }
    }
    expect(pistol(sim)).toEqual({ loaded: 0, reserve: 0 });
    expect(sim.step(press).events[0].type).toBe('dryClick');
    const first = run(sim,18,walk).filter(e => e.type === 'pistolPickup');
    expect(first).toMatchObject([{ box: 0, rounds: 18 }]);
    expect(pistol(sim)).toEqual({ loaded: 0, reserve: 18 });
    expect(rifle(sim)).toEqual(rifleBefore);
    expect(boxes(sim)[1].respawnTicks).toBe(0);
    sim.jumpToState('firing-line');
    sim.setPaused(true);
    const remaining = boxes(sim)[0].respawnTicks;
    expect(remaining).toBe(first[0].tick + PISTOL_RESTOCK_TICKS - sim.ticks);
    run(sim,60);
    expect(boxes(sim)[0].respawnTicks).toBe(remaining);
    sim.setPaused(false);
    run(sim,remaining-1);
    expect(boxes(sim)[0].respawnTicks).toBe(1);
    expect(sim.step().events).toMatchObject([{ type: 'pistolRestock', box: 0 }]);
    expect(boxes(sim)[0].respawnTicks).toBe(0);
    expect(run(sim,18,walk).filter(e => e.type === 'pistolPickup')).toMatchObject([{ box: 0, rounds: 6 }]);
    expect(pistol(sim)).toEqual({ loaded: 0, reserve: 24 });
    sim.step({ resetRange: true });
    expect(boxes(sim).every(b => !b.respawnTicks)).toBe(true);
    sim.step(reload);
    run(sim,24);
    expect(pistol(sim).loaded).toBe(1);
    expect(sim.step(press).events.some(e => e.type === 'shot')).toBe(true);
  });

  it('leaves a full reserve alone and keeps blue boxes independent of the Magnet Mag and jumps', () => {
    const sim = selectPistol();
    expect(run(sim,18,walk).some(e => e.type === 'pistolPickup')).toBe(false);
    sim.jumpToState('firing-line');
    sim.step(press);
    sim.step(reload);
    run(sim,24);
    expect(pistol(sim)).toEqual({ loaded: 6, reserve: 23 });
    expect(sim.equipFieldPart('rifle',3,'magnet_mag').ok).toBe(true);
    run(sim,20);
    sim.step({ switchTo: 'rifle' });
    run(sim,18);
    run(sim,3,walk);
    expect(rifle(sim).loaded).toBeGreaterThan(0);
    expect(pistol(sim).reserve).toBe(23);
    sim.step({ ...walk, jumpPressed: true, jumpHeld: true });
    run(sim,12,{ ...walk, jumpHeld: true });
    expect(sim.getSnapshot().player.grounded).toBe(false);
    expect(boxes(sim)[0].respawnTicks).toBe(0);
    sim.jumpToState('firing-line');
    expect(run(sim,18,walk).filter(e => e.type === 'pistolPickup')).toMatchObject([{ box: 0, rounds: 1 }]);
    expect(pistol(sim).reserve).toBe(24);
    expect(boxes(sim)[0].respawnTicks).toBeGreaterThan(0);
    sim.resetRange();
    expect(boxes(sim)[0].respawnTicks).toBe(0);
  });
});

describe('weapon clocks', () => {
  it('fires on press, never repeats bolt and decays each kick over exactly 24 ticks', () => {
    const sim = new GameSim();
    const shot = sim.step({ ...press, ...hold, lookPitch: -0.2 }).events[0];
    expect(shot).toMatchObject({ type: 'shot', pitch: -0.2, yaw: 0 });
    expect(sim.getSnapshot().weapon.recoil.pitch).toBe(2 * DEG);
    run(sim, 12, hold);
    expect(sim.getSnapshot().weapon.recoil.pitch).toBeCloseTo(DEG);
    sim.step({ ...hold, lookPitch: 0.1 });
    run(sim, 11, hold);
    expect(sim.getSnapshot().player.pitch).toBeCloseTo(-0.1);
    expect(sim.getSnapshot().weapon.recoil.pitch).toBe(0);
    expect(run(sim, 35, hold)).toEqual([]);
    expect(rifle(sim).loaded).toBe(17);
  });

  for (const early of [0, 1, 8, 9]) {
    it(`buffers a primary tap ${early} ticks before ready`, () => {
      const sim = new GameSim();
      sim.step(press);
      run(sim, 53 - early);
      const events = [...sim.step(press).events, ...run(sim, early + 10)];
      expect(events.filter(e => e.type === 'shot').map(e => e.tick)).toEqual(early <= 8 ? [55] : []);
    });
  }

  it('uses 3-tick cadence, pre-kick rays and alternating right/left yaw', () => {
    const sim = ratchet();
    expect(sim.getSnapshot().weapon.recoil.yaw).toBeCloseTo(-0.6 * DEG);
    const shots = run(sim, 6, hold).filter(e => e.type === 'shot');
    expect(shots.map(e => e.tick)).toEqual([4, 7]);
    expect(shots[0].pitch).toBeCloseTo(1.6 * DEG * 21 / 24);
    expect(shots[0].yaw).toBeLessThan(0);
    expect(shots[1].yaw).toBeGreaterThan(0);
  });

  for (const teeth of [10, 11]) {
    it(`vents for six ticks on release after shot ${teeth}`, () => {
      const sim = ratchet();
      run(sim, (teeth - 1) * 3, hold);
      expect(sim.getSnapshot().weapon).toMatchObject({ heat: teeth, warning: true, jamTicks: 0 });
      expect(sim.step({ primaryReleased: true }).events[0]).toMatchObject({ type: 'ratchetVent', duration: 6 });
      expect(run(sim, 5, hold)).toEqual([]);
      expect(sim.step(hold).events[0].type).toBe('shot');
      expect(sim.getSnapshot().weapon.heat).toBe(1);
    });
  }

  it('preserves heat on quick taps and resets after 18 idle ticks', () => {
    const sim = ratchet();
    run(sim, 4);
    sim.step(press);
    expect(sim.getSnapshot().weapon.heat).toBe(2);
    run(sim, 17);
    expect(sim.getSnapshot().weapon.heat).toBe(2);
    run(sim, 1);
    expect(sim.getSnapshot().weapon.heat).toBe(0);
  });

  it('lands shot 12, then jams for exactly 48 ticks while held', () => {
    const sim = ratchet();
    const events = run(sim, 33, hold);
    expect(events.slice(-2).map(e => e.type)).toEqual(['shot', 'ratchetJam']);
    expect(rifle(sim).loaded).toBe(6);
    expect(sim.getSnapshot().weapon).toMatchObject({ jamTicks: 48, heat: 12 });
    expect(run(sim, 47, hold)).toEqual([]);
    expect(sim.step(hold).events[0].type).toBe('shot');
    expect(sim.getSnapshot().weapon.heat).toBe(1);
  });

  it('keeps a jam through reload, field refit, bench refit, holster and redraw', () => {
    const sim = ratchet();
    run(sim, 33, hold);
    expect(sim.step(reload).events[0].type).toBe('reloadStart');
    expect(sim.equipFieldPart('rifle', 5, 'sawblade_sight').ok).toBe(true);
    run(sim, 18);
    sim.jumpToState('at-vise');
    sim.dockVise();
    sim.equipBenchPart('rifle', 1, 'bolt');
    sim.equipBenchPart('rifle', 1, 'ratchet');
    sim.undockVise();
    sim.step({ switchTo: 'revolver' });
    run(sim, 8);
    sim.step({ switchTo: 'rifle' });
    expect(sim.getSnapshot().weapon.jamTicks).toBe(19);
    run(sim, 17);
    expect(sim.step(press).events).toEqual([]);
    expect(sim.step().events[0].type).toBe('shot');
    expect(rifle(sim)).toEqual({ loaded: 5, reserve: 54 });
  });

  it('stores tool deadlines with the mounted part, including misses and rapid refits', () => {
    const sim = new GameSim();
    sim.step(alt);
    sim.equipFieldPart('rifle', 7, 'tow_hook');
    run(sim, 18);
    expect(sim.step(alt).events[0]).toMatchObject({ type: 'altFire', action: 'pull' });
    sim.equipFieldPart('rifle', 7, 'rusted_harpoon');
    run(sim, 18);
    expect(sim.step(alt).events).toEqual([]);
    expect(sim.getSnapshot().weapon.toolCooldowns).toEqual({ rusted_harpoon: 202, tow_hook: 161 });
    run(sim, 193);
    sim.step(alt);
    expect(run(sim, 8).at(-1)).toMatchObject({ type: 'altFire', action: 'impale', tick: 241 });
  });
});

describe('reload transactions and input priority', () => {
  it('seats exactly missing rounds on the 72nd tick, before a simultaneous switch', () => {
    const sim = new GameSim();
    sim.step(press);
    run(sim, 53);
    sim.step(press);
    sim.step(reload);
    run(sim, 71);
    expect(rifle(sim)).toEqual({ loaded: 16, reserve: 54 });
    const events = sim.step({ switchTo: 'revolver' }).events;
    expect(events.map(e => e.type)).toEqual(['reloadSeat', 'weaponSwitch']);
    expect(events[0]).toMatchObject({ rounds: 2, final: true });
    expect(rifle(sim)).toEqual({ loaded: 18, reserve: 52 });
    expect(pistol(sim)).toEqual({ loaded: 6, reserve: 24 });
  });

  it('cancels before the seat when firing, drawing or refitting and preserves every stored round', () => {
    for (const action of ['fire', 'draw', 'fit']) {
      const sim = new GameSim();
      sim.step(press);
      sim.step(reload);
      run(sim, 70);
      if (action === 'fit') sim.equipFieldPart('rifle', 6, 'scrap_brake');
      const events = sim.step(action === 'fire' ? press : action === 'draw' ? { switchTo: 'spear' } : {}).events;
      expect(events[0].type).toBe('reloadCancel');
      run(sim, 80);
      expect(rifle(sim)).toEqual({ loaded: action === 'fire' ? 16 : 17, reserve: 54 });
    }
  });

  it('allows a buffered gate shot on the first seat and preserves previously seated rounds', () => {
    const sim = selectPistol();
    for (let i = 0; i < 3; i++) {
      sim.step(press);
      run(sim, 20);
    }
    sim.step(reload);
    run(sim, 16);
    sim.step(press);
    run(sim, 6);
    expect(pistol(sim)).toEqual({ loaded: 3, reserve: 24 });
    const seat = sim.step().events;
    expect(seat.map(e => e.type)).toEqual(['reloadSeat', 'reloadCancel', 'shot']);
    expect(seat[0]).toMatchObject({ rounds: 1, final: false });
    expect(pistol(sim)).toEqual({ loaded: 3, reserve: 23 });
    sim.step(reload);
    run(sim, 48);
    sim.step({ switchTo: 'spear' });
    run(sim, 40);
    expect(pistol(sim)).toEqual({ loaded: 5, reserve: 21 });
  });

  it('drains both weapons without free ammo, repeats or autofill, and clicks only on a dry press', () => {
    for (const gun of ['rifle', 'revolver']) {
      const sim = gun === 'rifle' ? new GameSim() : selectPistol();
      const ammo = gun === 'rifle' ? rifle : pistol;
      const capacity = ammo(sim).loaded;
      const total = capacity + ammo(sim).reserve;
      for (let i = 0; i < total; i++) {
        if (!ammo(sim).loaded) {
          sim.step(reload);
          run(sim, gun === 'rifle' ? 72 : 144);
        }
        expect(sim.step(press).events.at(0)?.type).toBe('shot');
        expect(ammo(sim).loaded + ammo(sim).reserve).toBe(total - i - 1);
        run(sim, gun === 'rifle' ? 53 : 20);
      }
      expect(sim.step({ ...press, ...hold }).events.map(e => e.type)).toEqual(['dryClick']);
      expect(run(sim, 60, hold)).toEqual([]);
      expect(sim.step(reload).events).toEqual([]);
      expect(ammo(sim)).toEqual({ loaded: 0, reserve: 0 });
    }
  });

  it('buffers reload during draw and switch during an uninterruptible thrust', () => {
    const sim = selectPistol();
    sim.step(press);
    sim.step({ switchTo: 'rifle' });
    run(sim, 17);
    sim.step({ switchTo: 'revolver' });
    sim.step(reload);
    expect(run(sim, 8).at(-1)?.type).toBe('reloadStart');
    sim.step({ switchTo: 'spear' });
    run(sim, 11);
    sim.step(press);
    run(sim, 17);
    sim.step({ switchTo: 'rifle' });
    expect(run(sim, 8).at(-1)?.type).toBe('weaponSwitch');
  });
});

describe('spear and guard', () => {
  for (const ticks of [0, 1, 23, 24, 60]) {
    it(`resolves a ${ticks}-tick hold from the release edge`, () => {
      const sim = new GameSim();
      sim.jumpToState('close-to-table');
      sim.step({ switchTo: 'spear', lookPitch: Math.atan2(-0.56, 1.5) });
      run(sim, 11);
      expect(sim.step({ ads: true }).events.map(e => e.type)).toEqual(['spearGuard']);
      expect(sim.step({ ads: true }).events).toEqual([]);
      expect(sim.getSnapshot().weapon.guarding).toBe(true);
      if (ticks) run(sim, ticks, { ...hold, ads: true });
      const swing = sim.step({ primaryPressed: !ticks, primaryReleased: true, ads: true });
      expect(swing.events.map(e => e.type)).toEqual(['spearSwing']);
      const heavy = ticks >= 24;
      expect(sim.getSnapshot().weapon).toMatchObject({ guarding: false, cycleTicks: heavy ? 38 : 26 });
      expect(run(sim, 7)).toEqual([]);
      const events = sim.step().events;
      expect(events[0]).toMatchObject({ type: 'spearThrust', heavy, damage: heavy ? 68 : 32 });
      expect(events[1]).toMatchObject({ type: 'canHit', canId: 2, rust: true });
      run(sim, (heavy ? 38 : 26) - 9);
      expect(sim.getSnapshot().weapon.lockTicks).toBe(1);
      sim.step({ ads: true });
      expect(sim.getSnapshot().weapon.guarding).toBe(true);
    });
  }

  it('uses two parallel stove fork points, splitting direct damage only among victims hit', () => {
    const sim = new GameSim();
    sim.jumpToState('close-to-table');
    sim.equipFieldPart('spear', 2, 'stove_fork');
    sim.step({ switchTo: 'spear' });
    run(sim, 17);
    run(sim, 12);
    // Walk approximately half the gap between the center and right cans.
    run(sim, 7, { moveX: 1 });
    run(sim, 7);
    expect(sim.getSnapshot().player.position.x).toBeCloseTo(0.42);
    sim.step({ ...press, lookPitch: Math.atan2(-0.56, 1.5) });
    const hits = run(sim, 8).filter(e => e.type === 'canHit');
    expect(hits.map(e => [e.canId, e.damage, e.rust])).toEqual([[2, 16, false], [3, 16, false]]);
  });
});

describe('top-level state, inputs and presentation', () => {
  it('requires proximity and docking, enforces socket access and retains all field parts', () => {
    const sim = new GameSim();
    expect(sim.dockVise()).toBe(false);
    expect(sim.equipBenchPart('rifle', 1, 'ratchet')).toEqual({ ok: false, error: 'out-of-range' });
    expect(sim.equipFieldPart('rifle', 1, 'ratchet')).toEqual({ ok: false, error: 'wrong-mode' });
    sim.equipFieldPart('rifle', 6, 'scrap_brake');
    expect(sim.equipFieldPart('rifle', 7, 'tow_hook')).toEqual({ ok: false, error: 'busy' });
    run(sim, 17);
    expect(sim.getSnapshot().weapon.plan.partIds[5]).toBe('whistle_cap');
    expect(sim.step().events[0]).toMatchObject({ type: 'partSwapped', partId: 'scrap_brake' });
    sim.equipFieldPart('rifle', 7, 'tow_hook');
    run(sim, 18);
    sim.jumpToState('at-vise');
    expect(sim.equipBenchPart('rifle', 1, 'ratchet')).toEqual({ ok: false, error: 'not-docked' });
    expect(sim.dockVise()).toBe(true);
    const parts = sim.getSnapshot().weapon.plan.partIds.slice(2);
    expect(sim.equipBenchPart('rifle', 1, 'ratchet').ok).toBe(true);
    expect(sim.equipBenchPart('rifle', 2, 'split_chute').ok).toBe(true);
    expect(sim.equipBenchPart('rifle', 7, 'rusted_harpoon').ok).toBe(false);
    expect(sim.getSnapshot().weapon.plan.partIds).toEqual(['ratchet', 'split_chute', ...parts]);
    const events = sim.step({ ...press, moveZ: 1 }).events;
    expect(events.map(e => e.type)).toEqual(['partSwapped', 'partSwapped']);
    sim.undockVise();
    expect(sim.equipBenchPart('rifle', 1, 'bolt').ok).toBe(false);
  });

  it('honors ADS optics, stock speed, sprint restrictions and Stub Iron sprint fire', () => {
    const sim = new GameSim();
    const move = { sprint: true, moveZ: 1 };
    run(sim, 8, { ...move, ads: true });
    expect(sim.getSnapshot().weapon.zoom).toBe(3);
    expect(sim.getSnapshot().player.velocity.z).toBeCloseTo(-3.1);
    expect(sim.getSnapshot().player.sprinting).toBe(false);
    run(sim, 8, move);
    expect(sim.getSnapshot().player.sprinting).toBe(true);
    sim.step({ ...move, ...press });
    expect(sim.getSnapshot().player.sprinting).toBe(false);
    run(sim, 8, { ...move, ...hold });
    expect(sim.getSnapshot().player.velocity.z).toBeCloseTo(-4.1);
    sim.equipFieldPart('rifle', 5, 'sawblade_sight');
    run(sim, 18, { ads: true });
    expect(sim.getSnapshot().weapon).toMatchObject({ zoom: 1, plan: { guideDeg: 12, label: 'KILL THIS WAY' } });
    sim.step({ switchTo: 'revolver' });
    run(sim, 8, move);
    expect(sim.step({ ...move, ...press }).events.some(e => e.type === 'shot')).toBe(true);
    expect(sim.getSnapshot().player.sprinting).toBe(true);
    run(sim, 8, { ...move, ads: true });
    expect(sim.getSnapshot().player.sprinting).toBe(true);
    sim.step({ ...move, ...reload });
    expect(sim.getSnapshot().weapon.reloadTicks).toBeGreaterThan(0);
    expect(sim.getSnapshot().player.sprinting).toBe(true);
    run(sim, 16, { moveZ: 1, ads: true });
    expect(sim.getSnapshot().player.velocity.z).toBeCloseTo(-2.4);
  });

  it('blocks sprint throughout a box reload and resumes on the seat or cancel tick', () => {
    const sim = new GameSim();
    const move = { sprint: true, moveZ: 1 };
    sim.step(press);
    run(sim, 8, move);
    expect(sim.getSnapshot().player.sprinting).toBe(true);
    sim.step({ ...move, ...reload });
    expect(sim.getSnapshot().player.sprinting).toBe(false);
    run(sim, 71, move);
    expect(sim.getSnapshot().player.sprinting).toBe(false);
    expect(sim.step(move).events.some(e => e.type === 'reloadSeat')).toBe(true);
    expect(sim.getSnapshot().player.sprinting).toBe(true);
    sim.step(press);
    sim.step({ ...move, ...reload });
    expect(sim.getSnapshot().player.sprinting).toBe(false);
    expect(sim.step({ ...move, cancel: true }).events.some(e => e.type === 'reloadCancel')).toBe(true);
    expect(sim.getSnapshot().player.sprinting).toBe(true);
  });

  it('pauses on blur, clears pending inputs and charges and advances no clocks while paused', () => {
    const sim = new GameSim();
    sim.step(press);
    run(sim, 49);
    sim.step(press);
    sim.onBlur();
    const before = sim.getSnapshot();
    expect(run(sim, 300, { ...press, jumpHeld: true, moveZ: 1, lookYaw: 1 })).toEqual([]);
    expect(sim.getSnapshot()).toEqual(before);
    sim.setPaused(false);
    expect(run(sim, 8)).toEqual([]);
    expect(rifle(sim).loaded).toBe(17);
    sim.step({ switchTo: 'spear' });
    run(sim, 12);
    run(sim, 30, hold);
    sim.onBlur();
    sim.setPaused(false);
    expect(run(sim, 15)).toEqual([]);
    expect(sim.getSnapshot().weapon.charging).toBe(false);
  });

  it('clears buffered presses on cancel, switch and refit', () => {
    for (const action of ['cancel', 'switch', 'fit']) {
      const sim = new GameSim();
      sim.step(press);
      run(sim, 49);
      sim.step(press);
      if (action === 'fit') sim.equipFieldPart('rifle', 6, 'scrap_brake');
      sim.step({ cancel: action === 'cancel', switchTo: action === 'switch' ? 'revolver' : undefined });
      expect(run(sim, 60).filter(e => e.type === 'shot')).toEqual([]);
    }
  });

  it('replays identical inputs and returns detached snapshots with matching previous poses', () => {
    const a = new GameSim({ reducedShake: true });
    const b = new GameSim({ reducedShake: true });
    for (let i = 0; i < 240; i++) {
      const input = { moveX: Math.sin(i / 50), jumpHeld: i % 65 < 15, primaryPressed: i % 54 === 0 };
      const before = a.getSnapshot();
      expect(a.step(input)).toEqual(b.step(input));
      const after = a.getSnapshot();
      expect(after.player.previousPosition).toEqual(before.player.position);
      after.player.position.x = 999;
      after.range.cans[0].standing = false;
      after.weapon.ammo.rifle.loaded = 0;
    }
    expect(a.getSnapshot()).toEqual(b.getSnapshot());
    a.jumpToState('at-ramp');
    expect(a.getSnapshot().player.previousPosition).toEqual(a.getSnapshot().player.position);
    a.resetAll();
    expect(a.getSnapshot()).toEqual(new GameSim({ reducedShake: true }).getSnapshot());
  });
});

describe('context boundaries', () => {
  it('spends held actions on blur until released and accepts fresh edges', () => {
    const sim = ratchet();
    sim.step({ ...hold, jumpHeld: true });
    sim.onBlur();
    sim.setPaused(false);
    const events = run(sim, 65, { ...hold, jumpHeld: true });
    expect(events.map(e => e.type)).toEqual(['playerLand']);
    sim.step();
    expect(sim.step({ ...hold, jumpHeld: true }).events.map(e => e.type)).toEqual(['shot', 'playerJump']);
  });

  it('cancels held auto-fire and never replays a suppressed press', () => {
    const sim = ratchet();
    sim.step({ ...hold, cancel: true });
    expect(run(sim, 30, hold)).toEqual([]);
    expect(sim.step(press).events[0].type).toBe('shot');
  });

  it('keeps bench access tied to a real approach and the 2.4 m boundary', () => {
    const sim = new GameSim();
    run(sim, 30, { moveX: -1 });
    expect(sim.dockVise()).toBe(false);
    sim.step({ moveX: -1 });
    expect(sim.dockVise()).toBe(true);
    sim.jumpToState('firing-line');
    expect(sim.getSnapshot().docked).toBe(false);
    expect(sim.equipBenchPart('rifle', 1, 'ratchet').ok).toBe(false);
  });

  it('keeps the fitted brake from moving the shot origin and replaces an unfinished impulse', () => {
    const sim = new GameSim();
    sim.equipFieldPart('rifle', 6, 'scrap_brake');
    run(sim, 18);
    sim.jumpToState('at-vise');
    sim.dockVise();
    sim.equipBenchPart('rifle', 1, 'ratchet');
    sim.jumpToState('firing-line');
    const first = sim.step({ ...hold, lookPitch: Math.atan2(-0.56, 8) });
    const hit = first.events.find(e => e.type === 'canHit')!;
    expect(hit.point.y).toBeCloseTo(1.65 - 0.56 * 7.87 / 8, 6);
    run(sim, 3, hold);
    run(sim, 5);
    expect(sim.getSnapshot().player.position.z).toBeCloseTo(0.9, 3);
  });
});
