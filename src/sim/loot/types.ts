import type { Fit, Vec3 } from '../types';
export type Drop = {
  id: number;
  position: Vec3;
  previousPosition: Vec3;
  rotation: Vec3;
  velocity: Vec3;
  settled: boolean;
  bounces: number;
} & ({ kind: 'ammo'; rounds: number } | { kind: 'part'; partId: string });
export interface LootFrame {
  drops: Drop[];
  satchel: string[];
  roll: string[];
  kills: number;
  partsDropped: number;
  pity: number;
  focus: (Fit & { dropId: number; owned: boolean }) | null;
}
