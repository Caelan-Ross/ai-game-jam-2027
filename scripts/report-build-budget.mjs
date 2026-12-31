#!/usr/bin/env node
/** Usage: npm run report:budget -- [zip] [dist] [perf.json] */
import fs from 'node:fs';
import path from 'node:path';
import { inspectZipFile, limits } from './package-itch.mjs';

function metric(used, limit) {
  return { used, limit, percent: 100 * used / limit };
}

export function buildBudget({ compressed, unpacked, entries }, perf, distBytes) {
  return {
    compressed: metric(compressed, limits.compressed),
    unpacked: metric(unpacked, limits.unpacked),
    entries: metric(entries.length, limits.entries),
    jsBytes: entries.reduce((sum, { name, size }) => sum + (/\.[cm]?js$/i.test(name) ? size : 0), 0),
    largest: entries.filter(({ name }) => !name.endsWith('/'))
      .sort((a, b) => b.size - a.size).slice(0, 10).map(({ name, size }) => ({ name, size })),
    distBytes,
    perf,
  };
}

export function formatMarkdown(report) {
  const lines = ['## HTML5 export budget', '', '| Metric | Used | Limit | % used |', '| --- | ---: | ---: | ---: |'];
  for (const [label, { used, limit, percent }] of [
    ['ZIP bytes', report.compressed], ['Unpacked bytes', report.unpacked], ['Entries', report.entries],
  ]) {
    lines.push(`| ${label} | ${used} | ${limit} | ${percent.toFixed(2)}% |`);
  }
  lines.push(`| JavaScript bytes | ${report.jsBytes} | | |`);
  if (report.distBytes !== undefined) lines.push(`| dist bytes | ${report.distBytes} | | |`);
  if (report.perf) {
    const { p95Ms, fps } = report.perf;
    lines.push(`| Frame time p95 | ${p95Ms.toFixed(2)} ms | | |`, `| FPS | ${fps.toFixed(1)} | | |`);
  }
  lines.push('', '### Largest files', '', '| ZIP path | Unpacked bytes |', '| --- | ---: |');
  for (const { name, size } of report.largest) {
    const safe = name.replace(/[\r\n]/g, ' ').replace(/[|<>`\\]/g, '\\$&');
    lines.push(`| ${safe} | ${size} |`);
  }
  return lines.join('\n') + '\n';
}

function directoryBytes(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).reduce((sum, entry) => {
    const file = path.join(dir, entry.name);
    if (entry.isDirectory()) return sum + directoryBytes(file);
    return sum + (entry.isFile() ? fs.statSync(file).size : 0);
  }, 0);
}

if (import.meta.main) {
  const [, , zip = 'release/game-html5.zip', dist = 'dist', perf = 'test-results/perf.json'] = process.argv;
  const report = buildBudget(inspectZipFile(zip),
    fs.existsSync(perf) ? JSON.parse(fs.readFileSync(perf, 'utf8')) : undefined,
    fs.existsSync(dist) ? directoryBytes(dist) : undefined);
  const markdown = formatMarkdown(report);
  console.log(JSON.stringify(report, null, 2));
  console.log(markdown);
  if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, markdown);
}
