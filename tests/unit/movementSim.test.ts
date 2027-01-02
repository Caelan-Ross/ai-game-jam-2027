import { describe, expect, it } from 'vitest';
import { GameSim, MovementSim, PLATFORM, PLAYER_RADIUS, PRESETS, RANGE, STEEP_RAMP, TABLE, VISE, WALK_RAMP,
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
  it('rests without drift, accelerates in eight ticks, reverses and brakes', () => {
    const { step } = harness();
    expect(step({}, 500).position).toEqual(PRESETS['firing-line']);
    expect(step({ moveZ: 1 }, 7).velocity.z).toBeCloseTo(-4.1 * 7 / 8);
    expect(step({ moveZ: 1 }).velocity.z).toBeCloseTo(-4.1);
    expect(step({ moveZ: -1 }, 16).velocity.z).toBeCloseTo(4.1);
    expect(step({}, 8).velocity.z).toBeCloseTo(0);
  });

  it.each([
    [0, 1, 6.1], [1, 1, 6.1], [-1, 1, 6.1],
    [1, 0, 4.1], [0, -1, 4.1], [-1, -1, 4.1], [0, 0, 0],
  ])('allows sprint only with forward input and normalizes (%i, %i)', (moveX, moveZ, speed) => {
    const { step } = harness();
    const { velocity, sprinting } = step({ moveX, moveZ, sprint: true }, 8);
    expect(sprinting).toBe(moveZ > 0);
    expect(Math.hypot(velocity.x, velocity.z)).toBeCloseTo(speed);
  });

  it('uses a YXZ look basis and independent air control', () => {
    const { step } = harness();
    step({ jumpHeld: true, lookYaw: Math.PI / 2 });
    const body = step({ jumpHeld: true, moveZ: 1 });
    expect(body.velocity.x).toBeCloseTo(-4.1 / 8 * 0.22);
    expect(body.velocity.z).toBeCloseTo(0);
  });

  it('measures full jump height and apex, then lands once without auto-repeat', () => {
    const { step, events } = harness();
    const heights = Array.from({ length: 70 }, () => step({ jumpHeld: true }).position.y);
    const peak = Math.max(...heights);
    expect(peak).toBeCloseTo(0.95, 3);
    expect(heights.indexOf(peak) + 1).toBe(19);
    expect(heights[40]).toBe(0);
    expect(events.map(e => e.type)).toEqual(['playerJump', 'playerLand']);
  });

  it('keeps a one-frame tap and cuts upward velocity when released early', () => {
    const { step, events } = harness();
    step({ jumpPressed: true, jumpReleased: true });
    expect(step({}, 8).position.y).toBeCloseTo(0.19, 2);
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
      expect(body.previousPosition.z).toBeGreaterThan(PLATFORM.min.z - PLAYER_RADIUS);
      expect(body.position.z).toBeLessThanOrEqual(PLATFORM.min.z - PLAYER_RADIUS);
      step({}, delay - 1);
      step({ jumpPressed: true });
      expect(events.some(e => e.type === 'playerJump')).toBe(delay <= 6);
    });
  }

  it('sprints up the ramp and jumps from the platform without a seam landing', () => {
    const { step, events } = harness(PRESETS['at-ramp']);
    const sprint = { moveZ: 1, sprint: true };
    const top = step(sprint, 44);
    expect(top.position.z).toBeLessThan(PLATFORM.max.z);
    expect(top.position.y).toBe(PLATFORM.max.y);
    expect(top.grounded).toBe(true);
    const apex = step({ ...sprint, jumpHeld: true }, 19);
    expect(apex.position.y).toBeCloseTo(PLATFORM.max.y + 0.95, 3);
    expect(apex.position.z).toBeLessThan(PLATFORM.min.z - PLAYER_RADIUS);
    expect(step(sprint, 30).position.y).toBe(0);
    expect(events.filter(e => e.type !== 'playerStep').map(e => e.type)).toEqual(['playerJump', 'playerLand']);
  });

  it('descends the ramp without false landings and rejects steep faces and sides', () => {
    const down = harness({ x: 5.5, y: 1, z: -5 });
    expect(down.step({ moveZ: -1 }, 50).position.y).toBe(0);
    expect(down.events).toMatchObject([{ type:'playerStep', sprinting:false }, { type:'playerStep', sprinting:false }]);
    const steep = harness({ x: 8, y: 0, z: 0 });
    const end = steep.step({ moveZ: 1, sprint: true }, 100);
    expect(end.position.z).toBeCloseTo(STEEP_RAMP.max.z + PLAYER_RADIUS);
    expect(end.position.y).toBe(0);
    const side = harness({ x: 3, y: 0, z: -3.6 });
    expect(side.step({ moveX: 1 }, 60).position.x).toBeCloseTo(WALK_RAMP.min.x - PLAYER_RADIUS);
  });

  it('plants boots at the low point of each stride, without counting walls, airtime or weapon impulses', () => {
    const { body, step, events } = harness();
    for (let tick = 1; tick <= 120; tick++) {
      const state = step({ moveZ: 1, sprint: true });
      if (events.at(-1)?.tick === tick) expect(Math.cos(2 * state.walkPhase)).toBeLessThan(-0.9);
    }
    expect(events).toMatchObject(Array(5).fill({ type:'playerStep', sprinting:true }));
    const blocked = body.getSnapshot().walkPhase;
    expect(step({ moveZ: 1 }, 40).walkPhase).toBe(blocked);
    body.setImpulse(0, 2, 1);
    expect(step().walkPhase).toBe(blocked);
    expect(step({ jumpHeld: true, moveX: 1 }, 30).walkPhase).toBe(blocked);
    expect(events.slice(5).map(e => e.type)).toEqual(['playerJump']);
    step({}, 12);
    expect(events.slice(5).map(e => e.type)).toEqual(['playerJump', 'playerLand']);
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
    for (let i = 0; i < 72; i++) sim.step({ moveZ: -1 });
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
    const falling = step({ moveX: 1 }, 43);
    expect(falling.grounded).toBe(false);
    expect(falling.position.y).toBeGreaterThan(0.9);
    expect(step({}, 30).position.y).toBe(0);
  });
});
