import { describe, expect, it } from 'vitest';
import { PARTS, SOCKETS, STARTERS, resolveWeapon, validatePart, type PartId, type WeaponId } from '../../src/sim';

function combinations(weapon: WeaponId) {
  let tuples: PartId[][] = [[]];
  SOCKETS[weapon].forEach((_, index) => {
    const options = (Object.keys(PARTS) as PartId[]).filter(id =>
      PARTS[id].tier === 'S' && PARTS[id].weapon === weapon && PARTS[id].socket === index + 1);
    tuples = tuples.flatMap(tuple => options.map(id => [...tuple, id]));
  });
  return tuples;
}

describe('socket resolution', () => {
  for (const weapon of ['rifle', 'revolver', 'spear'] as const) {
    const tuples = combinations(weapon);
    it(`covers every original slice ${weapon} permutation`, () => {
      expect(tuples).toHaveLength(weapon === 'rifle' ? 32 : 2);
    });
    for (const ids of tuples) {
      it(ids.join(' + '), () => {
        const result = resolveWeapon(weapon, ids);
        expect(result).toEqual(resolveWeapon(weapon, [...ids]));
        if (!result.ok) throw new Error(result.error);
        const plan = result.value;
        expect(plan.partIds).toEqual(ids);
        expect(plan.partIds).not.toBe(ids);
        if (plan.weapon === 'rifle') {
          expect(plan.damage).toBe(ids[0] === 'bolt' ? 72 : 9);
          expect(plan.cycleTicks).toBe(ids[0] === 'bolt' ? 54 : 3);
          expect(plan.range).toBe(ids[1] === 'welded_pipe' ? 50 : 26);
          expect(plan.lanesDeg.length * plan.damagePerLane).toBeCloseTo(plan.damage);
          expect(plan.zoom).toBe(ids[4] === 'tube_sight' ? 3 : 1);
          expect(plan.brakeTicks).toBe(ids[5] === 'whistle_cap' ? 0 : 6);
          expect('resetTicks' in plan.alt && plan.alt.resetTicks).toBe(ids[6] === 'rusted_harpoon' ? 240 : 180);
        } else if (plan.weapon === 'revolver') {
          expect(plan.drawTicks).toBe(ids[2] === 'rag_grip' ? 9 : 18);
          expect(plan.sprintFire).toBe(true);
        } else {
          expect(plan.width).toBe(ids[1] === 'rusted_spike' ? 0 : 0.7);
          expect(plan.rust).toBe(ids[1] === 'rusted_spike');
        }
      });
    }
  }

  it('rejects bad IDs, tuple sizes, foreign parts, illegal sockets and modes', () => {
    for (const id of ['missing', '__proto__', 'toString', 'constructor']) {
      expect(validatePart('rifle', 1, id)).toEqual({ ok: false, error: 'unknown-part' });
    }
    expect(resolveWeapon('rifle', STARTERS.spear)).toEqual({ ok: false, error: 'invalid-loadout' });
    expect(resolveWeapon('spear', ['bolt', 'rusted_spike'])).toEqual({ ok: false, error: 'wrong-socket' });
    expect(resolveWeapon('spear', ['track_haft', 'invalid'])).toEqual({ ok: false, error: 'unknown-part' });
    for (const socket of [0, 1, 2, 3.5, 8, NaN]) {
      expect(validatePart('rifle', socket, 'box_mag')).toEqual({ ok: false, error: 'wrong-socket' });
    }
    expect(validatePart('rifle', 1, 'ratchet', 'field')).toEqual({ ok: false, error: 'wrong-mode' });
    expect(validatePart('revolver', 3, 'rag_grip', 'bench')).toEqual({ ok: false, error: 'wrong-mode' });
  });
});
