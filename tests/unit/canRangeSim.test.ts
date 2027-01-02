import { describe, expect, it } from 'vitest';
import { CAN_OFFSETS, EYE_HEIGHT, GameSim, STARTERS, TABLE, CanSim, direction, rayBox, rayCan, solidDistance,
  type Attack, type SimEvent } from '../../src/sim';

const eye = { x: 0, y: EYE_HEIGHT, z: 0 };
const pitch = Math.atan2(1.09 - eye.y, 8);
const bolt: Attack = {
  type: 'shot', weapon: 'rifle', partIds: STARTERS.rifle, shotId: 1,
  damage: 36, range: 50, yaw: 0, pitch, lanesDeg: [0], alertRadius: 24,
};

function sweep(autoResetEnabled = true) {
  const sim = new GameSim({ autoResetEnabled });
  sim.jumpToState('at-vise');
  expect(sim.dockVise()).toBe(true);
  expect(sim.equipBenchPart('rifle', 2, 'split_chute').ok).toBe(true);
  sim.jumpToState('firing-line');
  const { events } = sim.step({ lookPitch: pitch, primaryPressed: true });
  return { sim, events };
}

describe('shooting table', () => {
  it('seats five cans exactly and the first bolt only knocks down the center can', () => {
    const sim = new GameSim();
    const { events } = sim.step({ primaryPressed: true, lookPitch: pitch });
    const { range, weapon, player, hitStopTicks } = sim.getSnapshot();
    expect(range.cans.map(c => c.position)).toEqual(CAN_OFFSETS.map(x => ({ x, y: 0.95, z: -8 })));
    expect(range).toMatchObject({ knockedCount: 1, hitCount: 1, totalShots: 1, totalHits: 1, resetTimerTicks: 0 });
    expect(events.map(e => e.type)).toEqual(['shot', 'canHit', 'canKnocked']);
    expect(events[1]).toMatchObject({ shotId: 1, canId: 2, damage: 36, point: { x: 0 } });
    expect(player.pitch).toBe(pitch);
    expect(weapon.recoil.pitch).toBeGreaterThan(0);
    expect(hitStopTicks).toBe(2);
    for (let i = 0; i < 200; i++) sim.step();
    expect(sim.getSnapshot().range.cans[2]).toMatchObject({ standing: false, bounced: true, settled: true });
    expect(sim.getSnapshot().range.cans[2].position.z).toBeLessThan(-8);
  });

  it('sweeps all five in lane order, debits one round and divides damage', () => {
    const { sim, events } = sweep();
    const hits = events.filter(e => e.type === 'canHit');
    expect(hits.map(e => e.canId)).toEqual([0, 1, 2, 3, 4]);
    expect(hits.every(e => e.damage === 7.2 && e.shotId === 1)).toBe(true);
    const { range, weapon } = sim.getSnapshot();
    expect(weapon.ammo.rifle.loaded).toBe(17);
    expect(range).toMatchObject({ knockedCount: 5, hitCount: 5, totalShots: 1, totalHits: 5, resetTimerTicks: 120 });
  });

  it('waits 120 full ticks after the last knock, preserving lifetime counters', () => {
    const { sim } = sweep();
    for (let i = 0; i < 119; i++) sim.step();
    expect(sim.getSnapshot().range).toMatchObject({ knockedCount: 5, resetTimerTicks: 1 });
    expect(sim.step().events).toEqual([{ type: 'cansReset', tick: 121, automatic: true, source: 'range' }]);
    expect(sim.getSnapshot().range).toMatchObject({ knockedCount: 0, hitCount: 0, totalShots: 1, totalHits: 5 });
    expect(sim.getSnapshot().range.cans).toEqual(new CanSim().cans);
  });

  it('supports disabling the timer, T at any time and immediate command reset', () => {
    const { sim } = sweep(false);
    for (let i = 0; i < 200; i++) sim.step();
    expect(sim.getSnapshot().range.knockedCount).toBe(5);
    expect(sim.step({ resetRange: true }).events[0]).toMatchObject({ type: 'cansReset', automatic: false });
    expect(sim.getSnapshot().range.cans).toEqual(new CanSim().cans);
    sim.step({ primaryPressed: true });
    expect(sim.getSnapshot().range.knockedCount).toBe(5);
    sim.resetRange();
    expect(sim.getSnapshot().range.knockedCount).toBe(0);
    expect(sim.step().events.map(e => e.type)).toEqual(['cansReset']);
    expect(sim.step().events).toEqual([]);
  });

  it('aggregates duplicate lanes before damage and does not shoot fallen targets twice', () => {
    const range = new CanSim();
    const events: SimEvent[] = [];
    range.attack(eye, { ...bolt, lanesDeg: [0, 0] }, 1, events);
    range.attack(eye, bolt, 2, events);
    expect(events).toHaveLength(2);
    expect(events[0]).toMatchObject({ type: 'canHit', damage: 36 });
    expect(range.totalShots).toBe(2);
    expect(range.totalHits).toBe(1);
  });

  it('clips horizontal, vertical and parallel rays at cylinders, walls, ramps and the underside', () => {
    const range = new CanSim();
    const base = range.cans[2].position;
    expect(rayCan({ ...base, y: 2 }, { x: 0, y: -1, z: 0 }, base)).toBeCloseTo(0.75);
    expect(rayCan(eye, { x: 0, y: -1, z: 0 }, base)).toBe(Infinity);
    expect(rayCan(eye, direction(0, 0), base)).toBe(Infinity);
    expect(rayBox(eye, direction(0, pitch), TABLE)).toBeGreaterThan(rayCan(eye, direction(0, pitch), base));
    expect(solidDistance(eye, direction(0, 0))).toBeCloseTo(14);
    expect(solidDistance({ x: 5.5, y: 0.5, z: -1 }, direction(0, 0))).toBeCloseTo(2.072, 2);
    const below = { x: 0, y: 0.2, z: -7 };
    range.attack(below, { ...bolt, pitch: Math.atan2(0.89, 1) }, 1, []);
    range.attack({ x: 0, y: 1.09, z: 7 }, { ...bolt, pitch: 0 }, 2, []);
    range.attack(eye, { ...bolt, range: 6 }, 3, []);
    expect(range.knockedCount).toBe(0);
  });

  it('harpoon impales, applies rust and consumes cooldown even on a miss', () => {
    const sim = new GameSim();
    const events = sim.step({ altPressed: true, lookPitch: pitch }).events;
    expect(events[1]).toMatchObject({ type: 'canHit', canId: 2, damage: 9, rust: true });
    expect(sim.getSnapshot().range.cans[2].rust).toBe(true);
    expect(sim.step({ altPressed: true }).events).toEqual([]);
    for (let i = 1; i < 180; i++) sim.step();
    expect(sim.getSnapshot().range.cans[2]).toMatchObject({ damage: 21, rust: false, hitCount: 1 });
    sim.resetAll();
    sim.step({ altPressed: true });
    expect(sim.getSnapshot().weapon.toolCooldowns.rusted_harpoon).toBe(240);
    expect(sim.getSnapshot().range.knockedCount).toBe(0);
  });

  for (const [z, travel] of [[0, 6], [-5, 1.5], [-6.8, 0]]) {
    it(`caps hook travel from z=${z} at ${travel} m`, () => {
      const range = new CanSim();
      range.attack({ ...eye, z }, {
        ...bolt, type: 'altFire', action: 'pull', range: 18, damage: 0, travel: 6,
        separation: 1.5, pitch: Math.atan2(1.09 - EYE_HEIGHT, 8 + z),
      }, 1, []);
      const can = range.cans[2];
      expect(can.standing).toBe(false);
      for (let tick = 2; tick <= 100; tick++) range.step(tick, []);
      expect(can.position.z).toBeCloseTo(-8 + travel);
      expect(can.settled).toBe(true);
    });
  }

  it('shoves a close target and locks the right hand through tick 29', () => {
    const sim = new GameSim();
    sim.jumpToState('close-to-table');
    sim.equipFieldPart('revolver', 3, 'knuckle_bow');
    for (let i = 0; i < 18; i++) sim.step();
    sim.step({ switchTo: 'revolver' });
    expect(sim.getSnapshot().weapon.drawTicks).toBe(18);
    for (let i = 1; i < 18; i++) sim.step();
    const { events } = sim.step({ altPressed: true, lookPitch: Math.atan2(-0.56, 1.5) });
    expect(events[0]).toMatchObject({ type: 'altFire', action: 'shove' });
    expect(events[1]).toMatchObject({ type: 'canHit', canId: 2 });
    for (let i = 1; i < 30; i++) expect(sim.step({ primaryPressed: true }).events).toEqual([]);
    expect(sim.step().events[0].type).toBe('shot');
  });
});
