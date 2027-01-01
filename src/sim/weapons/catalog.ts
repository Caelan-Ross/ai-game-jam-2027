import type { WeaponId } from '../types';

export const FIELD_SWAP_TICKS = 18;

// Socket numbers are one-based on the weapon and in commands. Arrays are in socket order.
export const SOCKETS = {
  rifle: ['Receiver', 'Barrel', 'Feed', 'Stock', 'Sight', 'Muzzle', 'Auxiliary Rail'],
  revolver: ['Cylinder', 'Barrel', 'Handle / Grip'],
  spear: ['Handle', 'Tip'],
} as const;
export const BENCH_SOCKETS = { rifle: 2, revolver: 2, spear: 1 } as const;

function part<const W extends WeaponId, const S extends number, const P>(
  weapon: W, socket: S, name: string, stats: P,
) {
  return { weapon, socket, name, stats, mode: socket <= BENCH_SOCKETS[weapon] ? 'bench' : 'field' } as const;
}

export const PARTS = {
  bolt: part('rifle', 1, 'Bolt', {
    trigger: 'press', cycleTicks: 54, damage: 72, pitchDeg: 2, yawDeg: 0, heat: null,
  }),
  ratchet: part('rifle', 1, 'Ratchet Core', {
    trigger: 'hold', cycleTicks: 3, damage: 9, pitchDeg: 1.6, yawDeg: 0.6,
    heat: { warning: 10, jam: 12, ventTicks: 6, jamTicks: 48, idleTicks: 18 },
  }),
  welded_pipe: part('rifle', 2, 'Welded Pipe', { lanesDeg: [0], range: 50, settleTicks: 0 }),
  split_chute: part('rifle', 2, 'Split Chute', { lanesDeg: [-12, -6, 0, 6, 12], range: 26, settleTicks: 0 }),
  box_mag: part('rifle', 3, 'Box Mag', { capacity: 18, reloadTicks: 72, roundsPerSeat: 18 }),
  tubular_stock: part('rifle', 4, 'Tubular Stock', { fullAdsSpeed: true, retainBrake: true }),
  tube_sight: part('rifle', 5, 'Tube Sight', { zoom: 3, guideDeg: 0 }),
  sawblade_sight: part('rifle', 5, 'Sawblade Sight', { zoom: 1, guideDeg: 12, label: 'KILL THIS WAY' }),
  whistle_cap: part('rifle', 6, 'Whistle Cap', { alertRadius: 24, brakeDistance: 0, brakeTicks: 0 }),
  scrap_brake: part('rifle', 6, 'Scrap Brake', { alertRadius: 12, brakeDistance: 0.6, brakeTicks: 6 }),
  rusted_harpoon: part('rifle', 7, 'Rusted Harpoon', {
    action: 'impale', damage: 18, range: 16, resetTicks: 240, lockTicks: 0, travel: 0, separation: 0,
  }),
  tow_hook: part('rifle', 7, 'Tow Hook', {
    action: 'pull', damage: 0, range: 18, resetTicks: 180, lockTicks: 0, travel: 6, separation: 1.5,
  }),
  gate_six: part('revolver', 1, 'Gate Six', {
    trigger: 'press', cycleTicks: 21, damage: 36, pitchDeg: 3, yawDeg: 0, heat: null,
    capacity: 6, reloadTicks: 24, roundsPerSeat: 1,
  }),
  stub_iron: part('revolver', 2, 'Stub Iron', { range: 30, lanesDeg: [0], sprintFire: true, zoom: 1.5 }),
  rag_grip: part('revolver', 3, 'Rag Grip', { drawTicks: 9, alt: null }),
  knuckle_bow: part('revolver', 3, 'Knuckle Bow', {
    drawTicks: 18,
    alt: { action: 'shove', damage: 0, range: 1.5, resetTicks: 30, lockTicks: 30, travel: 2, separation: 0 },
  }),
  track_haft: part('spear', 1, 'Track Haft', {
    range: 2.4, contactTicks: 8, lightTicks: 26, heavyTicks: 38, chargeTicks: 24, lightDamage: 32, heavyDamage: 68,
  }),
  rusted_spike: part('spear', 2, 'Rusted Spike', { width: 0, rust: true }),
  stove_fork: part('spear', 2, 'Stove Fork', { width: 0.7, rust: false }),
} as const;
export type PartId = keyof typeof PARTS;
export const STARTERS = {
  rifle: ['bolt', 'welded_pipe', 'box_mag', 'tubular_stock', 'tube_sight', 'whistle_cap', 'rusted_harpoon'],
  revolver: ['gate_six', 'stub_iron', 'rag_grip'],
  spear: ['track_haft', 'rusted_spike'],
} as const satisfies Record<WeaponId, readonly PartId[]>;
