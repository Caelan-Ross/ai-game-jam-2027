import { Prng } from '@toolkit/math/Prng';
import { listParts, type Part } from '../weapons/catalog';

const PART_CHANCE = 0.55;
const CARRIED_CHANCE = 0.6;
const MAX_DRY_KILLS = 3;

/** One roll per death. A duplicate counts as a dry kill even if it produced hardware. */
export class LootTable {
  private readonly rng: Prng;
  kills = 0;
  partsDropped = 0;
  pity = 0;

  constructor(seed: string) {
    this.rng = new Prng(seed);
  }

  clear() {
    this.kills = this.partsDropped = this.pity = 0;
  }

  roll(carried: readonly string[], guaranteed: boolean, owned: ReadonlySet<string>): string[] {
    const pool = listParts();
    const useful = pool.filter(p => !owned.has(p.id));
    const first = ++this.kills === 1;
    const result: string[] = [];
    const draw = (choices: Part[], preferCarried: boolean) => {
      if (!choices.length) return;
      const equipped = choices.filter(p => carried.includes(p.id));
      const candidates = equipped.length && (preferCarried || this.rng.chance(CARRIED_CHANCE)) ? equipped : choices;
      result.push(this.rng.weightedPick(candidates.map(p => ({
        item: p.id, weight: owned.has(p.id) ? 1 : 4,
      }))));
    };

    if (guaranteed) {
      draw(useful.filter(p => p.mode === 'field'), true);
      draw(useful.filter(p => p.mode === 'bench'), true);
    } else if (useful.length && (first || this.pity >= MAX_DRY_KILLS)) {
      draw(useful, true);
    } else if (this.rng.chance(PART_CHANCE)) {
      draw(pool, false);
    }
    this.partsDropped += result.length;
    this.pity = !useful.length || result.some(id => !owned.has(id)) ? 0 : this.pity + 1;
    return result;
  }
}
