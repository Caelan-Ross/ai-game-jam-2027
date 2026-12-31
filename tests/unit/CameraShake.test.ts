import { describe, expect, it } from 'vitest';
import { CameraShake } from '@toolkit/camera/CameraShake';

const still = { x: 0, y: 0, z: 0, roll: 0, pitch: 0, yaw: 0, trauma: 0 };

describe('CameraShake', () => {
  it('clamps trauma and decays to an exact zero sample', () => {
    const shake = new CameraShake({ seed: 'decay', decayRate: 2 });
    expect(shake.update(0)).toEqual(still);
    shake.addTrauma(0.75);
    shake.addTrauma(0.5);
    expect(shake.update(0).trauma).toBe(1);
    expect(shake.update(0.125).trauma).toBe(0.75);
    expect(shake.update(0.5)).toEqual(still);
    shake.setTrauma(-1);
    shake.addTrauma(0.5);
    expect(shake.update(0).trauma).toBe(0.5);
    shake.reset();
    expect(shake.update(0)).toEqual(still);
  });

  it('replays time-varying noise for the same seed', () => {
    const sample = (seed: string) => {
      const shake = new CameraShake({ seed, decayRate: 0 });
      shake.setTrauma(1);
      return [shake.update(0.01), shake.update(0.02), shake.update(0.03)];
    };
    const sequence = sample('alpha');
    expect(sequence[0]).not.toEqual(sequence[1]);
    expect(sample('alpha')).toEqual(sequence);
    expect(sample('beta')).not.toEqual(sequence);
  });

  it('scales positional and rotational offsets by squared trauma within the configured limits', () => {
    const options = {
      seed: 'amplitude',
      decayRate: 0,
      maxOffset: { x: 2, y: 3, z: 0 },
      maxRotation: { roll: 0.1, pitch: 0, yaw: 0.2 },
    };
    const full = new CameraShake(options);
    const half = new CameraShake(options);
    full.setTrauma(1);
    half.setTrauma(0.5);
    const limits = { ...options.maxOffset, ...options.maxRotation };
    for (let i = 0; i < 10; i++) {
      const a = full.update(1 / 60);
      const b = half.update(1 / 60);
      for (const axis of Object.keys(limits) as (keyof typeof limits)[]) {
        expect(Math.abs(a[axis])).toBeLessThanOrEqual(limits[axis]);
        expect(b[axis]).toBeCloseTo(a[axis] / 4, 10);
      }
    }
  });
});
