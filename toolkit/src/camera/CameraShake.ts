import { createNoise2D } from 'simplex-noise';
import { clamp, Prng } from '../math/Prng';

export interface CameraShakeOptions {
  /** Trauma decay rate per second. Defaults to 1.5. */
  decayRate?: number;
  /** Frequency multiplier for smooth noise sampling. Defaults to 18. */
  frequency?: number;
  /** Max positional offset (pixels for 2D or world units for 3D). Defaults to { x: 1, y: 1, z: 0.5 }. */
  maxOffset?: { x: number; y: number; z?: number };
  /** Max rotational offset in radians. Defaults to { roll: 0.04, pitch: 0.03, yaw: 0.03 }. */
  maxRotation?: { roll: number; pitch?: number; yaw?: number };
  /** Optional seed for deterministic noise. */
  seed?: string;
}

export interface CameraShakeSample {
  x: number;
  y: number;
  z: number;
  roll: number;
  pitch: number;
  yaw: number;
  trauma: number;
}

/**
 * Renderer-agnostic trauma-based camera shake generator (works for both 2D & 3D cameras).
 * Uses squared trauma (`trauma^2`) with smooth 2D Simplex noise for organic feel.
 */
export class CameraShake {
  private readonly noise2D: ReturnType<typeof createNoise2D>;
  private readonly decayRate: number;
  private readonly frequency: number;
  private readonly maxOffsetX: number;
  private readonly maxOffsetY: number;
  private readonly maxOffsetZ: number;
  private readonly maxRoll: number;
  private readonly maxPitch: number;
  private readonly maxYaw: number;

  private trauma = 0;
  private time = 0;

  constructor(options: CameraShakeOptions = {}) {
    const prng = options.seed ? new Prng(options.seed) : null;
    this.noise2D = createNoise2D(prng ? () => prng.next() : undefined);
    this.decayRate = options.decayRate ?? 1.5;
    this.frequency = options.frequency ?? 18;
    this.maxOffsetX = options.maxOffset?.x ?? 1;
    this.maxOffsetY = options.maxOffset?.y ?? 1;
    this.maxOffsetZ = options.maxOffset?.z ?? 0.5;
    this.maxRoll = options.maxRotation?.roll ?? 0.04;
    this.maxPitch = options.maxRotation?.pitch ?? 0.03;
    this.maxYaw = options.maxRotation?.yaw ?? 0.03;
  }

  /** Adds trauma in [0, 1]. */
  addTrauma(amount: number): void {
    this.trauma = clamp(this.trauma + amount, 0, 1);
  }

  setTrauma(amount: number): void {
    this.trauma = clamp(amount, 0, 1);
  }

  reset(): void {
    this.trauma = 0;
  }

  /** Advances shake timer, decays trauma, and returns current offset sample. */
  update(dt: number): CameraShakeSample {
    this.time += dt * this.frequency;
    this.trauma = clamp(this.trauma - this.decayRate * dt, 0, 1);

    if (this.trauma <= 0) {
      return { x: 0, y: 0, z: 0, roll: 0, pitch: 0, yaw: 0, trauma: 0 };
    }

    const shake = this.trauma * this.trauma;
    return {
      x: this.maxOffsetX * shake * this.noise2D(1.1, this.time),
      y: this.maxOffsetY * shake * this.noise2D(2.3, this.time),
      z: this.maxOffsetZ * shake * this.noise2D(3.7, this.time),
      roll: this.maxRoll * shake * this.noise2D(5.1, this.time),
      pitch: this.maxPitch * shake * this.noise2D(7.3, this.time),
      yaw: this.maxYaw * shake * this.noise2D(11.7, this.time),
      trauma: this.trauma,
    };
  }
}
