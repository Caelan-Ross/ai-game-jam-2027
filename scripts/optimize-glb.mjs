#!/usr/bin/env node
/**
 * General-purpose GLB/GLTF 3D asset optimizer powered by @gltf-transform.
 * Deduplicates resources, prunes unused nodes/materials, welds vertices,
 * quantizes geometry attributes, and resamples animations to keep browser ZIPs lean.
 *
 * Usage:
 *   node scripts/optimize-glb.mjs <input.glb> [output.glb]
 */
import path from 'node:path';
import fs from 'node:fs';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, prune, quantize, resample, weld } from '@gltf-transform/functions';

const inputPath = process.argv[2];
if (!inputPath) {
  console.error('Usage: node scripts/optimize-glb.mjs <input.glb> [output.glb]');
  process.exit(1);
}

const resolvedInput = path.resolve(inputPath);
if (!fs.existsSync(resolvedInput)) {
  console.error(`Input file not found: ${resolvedInput}`);
  process.exit(1);
}

const parsed = path.parse(resolvedInput);
const resolvedOutput = path.resolve(
  process.argv[3] ?? path.join(parsed.dir, `${parsed.name}.opt${parsed.ext}`),
);

const beforeBytes = fs.statSync(resolvedInput).size;

const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const doc = await io.read(resolvedInput);

await doc.transform(dedup(), resample(), prune(), weld(), quantize());

fs.mkdirSync(path.dirname(resolvedOutput), { recursive: true });
await io.write(resolvedOutput, doc);

const afterBytes = fs.statSync(resolvedOutput).size;
const savedPct = beforeBytes > 0 ? (((beforeBytes - afterBytes) / beforeBytes) * 100).toFixed(1) : '0.0';

console.log(`Optimized GLB: ${resolvedOutput}`);
console.log(`  Before: ${(beforeBytes / 1024).toFixed(1)} KiB`);
console.log(`  After:  ${(afterBytes / 1024).toFixed(1)} KiB (${savedPct}% reduction)`);
