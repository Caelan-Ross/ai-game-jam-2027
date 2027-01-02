import type { WeaponId } from '../types';
import type { PartId } from './registry';
export * from './registry';

export const STARTERS = {
  rifle: ['bolt', 'welded_pipe', 'box_mag', 'tubular_stock', 'tube_sight', 'whistle_cap', 'rusted_harpoon'],
  revolver: ['gate_six', 'stub_iron', 'rag_grip'],
  spear: ['track_haft', 'rusted_spike'],
} as const satisfies Record<WeaponId, readonly PartId[]>;
