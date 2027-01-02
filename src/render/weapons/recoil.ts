import type { SimEvent, SimSnapshot } from '../../sim';
import { FIXED_HZ } from '../../sim';

// The mounted press couples its recoil into the player. Other actions are
// carried entirely by the hands, even the last tooth of a seized ratchet.
export function firingTrauma(event: SimEvent, reduced: boolean, braced: boolean) {
  return !reduced && event.type === 'shot' && event.weapon === 'rifle' && event.partIds[0] === 'pile_driver'
    ? (braced ? 0.15 : 0.74) : 0;
}

export function jamShock(w: SimSnapshot['weapon']) {
  if (w.active !== 'rifle' || !w.jamTicks || !w.plans.rifle.heat) return 0;
  const age = (w.plans.rifle.heat.jamTicks - w.jamTicks) / FIXED_HZ;
  return Math.exp(-14 * age) * Math.cos(age * 117);
}
