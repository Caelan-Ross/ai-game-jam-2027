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
import { fileURLToPath, pathToFileURL } from 'node:url';
import { ImageUtils, NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, prune, quantize, resample, weld } from '@gltf-transform/functions';

export function assetBytes(file) {
  const files = new Set([path.resolve(file)]);
  if (path.extname(file).toLowerCase() === '.gltf') {
    const { buffers = [], images = [] } = JSON.parse(fs.readFileSync(file, 'utf8'));
    for (const { uri } of [...buffers, ...images]) {
      if (!uri || /^data:/i.test(uri)) continue;
      files.add(fileURLToPath(new URL(uri, pathToFileURL(file))));
    }
  }
  return [...files].reduce((total, name) => total + fs.statSync(name).size, 0);
}

export async function optimizeAsset(inputPath, outputPath) {
  if (!inputPath) throw new Error('Usage: node scripts/optimize-glb.mjs <input.glb> [output.glb]');
  const input = path.resolve(inputPath);
  const { dir, name, ext } = path.parse(input);
  const output = path.resolve(outputPath ?? path.join(dir, `${name}.opt${ext}`));
  const beforeBytes = assetBytes(input);
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
  const doc = await io.read(input);
  await doc.transform(dedup(), resample(), prune(), weld(), quantize());
  if (output.endsWith('.gltf')) {
    // NodeIO otherwise reuses input URIs and overwrites the original .bin
    // when writing an optimized sibling next to its source.
    const base = encodeURIComponent(path.parse(output).name);
    doc.getRoot().listBuffers().forEach((buffer, i) => buffer.setURI(`${base}.${i}.bin`));
    doc.getRoot().listTextures().forEach((texture, i) => {
      const extension = ImageUtils.mimeTypeToExtension(texture.getMimeType());
      texture.setURI(`${base}.${i}.${extension}`);
    });
  }
  fs.mkdirSync(path.dirname(output), { recursive: true });
  await io.write(output, doc);
  return { output, beforeBytes, afterBytes: assetBytes(output) };
}

if (import.meta.main) {
  try {
    const { output, beforeBytes, afterBytes } = await optimizeAsset(...process.argv.slice(2));
    const savedPct = (100 * (1 - afterBytes / beforeBytes)).toFixed(1);
    console.log(`Optimized asset including sidecars: ${output}`);
    console.log(`  Before: ${beforeBytes} bytes`);
    console.log(`  After:  ${afterBytes} bytes (${savedPct}% reduction)`);
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
