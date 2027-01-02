import { describe, expect, it } from 'vitest';
import { BITE_RAIL, CAN_HEIGHT, CanSim, DEG, GameSim, TABLE, type Attack, type SimInput } from '../../src/sim';

const centre = TABLE.max.y + CAN_HEIGHT / 2;
const towardCan = Math.atan2(centre - 1.65, 1.5);
const jab: Extract<Attack, { type: 'spearThrust' }> = {
  type: 'spearThrust', weapon: 'spear', partIds: ['track_haft','rusted_spike'], shotId: 1,
  damage: 16, range: 3.6, yaw: 0, pitch: towardCan, heavy: false, width: 0, rust: true,
};

function run(sim: GameSim, ticks: number, input: SimInput = {}) {
  return Array.from({ length: ticks }, () => sim.step(input).events).flat();
}

function close() {
  const sim = new GameSim();
  sim.jumpToState('close-to-table');
  sim.step({ switchTo: 'spear' });
  run(sim, 12);
  return sim;
}

describe('spear contact volume', () => {
  it.each([-18, -12, 12, 18])('launches a standing can at a %d° yaw error without double damage', angle => {
    const sim = close();
    sim.step({ primaryPressed: true, lookYaw: angle * DEG, lookPitch: towardCan });
    const events = run(sim, 12);
    expect(events.filter(e => e.type === 'canHit')).toHaveLength(1);
    const struck = sim.getSnapshot().range.cans.find(can => !can.standing)!;
    expect(struck).toMatchObject({ damage: 16, hitCount: 1 });
    expect(struck.position.y).toBeGreaterThan(TABLE.max.y);
    expect(struck.position.z).toBeLessThan(-8);
  });

  it('sweeps a rapid turn over six samples, keeps the one contact beat and splits damage once', () => {
    const sim = close();
    sim.step({ primaryPressed: true, lookYaw: 1.32, lookPitch: towardCan });
    run(sim, 5);
    sim.step({ lookYaw: -2.64 });
    const events = run(sim, 20);
    expect(events.filter(e => e.type === 'spearThrust')).toHaveLength(1);
    const hits = events.filter(e => e.type === 'canHit');
    expect(hits.map(e => e.canId)).toEqual([0,1,2,3]);
    expect(hits.every(e => e.shotId === 1)).toBe(true);
    expect(hits.reduce((sum, hit) => sum + hit.damage, 0)).toBe(16);
    expect(sim.getSnapshot().range.totalShots).toBe(1);
  });

  it('catches an early glancing jab that has already left the target at contact', () => {
    const sim = close();
    sim.step({ primaryPressed: true, lookPitch: towardCan });
    run(sim, 3);
    const hits = run(sim, 5, { lookPitch: 0.68 }).filter(e => e.type === 'canHit');
    expect(hits.map(e => e.canId)).toEqual([2]);
  });

  it('forgives vertical pitch, respects the angular limit and rejects cover and rear contacts', () => {
    for (const [angle, expected] of [[22,1],[36,0],[180,0]]) {
      const range = new CanSim();
      range.attack({ x: 0, y: 1.65, z: -6.5 }, { ...jab, pitch: towardCan + angle*DEG }, 1, []);
      expect(range.hitCount).toBe(expected);
    }
    const range = new CanSim();
    range.cans[2].position = { x: 1.7, y: 0.4, z: BITE_RAIL.min.z - 0.6 };
    range.attack({ x: 1.7, y: 0.55, z: 0 }, { ...jab, pitch: 0 }, 1, []);
    expect(range.hitCount).toBe(0);
  });

  it('rings a guard once on a tap, then breaks it and launches immediately on a charge', () => {
    const sim = close();
    sim.step({ primaryPressed: true, lookYaw: -Math.atan2(1.7, 1.5), lookPitch: -0.23 });
    const clang = run(sim, 26);
    expect(clang.filter(e => e.type === 'guardHit')).toMatchObject([{ canId: 4, shotId: 1 }]);
    expect(sim.getSnapshot().range.knockedCount).toBe(0);
    run(sim, 24, { primaryHeld: true });
    sim.step({ primaryReleased: true });
    const hits = run(sim, 10);
    expect(hits.find(e => e.type === 'canHit')).toMatchObject({ canId: 4, guardBroken: true });
    expect(sim.getSnapshot().range.cans[4].position.y).toBeGreaterThan(TABLE.max.y);
  });
});
