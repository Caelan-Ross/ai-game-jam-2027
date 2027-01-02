import { expect, it, vi } from 'vitest';
import { LootTable, partDropChance, SOCKET_DROP_RATES } from '../../src/sim/loot/lootTable';
import * as catalog from '../../src/sim/weapons/catalog';

it('rolls the selected socket rate on ordinary kills across all twelve sockets', () => {
  const parts = catalog.listParts();
  const pool = vi.spyOn(catalog, 'listParts');
  const rates = Object.entries(SOCKET_DROP_RATES);
  expect(rates).toEqual([
    ['rifle:1', 0.10], ['revolver:1', 0.10], ['spear:1', 0.12], ['rifle:2', 0.15],
    ['revolver:2', 0.16], ['rifle:7', 0.20], ['spear:2', 0.22], ['rifle:3', 0.26],
    ['rifle:6', 0.30], ['rifle:5', 0.34], ['revolver:3', 0.38], ['rifle:4', 0.40],
  ]);
  const trials = 20_000;
  for (const [key, rate] of rates) {
    // Keep each candidate pool homogeneous, including first-kill and dry-streak rolls.
    const choices = parts.filter(p => `${p.weapon}:${p.socket}` === key);
    expect(choices.length, key).toBeGreaterThan(0);
    pool.mockReturnValue(choices);
    const owned = new Set<string>();
    const table = new LootTable('socket-' + key);
    for (const part of choices) expect(partDropChance(part)).toBe(rate);
    for (let i = 0; i < trials; i++) table.roll([], false, owned);
    expect(Math.abs(table.partsDropped / trials - rate), key).toBeLessThan(0.015);
  }
});
