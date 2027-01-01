import { describe, expect, it } from 'vitest';
import { GameSim, MovementSim, PLAYER_RADIUS, PRESETS, RANGE, STEEP_RAMP, TABLE, VISE, WALK_RAMP,
  type SimEvent, type SimInput, type Vec3 } from '../../src/sim';

function harness(start?: Vec3) {
  const body = new MovementSim(start);
  const events: SimEvent[] = [];
  let tick = 0;
  const step = (input: SimInput = {}, count = 1) => {
    for (let i = 0; i < count; i++) body.step(input, ++tick, events);
    return body.getSnapshot();
  };
  return { body, step, events };
}

describe('60 Hz capsule', () => {
  it('rests without drift, accelerates in five ticks, reverses and brakes', () => {
    const { step } = harness();
    expect(step({}, 500).position).toEqual(PRESETS['firing-line']);
    expect(step({ moveZ: 1 }, 5).velocity.z).toBeCloseTo(-5.2);
    expect(step({ moveZ: -1 }, 10).velocity.z).toBeCloseTo(5.2);
    expect(step({}, 5).velocity.z).toBeCloseTo(0);
    const { x, z } = step({ moveX: 1, moveZ: 1, sprint: true }, 5).velocity;
    expect(Math.hypot(x, z)).toBeCloseTo(7.8);
    expect(step({ moveZ: 1, sprint: true, ads: true }, 15).velocity.z).toBeCloseTo(-3.6);
  });

  it('uses a YXZ look basis and independent air control', () => {
    const { step } = harness();
    step({ jumpHeld: true, lookYaw: Math.PI / 2 });
    const body = step({ jumpHeld: true, moveZ: 1 });
    expect(body.velocity.x).toBeCloseTo(-5.2 / 5 * 0.35);
    expect(body.velocity.z).toBeCloseTo(0);
  });

  it('measures full jump height and apex, then lands once without auto-repeat', () => {
    const { step, events } = harness();
    const heights = Array.from({ length: 70 }, () => step({ jumpHeld: true }).position.y);
    const peak = Math.max(...heights);
    expect(peak).toBeCloseTo(1.25, 2);
    expect((heights.indexOf(peak) + 1) / 60).toBeCloseTo(0.36, 1);
    expect(heights[40]).toBe(0);
    expect(events.map(e => e.type)).toEqual(['playerJump', 'playerLand']);
  });

  it('keeps a one-frame tap and cuts upward velocity when released early', () => {
    const { step, events } = harness();
    step({ jumpPressed: true, jumpReleased: true });
    expect(step({}, 8).position.y).toBeCloseTo(0.25, 2);
    expect(events).toHaveLength(1);
    const { step: early } = harness();
    const v = early({ jumpHeld: true }, 3).velocity.y;
    expect(early({ jumpReleased: true }).velocity.y).toBeLessThan(v * 0.45);
  });

  for (const delay of [1, 5, 8, 9]) {
    it(`checks a tap ${delay} ticks before landing`, () => {
      const control = harness();
      for (let i = 0; i < 60; i++) control.step({ jumpHeld: i < 15 });
      const landing = control.events.find(e => e.type === 'playerLand')!.tick;
      const { step, events } = harness();
      for (let t = 1; t <= landing; t++) step({ jumpHeld: t <= 15, jumpPressed: t === landing - delay });
      const onLanding = events.filter(e => e.tick === landing).map(e => e.type);
      expect(onLanding).toEqual(delay <= 8 ? ['playerLand', 'playerJump'] : ['playerLand']);
    });
  }

  for (const delay of [1, 6, 7]) {
    it(`climbs the ramp, crosses the seam and tests coyote jump at +${delay}`, () => {
      const { body, step, events } = harness(PRESETS['at-ramp']);
      let peak = 0;
      for (let i = 0; i < 100 && body.grounded; i++) {
        const prior = body.position.y;
        const state = step({ moveZ: 1 });
        expect(state.position.y - prior).toBeLessThan(0.05);
        peak = Math.max(peak, state.position.y);
      }
      expect(peak).toBe(1);
      expect(body.grounded).toBe(false);
      expect(body.position.z).toBeLessThan(-6.5);
      step({}, delay - 1);
      step({ jumpPressed: true });
      expect(events.some(e => e.type === 'playerJump')).toBe(delay <= 6);
    });
  }

  it('descends the ramp without false landings and rejects steep faces and sides', () => {
    const down = harness({ x: 5.5, y: 1, z: -5 });
    expect(down.step({ moveZ: -1 }, 50).position.y).toBe(0);
    expect(down.events).toEqual([]);
    const steep = harness({ x: 8, y: 0, z: 0 });
    const end = steep.step({ moveZ: 1, sprint: true }, 100);
    expect(end.position.z).toBeCloseTo(STEEP_RAMP.max.z + PLAYER_RADIUS);
    expect(end.position.y).toBe(0);
    const side = harness({ x: 3, y: 0, z: -3.6 });
    expect(side.step({ moveX: 1 }, 60).position.x).toBeCloseTo(WALK_RAMP.min.x - PLAYER_RADIUS);
  });

  it('sweeps the table, vise and perimeter even with a huge external impulse', () => {
    const { body, step } = harness();
    expect(step({ moveZ: 1, sprint: true }, 120).position.z).toBeCloseTo(TABLE.max.z + PLAYER_RADIUS);
    body.setImpulse(0, 40, 1);
    expect(step().position.z).toBeCloseTo(RANGE.back - PLAYER_RADIUS);
    const vise = harness(PRESETS['at-vise']);
    expect(vise.step({ moveZ: 1 }, 60).position.z).toBeCloseTo(VISE.max.z + PLAYER_RADIUS);
    vise.body.displace(0, -20);
    expect(vise.body.position.z).toBeCloseTo(VISE.max.z + PLAYER_RADIUS);
  });

  it('sweeps the brake over six ticks and clips at the back wall', () => {
    const sim = new GameSim();
    sim.equipFieldPart('rifle', 6, 'scrap_brake');
    for (let i = 0; i < 18; i++) sim.step();
    for (let i = 1; i <= 7; i++) {
      sim.step({ primaryPressed: i === 1 });
      expect(sim.getSnapshot().player.position.z).toBeCloseTo(Math.min(i, 6) * 0.1);
    }
    for (let i = 0; i < 54; i++) sim.step({ moveZ: -1, sprint: true });
    sim.step({ primaryPressed: true });
    for (let i = 0; i < 6; i++) sim.step();
    expect(sim.getSnapshot().player.position.z).toBeCloseTo(6 - PLAYER_RADIUS);
  });
});

describe('contact regressions', () => {
  it('slides down the rejected wedge when descending onto it, even without horizontal input', () => {
    const { step } = harness({ x: 8, y: 1.1, z: -2.3 });
    const end = step({}, 50);
    expect(end.grounded).toBe(true);
    expect(end.position.y).toBe(0);
    expect(end.position.z).toBeCloseTo(STEEP_RAMP.max.z + PLAYER_RADIUS);
  });

  it('lands on the tabletop from above and steps off without snapping to the floor', () => {
    const { step, events } = harness({ x: 0, y: 1.2, z: -8 });
    expect(step({}, 15).position.y).toBe(TABLE.max.y);
    expect(events.map(e => e.type)).toEqual(['playerLand']);
    const falling = step({ moveX: 1, sprint: true }, 24);
    expect(falling.grounded).toBe(false);
    expect(falling.position.y).toBeGreaterThan(0.9);
    expect(step({}, 30).position.y).toBe(0);
  });
});
