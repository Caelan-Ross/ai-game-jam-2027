import type { Faction, Rig, Role, Strike } from './types';

interface Loadout {
  faction: Faction;
  rig: Rig;
  parts: readonly string[];
  hp: number;
  speed: number;
  strike: Strike;
}

// Only the removable hardware on this rig belongs in the drop list.
export const EnemyRegistry: Readonly<Record<Role, Loadout>> = {
  reel_hand: { faction: 'Pipe', rig: 'Light', parts: ['tow_hook'], hp: 108, speed: 3.2, strike: 'hook' },
  bell_runner: { faction: 'Pipe', rig: 'Light', parts: ['fan_wheel', 'scrap_bell'], hp: 96, speed: 4.1, strike: 'bell' },
  pipe_captain: { faction: 'Pipe', rig: 'Heavy', parts: ['slide_pole', 'crook_barb'], hp: 360, speed: 2.9, strike: 'pole' },
  sweeper: { faction: 'Flame', rig: 'Light', parts: ['flame_lance'], hp: 108, speed: 3.5, strike: 'lance' },
  fan_gunner: { faction: 'Flame', rig: 'Light', parts: ['sawblade_sight', 'split_chute'], hp: 120, speed: 3, strike: 'fan' },
  flame_captain: { faction: 'Flame', rig: 'Heavy', parts: ['split_chute', 'choke_cone', 'flame_lance'],
    hp: 396, speed: 2.6, strike: 'lance' },
  brakeman: { faction: 'Rail', rig: 'Light', parts: ['ticket_punch', 'slag_three'], hp: 132, speed: 3.1, strike: 'punch' },
  surveyor: { faction: 'Rail', rig: 'Light', parts: ['survey_barrel', 'spade_stock'], hp: 108, speed: 2.8, strike: 'survey' },
  rail_captain: { faction: 'Rail', rig: 'Heavy', parts: ['pile_driver', 'spade_stock', 'barrier_clamp'],
    hp: 432, speed: 2.4, strike: 'hammer' },
};

// All clocks are in 60 Hz rules ticks. Range and projectile speed are metres and m/s.
export const strikes = {
  hook:   { range: 18, speed: 22, damage: 6, tell: 42, active: 8, recover: 24, reload: 68 },
  bell:   { range: 12, speed: 30, damage: 6, tell: 30, active: 7, recover: 18, reload: 60 },
  pole:   { range: 3.8, speed: 0, damage: 20, tell: 54, active: 10, recover: 56, reload: 0 },
  barb:   { range: 2.2, speed: 0, damage: 8, tell: 36, active: 8, recover: 16, reload: 0 },
  lance:  { range: 6, speed: 0, damage: 4, tell: 42, active: 37, recover: 28, reload: 42 },
  fan:    { range: 26, speed: 32, damage: 5, tell: 36, active: 8, recover: 24, reload: 48 },
  choke:  { range: 26, speed: 36, damage: 12, tell: 54, active: 8, recover: 36, reload: 60 },
  punch:  { range: 45, speed: 40, damage: 14, tell: 42, active: 8, recover: 28, reload: 64 },
  survey: { range: 100, speed: 52, damage: 16, tell: 54, active: 8, recover: 28, reload: 64 },
  hammer: { range: 50, speed: 40, damage: 10, tell: 54, active: 88, recover: 36, reload: 56 },
} as const;

export function nextStrike(role: Role, cycle: number): Strike {
  if (role === 'pipe_captain' && cycle >= 2 && cycle % 2 === 0) return 'barb';
  if (role === 'flame_captain' && cycle >= 3 && cycle % 2 === 1) return 'choke';
  return EnemyRegistry[role].strike;
}
