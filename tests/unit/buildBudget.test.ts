import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { zipSync } from 'fflate';
import { expect, it } from 'vitest';
// @ts-expect-error Standalone ESM utility.
import { buildBudget, formatMarkdown } from '../../scripts/report-build-budget.mjs';

it('computes percentages, JavaScript total, and ten largest files by unpacked size', () => {
  const entries = Array.from({ length: 12 }, (_, i) => ({ name: `${i}.bin`, size: i }));
  entries.push({ name: 'min.js', size: 1 }, { name: 'module.mjs', size: 4 }, { name: 'lib.cjs', size: 9 });
  const budget = buildBudget({ compressed: 256 * 1024 ** 2, unpacked: 2 * 1024 ** 3, entries });
  expect(budget.compressed.percent).toBe(50);
  expect(budget.unpacked.percent).toBe(100);
  expect(budget.entries.percent).toBeCloseTo(0.15);
  expect(budget.jsBytes).toBe(14);
  expect(budget.largest).toHaveLength(10);
  expect(budget.largest[0]).toEqual({ name: '11.bin', size: 11 });
  expect(budget.largest.at(-1).size).toBe(4);
  expect(formatMarkdown(budget)).toContain('| Entries | 15 | 10000 | 0.15% |');
  expect(formatMarkdown(budget)).not.toContain('FPS');
});

it('reports a real ZIP, optional dist and frame stats, appending Markdown to the job summary', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'budget-'));
  try {
    const zip = path.join(dir, 'fixture.zip');
    const dist = path.join(dir, 'dist');
    const perf = path.join(dir, 'perf.json');
    const summary = path.join(dir, 'summary.md');
    fs.mkdirSync(dist);
    fs.writeFileSync(path.join(dist, 'index.html'), 'abc');
    fs.writeFileSync(zip, zipSync({ 'index.html': Buffer.from('abc'), 'a|b.js': Buffer.alloc(5) }));
    fs.writeFileSync(perf, JSON.stringify({ p95Ms: 20, fps: 59.94 }));
    fs.writeFileSync(summary, 'Existing summary\n');
    const stdout = execFileSync(process.execPath, ['scripts/report-build-budget.mjs', zip, dist, perf],
      { encoding: 'utf8', env: { ...process.env, GITHUB_STEP_SUMMARY: summary } });
    const result = JSON.parse(stdout.split('## HTML5')[0]);
    expect(result.distBytes).toBe(3);
    expect(result.unpacked.used).toBe(8);
    expect(result.compressed.used).toBe(fs.statSync(zip).size);
    const markdown = fs.readFileSync(summary, 'utf8');
    expect(markdown).toBe('Existing summary\n' + formatMarkdown(result));
    expect(markdown).toContain('| a\\|b.js | 5 |');
    expect(markdown).toContain('20.00 ms');
    expect(markdown).toContain('59.9');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
