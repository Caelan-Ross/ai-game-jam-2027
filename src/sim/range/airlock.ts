import { PLATFORM, PLAYER_RADIUS, RAMPS, SOLIDS, WALK_RAMP, type Box, type MovementSpace } from '../movement/movementSim';
import type { Vec3 } from '../types';
import { CATWALK, CATWALK_RAMP, PIT_SOLIDS, slab } from './annexGeometry';

export const OUTER = slab('outer', 10, 10.2, 0, 2, 4);
export const INNER = slab('inner', 17.7, 18, 3, 5.6, 6);
export const AIRLOCK_WALLS = [
  slab('lock-north', 10, 15.2, -0.22, 0, 3.3),
  slab('lock-baffle', 10, 12.3, 2, 2.22, 3.3),
  slab('lock-inside', 12.08, 12.3, 2, 5.82, 3.3),
  slab('lock-south', 12.3, 18, 5.6, 5.82, 3.3),
  slab('lock-outside', 15, 15.2, 0, 3, 3.3),
  slab('lock-elbow', 15, 18, 2.78, 3, 3.3),
];
const joined = [
  ...SOLIDS.filter(b => b.id !== 'right'),
  slab('right-north', 10, 10.2, -14, 0, 4),
  slab('right-south', 10, 10.2, 2, 6, 4),
  ...AIRLOCK_WALLS, ...PIT_SOLIDS,
];
const closed = [...joined, OUTER, INNER];
const fromRange = [...joined, INNER], fromPit = [...joined, OUTER];
export const inPassage = ({ x }: Vec3) => x > 10 && x < 18;
type Door = 'outer' | 'inner';
const maxTravel = 32;

function distance(p: Vec3, box: Box) {
  return Math.hypot(Math.max(0, box.min.x - p.x, p.x - box.max.x),
    Math.max(0, box.min.z - p.z, p.z - box.max.z));
}

// Both landing doors are physical colliders. The blind elbow is the hand-off
// between two isolated simulations. Never lower steel onto the player's capsule.
export class Airlock implements MovementSpace {
  readonly ramps = [...RAMPS, CATWALK_RAMP];
  readonly approaches = new Map([[PLATFORM, WALK_RAMP], [CATWALK, CATWALK_RAMP]]);
  private travel = { outer: 0, inner: 0 };
  private requested: Door | null = null;

  get solids() {
    return this.travel.outer === maxTravel ? fromRange : this.travel.inner === maxTravel ? fromPit : closed;
  }

  // A sprint can reach the bend faster than the shutter closes. Keep the
  // departure yard rendered until its last slat seals the view behind us.
  crossed(p: Vec3, fromPit: boolean) {
    return (p.x >= 13.65) !== fromPit && this.travel[fromPit ? 'inner' : 'outer'] === 0;
  }

  private near(p: Vec3): Door | null {
    if (distance(p, OUTER) <= 1.9 && p.z >= -0.1 && p.z <= 2.1) return 'outer';
    if (distance(p, INNER) <= 1.9 && p.z >= 2.9 && p.z <= 5.7) return 'inner';
    return null;
  }

  toggle(p: Vec3) {
    const door = this.near(p);
    if (!door) return false;
    this.requested = this.requested === door ? null : door;
    return true;
  }

  close() {
    this.travel.outer = this.travel.inner = 0;
    this.requested = null;
  }

  step(p: Vec3) {
    if (this.requested && distance(p, this.requested === 'outer' ? OUTER : INNER) > 2.25) this.requested = null;
    let moved = false;
    for (const door of ['outer', 'inner'] as const) {
      const other = door === 'outer' ? 'inner' : 'outer';
      const before = this.travel[door];
      if (this.requested === door && this.travel[other] === 0) this.travel[door] = Math.min(maxTravel, before + 1);
      else {
        const clearance = distance(p, door === 'outer' ? OUTER : INNER);
        if (clearance > PLAYER_RADIUS + 0.015) {
          const rate = inPassage(p) && clearance > 2.25 ? 2 : 1;
          this.travel[door] = Math.max(0, before - rate);
        }
      }
      moved ||= this.travel[door] !== before;
    }
    return moved;
  }

  snapshot(p: Vec3) {
    const near = this.near(p);
    return {
      near, opening: !!near && near === this.requested, passage: inPassage(p),
      outer: this.travel.outer / maxTravel, inner: this.travel.inner / maxTravel,
    };
  }
}
