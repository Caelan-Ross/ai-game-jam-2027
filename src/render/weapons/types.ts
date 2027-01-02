import type * as T from 'three';
import type { SimSnapshot, WeaponId } from '../../sim';
import type { ScrapKit } from './frames';

export type DetailTier = '1x' | '2x' | '3x' | '10x';
export type SocketAnchorMap = Map<number, T.Object3D>;

export interface WeaponFrame {
  readonly tier: DetailTier;
  weapon: WeaponId;
  root: T.Group;
  sockets: SocketAnchorMap;
  adsEyeAnchor: T.Object3D;
  setDualWield(enabled: boolean): void;
  hammer?: T.Object3D;
}

export interface PartModelMeta {
  weapon: WeaponId;
  socket: number;
  origin: 'Pipe' | 'Flame' | 'Rail' | 'Salvage';
  triangleCount: number;
  localBounds: T.Box3;
}

export interface PartModelContext {
  id: string;
  kit: ScrapKit;
}

export interface PartAnimHooks {
  update?(state: SimSnapshot['weapon'], dt: number, reducedShake?: boolean): void;
  /** Working surfaces relative to the fixed receiver and cylinder socket. */
  chargingHandle?: T.Object3D;
  cylinder?: { yoke: T.Group; drum: T.Group };
  /** Temporary viewmodel offset applied after the ammo/cycle update. */
  rollCylinder?(radians: number): void;
  dispose?(): void;
}

export interface PartMounts {
  /** Sight axis in local coordinates, at the rear eye-relief datum. */
  adsEyeAnchor?: T.Object3D;
  adsFov?: number;
  /** Reflective face and its hinge, supplied by the optic alone. */
  rearMirror?: { face: T.Object3D; hinge: T.Group; atlas: T.Texture | null };
  frontCollar?: T.Object3D;
  /** Local identity at rest. Carries the existing tip socket during extension. */
  tipCarrier?: T.Object3D;
  muzzleTip?: T.Object3D;
  hooks?: PartAnimHooks;
}

export interface BuiltPartModel extends PartMounts {
  id: string;
  root: T.Group;
  meta: PartModelMeta;
  dispose(): void;
}

// A new factory only supplies its own hardware and mating interface. The
// registry computes bounds and cost once, before the model acquires children.
export type PartModelFactory = (context: PartModelContext) =>
  Pick<PartModelMeta, 'weapon' | 'socket' | 'origin'> & PartMounts;

export type RegisterPartModel = (id: string, builder: PartModelFactory) => void;

/** Groups registrations by weapon without coupling builders to the global registry. */
export type PartRegistrar = (socket: number, id: string, origin: PartModelMeta['origin'],
  draw: (kit: ScrapKit) => PartMounts | void) => void;
