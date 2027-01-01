import { builtins } from './builtins';
import type { WeaponId } from '../types';

export const FIELD_SWAP_TICKS = 18;

// Socket numbers are one-based on the weapon and in commands. Arrays are in socket order.
export const SOCKETS = {
  rifle: ['Receiver', 'Barrel', 'Feed', 'Stock', 'Sight', 'Muzzle', 'Auxiliary Rail'],
  revolver: ['Cylinder', 'Barrel', 'Handle / Grip'],
  spear: ['Handle', 'Tip'],
} as const;
export const BENCH_SOCKETS = { rifle: 2, revolver: 2, spear: 1 } as const;

export type PartId = string;
export type PartMode = 'bench' | 'field';
export type Heat = { warning: number; jam: number; ventTicks: number; jamTicks: number; idleTicks: number };
export type Travel = { distance: number; ticks: number };
export type Burst = { splitRange: number; fallbackLanesDeg: readonly number[] };
type Action = {
  range: number; damage: number; resetTicks: number; lockTicks: number; travel: number; separation: number;
};
export type Flame = {
  action: 'flameCone'; range: number; coneDeg: number; damage: number;
  tickInterval: number; maxFuel: number; regenTicks: number;
};
export type Clamp = {
  action: 'barrierClamp'; maxDistance: number; recoilScale: number; pivotHalfDeg: number; ripTicks: number;
};
type Trigger = {
  trigger: 'press' | 'hold'; cycleTicks: number; damage: number; pitchDeg: number; yawDeg: number;
  audioCue?: 'boltShot' | 'ratchetShot' | 'pileShot' | 'gate_six' | 'fan_wheel' | 'slag_three' | 'flash_drum';
};
type Barrel = { range: number; lanesDeg: readonly number[]; settleTicks: number; unsettledRange?: number };
type Feed = { capacity: number; reloadTicks: number; roundsPerSeat: number };
type GripAction = (Action & { action: 'shove' }) | { action: 'palmBrake'; recoilScale: number; extraCycleTicks: number }
  | (Travel & { action: 'ripcordSidestep'; lockTicks: number; resetTicks: number });

export interface SocketStats {
  rifle: {
    1: Trigger & { heat: Heat | null };
    2: Barrel;
    3: Feed & { manualReload: boolean; magnetPickup?: { radius: number; minSpeed: number } };
    4: { fullAdsSpeed: boolean; retainBrake: boolean; plantOnGroundedAds?: { pierceExtra: number; lockMovement: boolean };
      sprintAdsSlide?: Travel & { resetTicks: number } };
    5: { zoom: number; guideDeg: number; label?: string; markTargetTicks?: { holdTicks: number; durationTicks: number };
      rearMirrorRange?: number };
    6: { alertRadius: number; brakeDistance: number; brakeTicks: number; chokeBurst?: Burst };
    7: (Action & { action: 'pull' | 'impale' }) | Flame | Clamp;
  };
  revolver: {
    1: Trigger & Feed & { reservePerRound: number; scorch?: boolean; cancelLosesUnseated?: boolean };
    2: Barrel & { sprintFire: boolean; zoom: number; interruptWindupRange?: number };
    3: { drawTicks: number; alt: GripAction | null };
  };
  spear: {
    1: { range: number; heavyRange?: number; contactTicks: number; lightTicks: number; heavyTicks: number;
      chargeTicks: number; lightDamage: number; heavyDamage: number; heavyLunge?: Travel;
      heavyRoot?: boolean; heavyRecoilBack?: Travel };
    2: { width: number; rust: boolean; lightPull?: Travel & { separation: number }; heavyGuardBreak?: { extraRecoveryTicks: number } };
  };
}

// Discriminate on both keys so a barrel cannot accidentally supply feed stats.
type Slot = { [W in WeaponId]: { [S in keyof SocketStats[W]]: {
  weapon: W; socket: S; stats: SocketStats[W][S];
} }[keyof SocketStats[W]] }[WeaponId];
export type PartDefinition = Slot & {
  id: PartId; name: string; origin: 'Pipe' | 'Rail' | 'Flame' | 'Salvage'; tier: 'S' | 'C'; summary: string;
  mode?: PartMode; override?: boolean;
};
export type Part = Readonly<PartDefinition & { mode: PartMode }>;
type Filter = { weapon?: WeaponId; socket?: number; mode?: PartMode };

function freeze<T>(value: T): T {
  if (value && typeof value === 'object') {
    for (const child of Object.values(value)) freeze(child);
    Object.freeze(value);
  }
  return value;
}

export function createPartRegistry() {
  const parts: Record<string, Part> = Object.create(null);
  let revision = 0;
  function registerPart(def: PartDefinition) {
    const { id, weapon, socket, override, ...data } = def;
    if (!id || !Object.hasOwn(SOCKETS, weapon) || !Number.isInteger(socket) ||
      socket < 1 || socket > SOCKETS[weapon].length) throw new Error('Invalid part socket: ' + id);
    if (parts[id] && !override) throw new Error('Duplicate part: ' + id);
    const mode = socket <= BENCH_SOCKETS[weapon] ? 'bench' : 'field';
    const part = freeze({ ...structuredClone(data), weapon, socket, id, mode }) as Part;
    parts[id] = part;
    revision++;
    return part;
  }
  function unregisterPart(id: string) {
    if (!parts[id]) return false;
    delete parts[id];
    revision++;
    return true;
  }
  function listParts({ weapon, socket, mode }: Filter = {}) {
    return Object.values(parts).filter(p => (!weapon || p.weapon === weapon)
      && (socket === undefined || p.socket === socket) && (!mode || p.mode === mode));
  }
  return {
    PARTS: parts as Readonly<Record<string, Part>>, registerPart, unregisterPart, listParts,
    getPart: (id: string): Part | undefined => parts[id], hasPart: (id: string) => Object.hasOwn(parts, id),
    catalogRevision: () => revision,
  };
}

export const { PARTS, registerPart, unregisterPart, listParts, getPart, hasPart, catalogRevision } = createPartRegistry();
builtins.forEach(registerPart);
