import { Prng } from '@toolkit/math/Prng';
import { listParts, type Part, type SocketStats } from '../weapons/catalog';

type SocketKey = {
  [W in keyof SocketStats]: `${W}:${keyof SocketStats[W] & number}`
}[keyof SocketStats];

export const SOCKET_DROP_RATES = {
  'rifle:1': 0.10,
  'revolver:1': 0.10,
  'spear:1': 0.12,
  'rifle:2': 0.15,
  'revolver:2': 0.16,
  'rifle:7': 0.20,
  'spear:2': 0.22,
  'rifle:3': 0.26,
  'rifle:6': 0.30,
  'rifle:5': 0.34,
  'revolver:3': 0.38,
  'rifle:4': 0.40,
} as const satisfies Record<SocketKey, number>;

export function partDropChance(part: Part): number {
  return SOCKET_DROP_RATES[`${part.weapon}:${part.socket}` as SocketKey];
}

const CARRIED_CHANCE = 0.6;
const USEFUL_AFTER = 3;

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
      const chosen = this.rng.weightedPick(candidates.map(p => ({
        item: p, weight: owned.has(p.id) ? 1 : 4,
      })));
      if (guaranteed || this.rng.chance(partDropChance(chosen))) result.push(chosen.id);
    };

    if (guaranteed) {
      draw(useful.filter(p => p.mode === 'field'), true);
      draw(useful.filter(p => p.mode === 'bench'), true);
    } else if (useful.length && (first || this.pity >= USEFUL_AFTER)) {
      // Improve which part is offered without bypassing its socket odds.
      draw(useful, true);
    } else {
      draw(pool, false);
    }
    this.partsDropped += result.length;
    this.pity = !useful.length || result.some(id => !owned.has(id)) ? 0 : this.pity + 1;
    return result;
  }
}
