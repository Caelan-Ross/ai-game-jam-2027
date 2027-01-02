import { BUFFER_TICKS, DEG, FIXED_DT, type SimEvent, type SimInput, type Vec3 } from '../types';

export const PLAYER_RADIUS = 0.38;
export const EYE_HEIGHT = 1.65;
const BRACE_TICKS = 22;
const BRACED_EYE = 1.355;
export const STANDING_HEIGHT = 1.8;
// Gravity also drives loose cans. Set the player's apex with launch speed alone.
export const GRAVITY = 2 * 1.25 / 0.36 ** 2;
export const JUMP_SPEED = Math.sqrt(2 * GRAVITY * 0.95);
const WALK_SPEED = 4.1;
const SPRINT_SPEED = 6.1;
const ADS_SPEED = 2.4;
const STOCK_ADS_SPEED = 3.1;
const ACCEL_TICKS = 8;
const AIR_CONTROL = 0.22;
export const WALK_RADIANS_PER_METRE = 2.08;
export const VISE_DISTANCE = 2.4;
export const RANGE = { left: -10, right: 10, back: 6, front: -14, floor: 0 } as const;
export interface Box { id: string; min: Vec3; max: Vec3 }
export interface Ramp extends Box { degrees: number }

function box(id: string, left: number, right: number, front: number, back: number, height: number): Box {
  return { id, min: { x: left, y: 0, z: front }, max: { x: right, y: height, z: back } };
}

function ramp(id: string, x: number, degrees: number): Ramp {
  // Both wedges rise toward -Z. max.z is the toe, min.z the crest.
  return { ...box(id, x - 1, x + 1, -2 - 1 / Math.tan(degrees * DEG), -2, 1), degrees };
}

export const BITE_RAIL = box('bite-rail', 1.2, 2.8, -1.3, -1.1, 1.05);
export const TABLE = box('table', -2.3, 2.3, -8.45, -7.55, 0.95);
export const VISE = box('vise', -4.1, -2.7, -2.2, -1.4, 0.95);
export const WALK_RAMP = ramp('ramp', 5.5, 25);
export const STEEP_RAMP = ramp('steep', 8, 55);
export const RAMPS = [WALK_RAMP, STEEP_RAMP];
export const PLATFORM = box('platform', WALK_RAMP.min.x, WALK_RAMP.max.x, -6.5, WALK_RAMP.min.z, 1);
export const WALLS = [
  box('left', RANGE.left - 0.2, RANGE.left, RANGE.front, RANGE.back, 4),
  box('right', RANGE.right, RANGE.right + 0.2, RANGE.front, RANGE.back, 4),
  box('front', RANGE.left, RANGE.right, RANGE.front - 0.2, RANGE.front, 4),
  box('back', RANGE.left, RANGE.right, RANGE.back, RANGE.back + 0.2, 4),
];
// The closed shed and the retaining bins occupy the perimeter only. Share
// these footprints with movement, projectile clipping and the rendered yard.
export const SHED = box('repair-shed', -10, -4.62, -14, -9.8, 3.6);
export const SCRAP_BINS = [
  box('west-scrap', -10, -7.14, -9.8, -6.3, 1.34),
  box('east-scrap', 4.75, 10, -14, -10.32, 1.61),
  box('south-scrap', 6.65, 10, 3.93, 6, 1.23),
];
export const SOLIDS = [TABLE, VISE, BITE_RAIL, PLATFORM, SHED, ...SCRAP_BINS, ...WALLS];
export interface MovementSpace {
  readonly solids: readonly Box[];
  readonly ramps: readonly Ramp[];
  readonly approaches: ReadonlyMap<Box, Ramp>;
}
const yard: MovementSpace = { solids: SOLIDS, ramps: RAMPS, approaches: new Map([[PLATFORM, WALK_RAMP]]) };
export const clamp = (v: number, low: number, high: number) => Math.max(low, Math.min(high, v));

export function nearVise(p: Vec3) {
  return Math.hypot(p.x - (VISE.min.x + VISE.max.x) / 2, p.z - (VISE.min.z + VISE.max.z) / 2) <= VISE_DISTANCE;
}

export function rampHeight(r: Ramp, z: number) {
  return clamp((r.max.z - z) / (r.max.z - r.min.z), 0, 1) * r.max.y;
}

function overlap(p: Vec3, b: Box) {
  return Math.hypot(p.x - clamp(p.x, b.min.x, b.max.x), p.z - clamp(p.z, b.min.z, b.max.z)) < PLAYER_RADIUS - 1e-9;
}

// Project onto the rounded rectangle of forbidden capsule centers. Substeps
// shorter than the radius keep the center outside the unexpanded rectangle.
function pushOut(p: Vec3, b: Box) {
  const dx = p.x - clamp(p.x, b.min.x, b.max.x);
  const dz = p.z - clamp(p.z, b.min.z, b.max.z);
  const distance = Math.hypot(dx, dz);
  if (distance >= PLAYER_RADIUS) return;
  if (distance === 0) {
    // A descending capsule can straddle the crest as a steep wedge widens.
    p.z = p.z - b.min.z < b.max.z - p.z ? b.min.z - PLAYER_RADIUS : b.max.z + PLAYER_RADIUS;
    return;
  }
  p.x += dx * (PLAYER_RADIUS / distance - 1);
  p.z += dz * (PLAYER_RADIUS / distance - 1);
}

// Only the part of a rejected wedge above the feet blocks horizontal motion.
// On descent this slice widens, sliding the capsule downhill without lifting it.
function rejectSteep(p: Vec3, r: Ramp) {
  if (p.y >= r.max.y || !overlap(p, r)) return;
  const z = r.max.z - (r.max.z - r.min.z) * Math.max(0, p.y) / r.max.y;
  pushOut(p, { ...r, max: { ...r.max, z } });
}

export interface MoveContext {
  ads?: boolean;
  fullAdsSpeed?: boolean;
  sprintFire?: boolean;
  blockSprint?: boolean;
  rooted?: boolean;
  deferImpulse?: boolean;
  /** Set while locked. Only the first contact establishes the swivel point. */
  clampDistance?: number;
  clampRail?: Box;
}

export class MovementSim {
  position: Vec3;
  previousPosition: Vec3;
  velocity: Vec3 = { x: 0, y: 0, z: 0 };
  grounded: boolean;
  yaw = 0;
  pitch = 0;
  sprinting = false;
  private walkPhase = 0;
  private braceTicks = 0;
  private railContact?: Vec3;
  private coyote = 0;
  private jumpBuffer = 0;
  private shortJump = false;
  private held = false;
  private suppressHeld = false;
  private impulse = { x: 0, z: 0, ticks: 0, forced: false };

  private get brace() {
    const t = this.braceTicks / BRACE_TICKS;
    return t*t*(3-2*t);
  }

  private eye() {
    return { ...this.position, y: this.position.y + EYE_HEIGHT - this.brace*(EYE_HEIGHT-BRACED_EYE) };
  }

  constructor(position: Vec3 = { x: 0, y: 0, z: 0 }, private readonly space: MovementSpace = yard) {
    this.position = { ...position };
    this.previousPosition = { ...position };
    this.grounded = position.y === this.support();
  }

  // Keep the stride through a doorway without carrying weapon impulses,
  // jump buffers, a clamp anchor or a reference to the other bay's player.
  continueStride(from: MovementSim) {
    this.previousPosition = { ...from.previousPosition };
    this.velocity = { ...from.velocity };
    this.walkPhase = from.walkPhase;
    this.sprinting = from.sprinting;
  }

  getSnapshot() {
    return {
      position: { ...this.position }, previousPosition: { ...this.previousPosition },
      velocity: { ...this.velocity }, grounded: this.grounded, sprinting: this.sprinting, walkPhase: this.walkPhase,
      yaw: this.yaw, pitch: this.pitch, coyoteTicks: this.coyote, jumpBufferTicks: this.jumpBuffer,
      eye: this.eye(), brace: this.brace, railContact: this.railContact && { ...this.railContact },
    };
  }

  clearInput() {
    this.suppressHeld ||= this.held;
    this.held = false;
    this.jumpBuffer = 0;
    this.sprinting = false;
  }

  setImpulse(x: number, z: number, ticks: number, forced = false) {
    if (ticks > 0 && (forced || !this.impulse.forced || !this.impulse.ticks)) {
      this.impulse = { x: x / ticks, z: z / ticks, ticks, forced };
    }
  }

  private support() {
    const p = this.position;
    let height: number = RANGE.floor;
    for (const b of this.space.solids) {
      const approach = this.space.approaches.get(b);
      if (approach && p.z > approach.min.z && (b === PLATFORM || overlap(p, approach))) continue;
      if (p.y >= b.max.y && overlap(p, b)) height = Math.max(height, b.max.y);
    }
    for (const r of this.space.ramps) {
      if (r.degrees <= 45 && overlap(p, r)) height = Math.max(height, rampHeight(r, p.z));
    }
    return height;
  }

  displace(x: number, z: number) {
    const count = Math.ceil(Math.hypot(x, z) / 0.15);
    const p = this.position;
    for (let i = 0; i < count; i++) {
      const oldZ = p.z;
      p.x += x / count;
      p.z += z / count;
      for (const b of this.space.solids) {
        if (p.y >= b.max.y) continue;
        // The platform's approach face is internal to the joined wedge.
        const approach = this.space.approaches.get(b);
        if (approach && oldZ >= approach.min.z && overlap(p, approach)
          && p.y >= rampHeight(approach, oldZ) - 1e-8) continue;
        pushOut(p, b);
      }
      for (const r of this.space.ramps) {
        if (p.y >= r.max.y || !overlap(p, r)) continue;
        if (r.degrees > 45) {
          rejectSteep(p, r);
        } else if (p.y < rampHeight(r, oldZ) - 1e-8) {
          pushOut(p, r); // side entry below the walkable surface
        }
      }
      if (this.grounded) {
        const height = this.support();
        if (p.y - height > 0.15) {
          this.grounded = false;
          this.coyote = 6;
        } else {
          p.y = height;
        }
      }
    }
  }

  private jump(tick: number, events: SimEvent[]) {
    this.velocity.y = JUMP_SPEED * (this.shortJump ? 0.45 : 1);
    this.coyote = this.jumpBuffer = 0;
    this.grounded = false;
    events.push({ type: 'playerJump', source: 'player', tick });
  }

  look(input: SimInput) {
    this.yaw += input.lookYaw ?? 0;
    this.pitch = clamp(this.pitch + (input.lookPitch ?? 0), -Math.PI * 0.49, Math.PI * 0.49);
  }

  step(input: SimInput, tick: number, events: SimEvent[], context: MoveContext = {}) {
    this.previousPosition = { ...this.position };
    this.look(input);
    if (!input.jumpHeld || input.jumpPressed) this.suppressHeld = false;
    if (context.rooted) this.impulse.ticks = 0;
    if (context.rooted || (this.impulse.forced && this.impulse.ticks)) {
      this.velocity.x = this.velocity.z = this.jumpBuffer = 0;
      this.suppressHeld ||= !!input.jumpHeld;
      input = {};
    }
    const held = !!input.jumpHeld && !input.jumpReleased && !this.suppressHeld;
    if (input.jumpPressed || (held && !this.held)) {
      this.jumpBuffer = BUFFER_TICKS + 1;
      this.shortJump = !held;
    }
    if ((this.held || input.jumpReleased) && !held && !this.shortJump) {
      if (this.velocity.y > 0) this.velocity.y *= 0.45;
      this.shortJump = true;
    }
    this.held = held;
    const x = input.moveX ?? 0;
    const z = input.moveZ ?? 0;
    const ads = context.ads ?? input.ads;
    this.sprinting = !!input.sprint && z > 0 && (!!context.sprintFire || (!ads && !context.blockSprint));
    const aimSpeed = context.fullAdsSpeed ? STOCK_ADS_SPEED : ADS_SPEED;
    const speed = this.sprinting ? SPRINT_SPEED : ads ? aimSpeed : WALK_SPEED;
    const scale = speed / Math.max(1, Math.hypot(x, z));
    const sin = Math.sin(this.yaw);
    const cos = Math.cos(this.yaw);
    const v = this.velocity;
    const dx = (x * cos - z * sin) * scale - v.x;
    const dz = (-z * cos - x * sin) * scale - v.z;
    const acceleration = speed / ACCEL_TICKS * (this.grounded ? 1 : AIR_CONTROL);
    const fraction = Math.min(1, acceleration / Math.hypot(dx, dz));
    v.x += dx * fraction;
    v.z += dz * fraction;
    if (this.jumpBuffer && (this.grounded || this.coyote > 0)) this.jump(tick, events);
    if (this.coyote) this.coyote--;
    this.displace(v.x * FIXED_DT, v.z * FIXED_DT);
    // Each low point of the viewmodel's cos(2 * phase) bob is one boot
    // contact. Count actual ground travel before recoil or a forced slide.
    if (this.grounded) {
      const p = this.position, previous = this.previousPosition;
      const step = Math.floor(this.walkPhase / Math.PI + 0.5);
      this.walkPhase += WALK_RADIANS_PER_METRE * Math.hypot(p.x - previous.x, p.z - previous.z);
      if (Math.floor(this.walkPhase / Math.PI + 0.5) !== step) {
        events.push({ type: 'playerStep', source: 'player', tick, sprinting: this.sprinting });
      }
    }
    if (!this.grounded) {
      const ground = this.support();
      const g = GRAVITY * (v.y < 0 ? 1.35 : 1);
      this.position.y += (v.y - g * FIXED_DT / 2) * FIXED_DT;
      v.y -= g * FIXED_DT;
      if (v.y < 0) {
        for (const r of this.space.ramps) if (r.degrees > 45) rejectSteep(this.position, r);
      }
      if (this.position.y <= ground && v.y <= 0) {
        this.position.y = ground;
        v.y = this.coyote = 0;
        this.grounded = true;
        this.walkPhase = 0;
        events.push({ type: 'playerLand', source: 'player', tick });
        if (this.jumpBuffer) this.jump(tick, events);
      }
    }
    if (this.jumpBuffer) this.jumpBuffer--;
    if (context.clampDistance !== undefined) {
      if (!this.railContact) {
        // The jaws reach the lip from the left of the bore. Leave room
        // for the teeth at either end, then keep this contact while aiming.
        const { min, max } = context.clampRail ?? BITE_RAIL;
        const side = cos > 0 ? 1 : -1;
        this.railContact = {
          x: clamp(this.position.x-sin*context.clampDistance-0.335*side, min.x+0.07, max.x-0.07),
          y: max.y, z: side > 0 ? max.z : min.z,
        };
      }
      this.braceTicks = Math.min(BRACE_TICKS, this.braceTicks+1);
    } else {
      this.railContact = undefined;
      this.braceTicks = Math.max(0, this.braceTicks-1);
    }
    // Resolve fire from the moved eye before this tick's backward kick.
    const eye = this.eye();
    if (!context.deferImpulse) this.applyImpulse();
    return eye;
  }

  applyImpulse() {
    if (this.impulse.ticks > 0) {
      const { x, z } = this.position;
      this.impulse.ticks--;
      this.displace(this.impulse.x, this.impulse.z);
      if (this.impulse.forced && Math.hypot(this.position.x - x - this.impulse.x,
        this.position.z - z - this.impulse.z) > 1e-7) this.impulse.ticks = 0;
    }
  }
}
