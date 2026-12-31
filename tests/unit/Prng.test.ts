import { describe, expect, it, vi } from 'vitest';
import { clamp, damp, inverseLerp, lerp, Prng, remap, smoothstep } from '@toolkit/math/Prng';

describe('Prng', () => {
  it('replays a sequence from the same seed independently of other generators', () => {
    const sequence = (seed: string) => {
      const rng = new Prng(seed);
      return Array.from({ length: 16 }, () => rng.next());
    };
    const values = sequence('alpha');
    expect(values.every((value) => value >= 0 && value < 1)).toBe(true);
    expect(sequence('beta')).not.toEqual(values);
    expect(sequence('alpha')).toEqual(values);
  });

  it('uses half-open float bounds and both inclusive integer endpoints', () => {
    const rng = new Prng('bounds');
    const next = vi.spyOn(rng, 'next').mockReturnValue(0);
    expect(rng.range(-4, 4)).toBe(-4);
    expect(rng.intRange(-2.5, 3.5)).toBe(-2);
    next.mockReturnValue(1 - Number.EPSILON);
    expect(rng.range(-4, 4)).toBeLessThan(4);
    expect(rng.intRange(-2.5, 3.5)).toBe(3);
    expect(rng.intRange(5, 5)).toBe(5);
  });

  it('uses a strict probability threshold and indexes a nonempty list', () => {
    const rng = new Prng('threshold');
    vi.spyOn(rng, 'next').mockReturnValue(0.5);
    expect(rng.chance(0.5)).toBe(false);
    expect(rng.chance(0.51)).toBe(true);
    expect(rng.pick(['a', 'b'])).toBe('b');
    expect(() => rng.pick([])).toThrow(RangeError);
    expect(() => rng.weightedPick([])).toThrow(RangeError);
  });

  it('weights choices proportionally and falls back to the first item without positive weights', () => {
    const rng = new Prng('weights');
    const entries = [
      { item: 'a', weight: -2 },
      { item: 'b', weight: 1 },
      { item: 'c', weight: 3 },
    ];
    vi.spyOn(rng, 'next').mockReturnValueOnce(0.24).mockReturnValueOnce(0.26);
    expect(rng.weightedPick(entries)).toBe('b');
    expect(rng.weightedPick(entries)).toBe('c');
    expect(rng.weightedPick(entries.slice(0, 1))).toBe('a');
  });

  it('shuffles a copy deterministically while preserving duplicates', () => {
    const input = Object.freeze([1, 2, 2, 3, 4]);
    const result = new Prng('copy').shuffle(input);
    expect(result).not.toBe(input);
    expect(result).not.toEqual(input);
    expect(result).toEqual(new Prng('copy').shuffle(input));
    expect(result.sort()).toEqual(input);
  });
});

describe('math helpers', () => {
  it('interpolates and remaps including reversed and degenerate ranges', () => {
    expect(lerp(4, 8, 0.25)).toBe(5);
    expect(inverseLerp(8, 4, 5)).toBe(0.75);
    expect(inverseLerp(3, 3, 5)).toBe(0);
    expect(remap(5, 4, 8, 20, 0)).toBe(15);
  });

  it('clamps outside the interval and smooths within it', () => {
    expect([-1, 1, 3].map((x) => clamp(x, 0, 2))).toEqual([0, 1, 2]);
    expect([-1, 1, 5].map((x) => smoothstep(0, 4, x))).toEqual([0, 0.15625, 1]);
  });

  it('produces the same damping over equal elapsed time', () => {
    const half = damp(0, 10, 2, 0.5);
    expect(half).toBeCloseTo(10 * (1 - Math.exp(-1)));
    expect(damp(half, 10, 2, 0.5)).toBeCloseTo(damp(0, 10, 2, 1));
  });
});
