import seedrandom from 'seedrandom';

/** General-purpose math utilities. */
export function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function inverseLerp(a: number, b: number, value: number): number {
  if (a === b) return 0;
  return (value - a) / (b - a);
}

export function remap(
  value: number,
  inMin: number,
  inMax: number,
  outMin: number,
  outMax: number,
): number {
  return lerp(outMin, outMax, inverseLerp(inMin, inMax, value));
}

/** Frame-rate independent exponential smoothing toward `target`. */
export function damp(current: number, target: number, lambda: number, dt: number): number {
  return lerp(current, target, 1 - Math.exp(-lambda * dt));
}

export function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp(inverseLerp(edge0, edge1, x), 0, 1);
  return t * t * (3 - 2 * t);
}

/** Deterministic seeded PRNG wrapper around `seedrandom`. */
export class Prng {
  private readonly rng: seedrandom.PRNG;

  constructor(seed: string) {
    this.rng = seedrandom(seed);
  }

  /** Uniform float in [0, 1). */
  next(): number {
    return this.rng();
  }

  /** Uniform float in [min, max). */
  range(min: number, max: number): number {
    return min + this.next() * (max - min);
  }

  /** Uniform integer in [min, max] inclusive. */
  intRange(min: number, max: number): number {
    const low = Math.ceil(min);
    const high = Math.floor(max);
    return Math.floor(this.next() * (high - low + 1)) + low;
  }

  chance(probability: number): boolean {
    return this.next() < probability;
  }

  pick<T>(items: readonly T[]): T {
    if (items.length === 0) {
      throw new RangeError('Cannot pick from an empty array');
    }
    return items[Math.floor(this.next() * items.length)]!;
  }

  weightedPick<T>(entries: readonly { item: T; weight: number }[]): T {
    if (entries.length === 0) {
      throw new RangeError('Cannot pick from an empty weighted list');
    }
    let total = 0;
    for (const entry of entries) {
      total += Math.max(0, entry.weight);
    }
    if (total <= 0) {
      return entries[0]!.item;
    }
    let threshold = this.next() * total;
    for (const entry of entries) {
      threshold -= Math.max(0, entry.weight);
      if (threshold <= 0) return entry.item;
    }
    return entries[entries.length - 1]!.item;
  }

  /** Returns a new Fisher-Yates shuffled copy of `items`. */
  shuffle<T>(items: readonly T[]): T[] {
    const copy = [...items];
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(this.next() * (i + 1));
      const tmp = copy[i]!;
      copy[i] = copy[j]!;
      copy[j] = tmp;
    }
    return copy;
  }
}
