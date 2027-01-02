import type { PartId, Burst, SocketStats } from './weapons/catalog';
import type { CombatCue } from './enemies/types';

export const FIXED_HZ = 60;
export const FIXED_DT = 1 / FIXED_HZ;
export const DEG = Math.PI / 180;
export const BUFFER_TICKS = 8;
export type Vec3 = { x: number; y: number; z: number };
export type WeaponId = 'rifle' | 'revolver' | 'spear';
export type Firearm = Exclude<WeaponId, 'spear'>;
export type Preset = 'firing-line' | 'at-vise' | 'at-ramp' | 'close-to-table' | 'at-bite-rail' | 'fan-line' | 'spear-line';
export type Fit = { weapon: WeaponId; socket: number; partId: PartId };
export type FitError = 'unknown-part' | 'wrong-socket' | 'wrong-mode' | 'not-docked'
  | 'out-of-range' | 'busy' | 'already-mounted' | 'invalid-loadout';
export type Result<T> = { ok: true; value: T } | { ok: false; error: FitError };

/**
 * One rules tick. Axes are right/forward, look deltas in radians (positive left/up,
 * YXZ camera, zero faces -Z). Supply held levels each tick and edges once.
 * A press without a held level is a tap, including press + release in one tick.
 */
export interface SimInput {
  moveX?: number;
  moveZ?: number;
  lookYaw?: number;
  lookPitch?: number;
  sprint?: boolean;
  ads?: boolean;
  jumpPressed?: boolean;
  jumpHeld?: boolean;
  jumpReleased?: boolean;
  primaryPressed?: boolean;
  primaryHeld?: boolean;
  primaryReleased?: boolean;
  reloadPressed?: boolean;
  altPressed?: boolean;
  altHeld?: boolean;
  switchTo?: WeaponId;
  cancel?: boolean;
  resetRange?: boolean;
}

export type Attack = {
  weapon: WeaponId;
  partIds: readonly PartId[];
  shotId: number;
  damage: number;
  range: number;
  yaw: number;
  pitch: number;
} & (
  | { type: 'shot'; weapon: Firearm; lanesDeg: readonly number[]; alertRadius: number;
      chokeBurst?: Burst; pierceExtra?: number; scorch?: boolean; interrupt?: boolean;
      audioCue?: SocketStats['rifle'][1]['audioCue']; traces?: Trace[] }
  | { type: 'altFire'; action: 'impale' | 'pull' | 'shove'; travel: number; separation: number }
  | { type: 'altFire'; action: 'flameCone'; coneDeg: number }
  | { type: 'spearThrust'; weapon: 'spear'; heavy: boolean; width: number; rust: boolean;
      pull?: SocketStats['spear'][2]['lightPull']; guardBreak?: boolean }
);

export type Trace = { start?: Vec3; end: Vec3; wall: boolean; flightTicks?: number };

type Kind<T extends string> = { [K in T]: { type: K } }[T];

export type SimEvent = { tick: number; source: 'player' | 'range' } & (
  | Attack
  | (Kind<'dryClick' | 'reloadStart' | 'reloadCancel'> & { weapon: Firearm })
  | { type: 'reloadSeat'; weapon: Firearm; rounds: number; final: boolean }
  | { type: 'weaponSwitch'; weapon: WeaponId; from: WeaponId }
  | ({ type: 'partSwapped' } & Fit)
  | (Kind<'ratchetVent' | 'ratchetJam'> & { weapon: 'rifle'; duration: number })
  | { type: 'guardHit'; canId: number; shotId: number; point: Vec3 }
  | { type: 'trayHooked'; trayId: number; shotId: number; point: Vec3 }
  | (Kind<'canHit' | 'canKnocked'> & { canId: number; shotId: number; weapon: WeaponId; contactTick?: number;
      partIds: readonly PartId[]; damage: number; rust: boolean; scorch: boolean; interrupted: boolean; guardBroken: boolean; point: Vec3; weakPoint: false })
  | { type: 'anchorChange'; state: 'clamped' | 'ripping' | 'released' | 'miss' }
  | { type: 'ammoPickup'; rounds: number; magnet: boolean; points: Vec3[] }
  | { type: 'pistolPickup'; box: number; rounds: number }
  | { type: 'pistolRestock'; box: number }
  | { type: 'cansReset'; automatic: boolean }
  | { type: 'combat'; cue: CombatCue }
  | { type: 'salvage'; partId: string }
  | Kind<'lootClatter' | 'respawn' | 'pitReset'>
  | { type: 'playerStep'; sprinting: boolean }
  | Kind<'playerJump' | 'playerLand' | 'spearSwing' | 'spearGuard'>
);

export function direction(yaw: number, pitch: number): Vec3 {
  return { x: -Math.sin(yaw) * Math.cos(pitch), y: Math.sin(pitch), z: -Math.cos(yaw) * Math.cos(pitch) };
}
