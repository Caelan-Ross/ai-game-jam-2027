import type { Attack, Vec3 } from '../types';
import type { RifleShotPlan } from '../weapons/resolver';

export const ROLES = [
  'reel_hand', 'bell_runner', 'pipe_captain',
  'sweeper', 'fan_gunner', 'flame_captain',
  'brakeman', 'surveyor', 'rail_captain',
] as const;
export type Role = typeof ROLES[number];
export type Faction = 'Pipe' | 'Flame' | 'Rail';
export type Rig = 'Light' | 'Heavy';
export type Hostility = 'hostile' | 'skirmish' | 'passive';
export type Behavior = 'idle' | 'patrol' | 'investigate' | 'alert' | 'advance' | 'take_cover' | 'flank'
  | 'telegraph' | 'attack' | 'recover' | 'reload' | 'stagger' | 'pinned' | 'reeled' | 'shoved' | 'dead';
export type Status = 'rust' | 'scorch' | 'shear';
export type Strike = 'hook' | 'bell' | 'pole' | 'barb' | 'lance' | 'fan' | 'choke' | 'punch' | 'survey' | 'hammer';
export type Zone = 'head' | 'body' | 'weak' | 'guard';

// Local +Z points out of the mask. A yaw of zero looks back at the firing line.
// Positions are at the soles, head and exposed fastener positions are world-space.
export interface EnemyPose {
  id: number;
  role: Role;
  faction: Faction;
  rig: Rig;
  parts: readonly string[];
  position: Vec3;
  previousPosition: Vec3;
  yaw: number;
  state: Behavior;
  stateSince: number;
  stateUntil: number;
  targetId: number | null; // 0 = player
  lastSeen: Vec3 | null;
  memoryUntil: number;
  coverId: string | null;
  // Pose shared by the weapon pivot, hands and any fastener on the gun.
  carry?: { fold: number; yaw: number; lip: number; lift: number; reach: number };
  crouch: number; // vertical drop in metres, included in world-space colliders
  guard: boolean;
  guardBroken: boolean;
  hp: number;
  maxHp: number;
  weak: Vec3;
  head: Vec3;
  weakRadius: number;
  aim: Vec3 | null;
  strike: Strike;
  cycle: number;
  markedUntil: number;
  flashUntil: number;
  statuses: Partial<Record<Status, { until: number; next: number; source: number; partId: string }>>;
}
export interface CombatCue {
  kind: 'telegraph' | 'attack' | 'impact' | 'block' | 'break' | 'status' | 'death' | 'hurt' | 'pull' | 'impale' | 'interrupt';
  tick: number;
  actor: number;
  victim: number;
  point: Vec3;
  origin?: Vec3;
  faction?: Faction;
  strike?: Strike;
  role?: Role;
  amount?: number;
  zone?: Zone;
  critMultiplier?: number; // A barb can attach to a weak collider without scoring a critical hit.
  status?: Status;
  shotId?: number;
  flightTicks?: number;
}
export interface EnemyFrame {
  tick: number;
  enemies: EnemyPose[];
  projectiles: { id: number; position: Vec3; previousPosition: Vec3; origin: Vec3; strike: Strike; actor: number }[];
  cues: CombatCue[]; // only this tick
  mirror: 'left' | 'right' | null;
  rearTarget?: number;
  guides: Vec3[];
}
export interface CombatInput {
  tick: number;
  mode: Hostility;
  playerOutside?: boolean;
  position: Vec3;
  eye: Vec3;
  yaw: number;
  pitch: number;
  guarding: boolean;
  ads: RifleShotPlan | null;
  settledTicks: number;
  attack?: Attack;
}
