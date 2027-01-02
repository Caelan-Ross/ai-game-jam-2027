/** Full precision at rest. During motion, make a change only after a run
 * of missed presentation deadlines. A shader compile or a single slow
 * frame should never permanently reduce the resolution. */
export class MotionResolution {
  private frames = 0;
  private missed = 0;
  private seconds = 0;
  private moving = 1;
  private applied = 1;
  private readonly floor: number;
  private readonly still: number;

  constructor(private readonly pixels: number, software: boolean, native: boolean) {
    this.still = !native && software ? Math.min(1, Math.sqrt(1280*720/pixels)) : 1;
    this.floor = native ? 1 : Math.min(1, Math.sqrt((software ? 512*288 : 1152*648)/pixels));
    // Software WebGL lacks a physical GPU. Start moving at a playable scale
    // rather than spending several seconds timing CPU rasterization.
    if (software) this.moving = this.floor;
  }

  get needsRefinement() { return this.applied !== this.still; }

  scale(dt: number, stationary: boolean) {
    if (stationary) {
      this.frames = this.missed = this.seconds = 0;
      return this.applied = this.still;
    }
    if (this.moving > this.floor && this.pixels > 1280*720 && dt > 0) {
      this.seconds += Math.min(dt, 0.06);
      if (dt > 0.021) this.missed++;
      if (++this.frames >= 18) {
        if (this.missed >= 4) {
          // Rasterization cost scales with pixel area. Reserve some time
          // for the native-size display pass and the browser compositor.
          const factor = Math.sqrt(0.0145*this.frames/this.seconds);
          this.moving = Math.max(this.floor, this.moving*Math.min(0.92,factor));
        }
        this.frames = this.missed = this.seconds = 0;
      }
    }
    return this.applied = this.moving;
  }
}
