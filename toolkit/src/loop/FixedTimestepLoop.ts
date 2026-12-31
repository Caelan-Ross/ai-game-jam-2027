/**
 * Game-agnostic fixed-timestep simulation loop with interpolated rendering.
 * Works with any 2D or 3D browser renderer (Three.js, PixiJS, Phaser, Canvas2D, WebGPU).
 */
export interface FixedTimestepLoopOptions {
  /** Simulation ticks per second. Defaults to 60. */
  fixedHz?: number;
  /** Maximum frame delta (seconds) to prevent spiral-of-death after tab switches. Defaults to 0.1. */
  maxFrameDeltaSec?: number;
  /** Automatically pause when document becomes hidden. Defaults to true. */
  pauseOnHidden?: boolean;
  /** Called at a constant timestep `dt` (1 / fixedHz). */
  onFixedUpdate: (dt: number) => void;
  /** Called once per animation frame with interpolation factor `alpha` in [0, 1). */
  onRender: (alpha: number, frameDt: number) => void;
}

export class FixedTimestepLoop {
  private readonly fixedDt: number;
  private readonly maxFrameDelta: number;
  private readonly pauseOnHidden: boolean;
  private readonly onFixedUpdate: (dt: number) => void;
  private readonly onRender: (alpha: number, frameDt: number) => void;

  private rafId: number | null = null;
  private lastTimestampMs = 0;
  private accumulatorSec = 0;
  private running = false;
  private paused = false;
  private pausedByVisibility = false;

  constructor(options: FixedTimestepLoopOptions) {
    const hz = options.fixedHz ?? 60;
    if (!Number.isFinite(hz) || hz <= 0) {
      throw new RangeError('fixedHz must be finite and greater than 0');
    }
    this.fixedDt = 1 / hz;
    this.maxFrameDelta = options.maxFrameDeltaSec ?? 0.1;
    if (!Number.isFinite(this.maxFrameDelta) || this.maxFrameDelta <= 0) {
      throw new RangeError('maxFrameDeltaSec must be finite and greater than 0');
    }
    this.pauseOnHidden = options.pauseOnHidden ?? true;
    this.onFixedUpdate = options.onFixedUpdate;
    this.onRender = options.onRender;
  }

  get isRunning(): boolean {
    return this.running;
  }

  get isPaused(): boolean {
    return this.paused || this.pausedByVisibility;
  }

  get stepSeconds(): number {
    return this.fixedDt;
  }

  start(): void {
    if (this.running) return;
    this.running = true;
    this.accumulatorSec = 0;
    this.lastTimestampMs = performance.now();

    if (this.pauseOnHidden && typeof document !== 'undefined') {
      this.pausedByVisibility = Boolean(document.hidden);
      document.addEventListener('visibilitychange', this.handleVisibilityChange);
    } else {
      this.pausedByVisibility = false;
    }

    this.rafId = requestAnimationFrame(this.tick);
  }

  stop(): void {
    if (!this.running) return;
    this.running = false;
    this.pausedByVisibility = false;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', this.handleVisibilityChange);
    }
  }

  setPaused(paused: boolean): void {
    this.paused = paused;
    if (!paused) {
      this.lastTimestampMs = performance.now();
      this.accumulatorSec = 0;
    }
  }

  private readonly handleVisibilityChange = (): void => {
    if (typeof document === 'undefined') return;
    this.pausedByVisibility = document.hidden;
    if (!document.hidden) {
      this.lastTimestampMs = performance.now();
      this.accumulatorSec = 0;
    }
  };

  private readonly tick = (nowMs: number): void => {
    if (!this.running) return;
    this.rafId = requestAnimationFrame(this.tick);

    const rawDt = Math.max(0, (nowMs - this.lastTimestampMs) / 1000);
    this.lastTimestampMs = nowMs;
    const clampedDt = Math.min(rawDt, this.maxFrameDelta);

    if (!this.isPaused) {
      this.accumulatorSec += clampedDt;
      while (this.accumulatorSec >= this.fixedDt) {
        this.onFixedUpdate(this.fixedDt);
        this.accumulatorSec -= this.fixedDt;
      }
    }

    const alpha = this.accumulatorSec / this.fixedDt;
    this.onRender(alpha, this.isPaused ? 0 : clampedDt);
  };
}
