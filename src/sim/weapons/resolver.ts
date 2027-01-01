import type { Fit, Result, WeaponId } from '../types';
import { PARTS, SOCKETS, type PartId } from './catalog';

export function validatePart(weapon: WeaponId, socket: number, partId: string, mode?: 'field' | 'bench'): Result<Fit> {
  if (!Object.hasOwn(PARTS, partId)) return { ok: false, error: 'unknown-part' };
  const id = partId as PartId;
  const part = PARTS[id];
  if (part.weapon !== weapon || part.socket !== socket) return { ok: false, error: 'wrong-socket' };
  if (mode && part.mode !== mode) return { ok: false, error: 'wrong-mode' };
  return { ok: true, value: { weapon, socket, partId: id } };
}

type CatalogPart = typeof PARTS[PartId];

// The only cast from persisted IDs to socket-specific stats follows full tuple validation.
function stats<W extends WeaponId, S extends number>(ids: readonly PartId[], weapon: W, socket: S) {
  const part = PARTS[ids[socket - 1]];
  if (part.weapon !== weapon || part.socket !== socket) throw new Error('Invalid validated tuple');
  return part.stats as Extract<CatalogPart, { weapon: W; socket: S }>['stats'];
}

function riflePlan(ids: readonly PartId[]) {
  const receiver = stats(ids, 'rifle', 1);
  const barrel = stats(ids, 'rifle', 2);
  return {
    weapon: 'rifle' as const, partIds: ids, drawTicks: 18, sprintFire: false,
    ...receiver, ...barrel, ...stats(ids, 'rifle', 3), ...stats(ids, 'rifle', 4),
    ...stats(ids, 'rifle', 5), ...stats(ids, 'rifle', 6),
    alt: stats(ids, 'rifle', 7), damagePerLane: receiver.damage / barrel.lanesDeg.length,
  };
}

function revolverPlan(ids: readonly PartId[]) {
  const cylinder = stats(ids, 'revolver', 1);
  const barrel = stats(ids, 'revolver', 2);
  return {
    weapon: 'revolver' as const, partIds: ids, ...cylinder, ...barrel, ...stats(ids, 'revolver', 3),
    damagePerLane: cylinder.damage / barrel.lanesDeg.length, alertRadius: 12, fullAdsSpeed: false,
    brakeTicks: 0, brakeDistance: 0,
  };
}

function spearPlan(ids: readonly PartId[]) {
  return {
    weapon: 'spear' as const, partIds: ids, drawTicks: 12, guardArcDeg: 90,
    ...stats(ids, 'spear', 1), ...stats(ids, 'spear', 2),
  };
}

export type RifleShotPlan = ReturnType<typeof riflePlan>;
export type RevolverShotPlan = ReturnType<typeof revolverPlan>;
export type SpearPlan = ReturnType<typeof spearPlan>;
export type Plans = { rifle: RifleShotPlan; revolver: RevolverShotPlan; spear: SpearPlan };
export type WeaponPlan = Plans[WeaponId];

export function resolveWeapon<W extends WeaponId>(weapon: W, ids: readonly string[]): Result<Plans[W]> {
  if (ids.length !== SOCKETS[weapon].length) return { ok: false, error: 'invalid-loadout' };
  const validated: PartId[] = [];
  for (let i = 0; i < ids.length; i++) {
    const result = validatePart(weapon, i + 1, ids[i]);
    if (!result.ok) return result;
    validated.push(result.value.partId);
  }
  const build = { rifle: riflePlan, revolver: revolverPlan, spear: spearPlan };
  return { ok: true, value: build[weapon](validated) as Plans[W] };
}
