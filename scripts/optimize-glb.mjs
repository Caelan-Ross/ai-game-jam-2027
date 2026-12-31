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
import { ImageUtils, NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, prune, quantize, resample, weld } from '@gltf-transform/functions';

// Read only the GLB header and first (JSON) chunk, leaving the BIN payload to NodeIO.
function glbJson(file) {
  const fd = fs.openSync(file, 'r');
  try {
    function read(length) {
      const bytes = Buffer.allocUnsafe(length);
      for (let offset = 0; offset < length;) {
        const n = fs.readSync(fd, bytes, offset, length - offset);
        if (!n) throw new Error(`Truncated GLB: ${file}`);
        offset += n;
      }
      return bytes;
    }
    const header = read(20);
    const length = header.readUInt32LE(12);
    if (header.readUInt32LE(0) !== 0x46546c67 || header.readUInt32LE(4) !== 2 ||
        header.readUInt32LE(8) !== fs.fstatSync(fd).size || header.readUInt32LE(16) !== 0x4e4f534a ||
        length > header.readUInt32LE(8) - 20) {
      throw new Error(`Invalid GLB header or JSON chunk: ${file}`);
    }
    return JSON.parse(read(length).toString('utf8'));
  } finally {
    fs.closeSync(fd);
  }
}

function assetFiles(file) {
  const files = new Set([path.resolve(file)]);
  const ext = path.extname(file).toLowerCase();
  if (ext !== '.glb' && ext !== '.gltf') return files;
  const { buffers = [], images = [] } = ext === '.glb'
    ? glbJson(file) : JSON.parse(fs.readFileSync(file, 'utf8'));
  for (const { uri } of [...buffers, ...images]) {
    if (!uri || /^data:/i.test(uri)) continue;
    // Match NodeIO's local resource resolution, including escaped filenames.
    files.add(path.resolve(path.dirname(file), decodeURIComponent(uri)));
  }
  return files;
}

function totalBytes(files) {
  return [...files].reduce((total, name) => total + fs.statSync(name).size, 0);
}

export function assetBytes(file) {
  return totalBytes(assetFiles(file));
}

function checkOutput(output, sources) {
  const existing = fs.lstatSync(output, { throwIfNoEntry: false });
  if (!existing) return;
  if (!existing.isFile()) throw new Error(`Expected a regular output file: ${output}`);
  for (const source of sources) {
    const stat = fs.statSync(source);
    if (existing.dev === stat.dev && existing.ino === stat.ino) {
      throw new Error(`Refusing to overwrite source file: ${source}`);
    }
  }
}

async function serializeGltf(io, doc, output, sources) {
  const { dir, name } = path.parse(output);
  const allocated = new Map();
  function allocate(index, extension) {
    for (let n = 0; ; n++) {
      const file = `${name}.${index}${n ? '-' + n : ''}.${extension}`;
      const target = path.join(dir, file);
      const uri = encodeURIComponent(file);
      if (allocated.has(uri) || sources.has(target) || fs.lstatSync(target, { throwIfNoEntry: false })) continue;
      allocated.set(uri, target);
      return uri;
    }
  }
  doc.getRoot().listBuffers().forEach((buffer, i) => buffer.setURI(allocate(i, 'bin')));
  doc.getRoot().listTextures().forEach((texture, i) => {
    texture.setURI(allocate(i, ImageUtils.mimeTypeToExtension(texture.getMimeType())));
  });

  // NodeIO.write() reuses URIs and opens sidecars for replacement. Inspect the
  // actual resource map first, then create only the allocated files exclusively.
  const { json, resources } = await io.writeJSON(doc);
  const sidecars = Object.entries(resources).map(([uri, data]) => {
    if (!allocated.has(uri)) throw new Error(`Unexpected output resource: ${uri}`);
    return [allocated.get(uri), data];
  });
  return { content: JSON.stringify(json, null, 2), sidecars };
}

export async function optimizeAsset(inputPath, outputPath) {
  if (!inputPath) throw new Error('Usage: node scripts/optimize-glb.mjs <input.glb> [output.glb]');
  const input = path.resolve(inputPath);
  const { dir, name, ext } = path.parse(input);
  const output = path.resolve(outputPath ?? path.join(dir, `${name}.opt${ext}`));
  const inExt = path.extname(input).toLowerCase();
  const outExt = path.extname(output).toLowerCase();
  if (![inExt, outExt].every(value => value === '.glb' || value === '.gltf')) {
    throw new Error('Unsupported extension. Input and output must use .glb or .gltf');
  }
  const sources = assetFiles(input);
  checkOutput(output, sources);
  const beforeBytes = totalBytes(sources);
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
  const doc = await io.read(input);
  await doc.transform(dedup(), resample(), prune(), weld(), quantize());
  const { content, sidecars } = outExt === '.gltf'
    ? await serializeGltf(io, doc, output, sources)
    : { content: await io.writeBinary(doc), sidecars: [] };
  const parent = path.dirname(output);
  fs.mkdirSync(parent, { recursive: true });
  const staging = fs.mkdtempSync(path.join(parent, '.optimize-'));
  const created = [];
  try {
    const temp = path.join(staging, 'asset');
    fs.writeFileSync(temp, content);
    for (const [file, data] of sidecars) {
      const fd = fs.openSync(file, 'wx');
      created.push(file);
      try {
        fs.writeFileSync(fd, data);
      } finally {
        fs.closeSync(fd);
      }
    }
    fs.renameSync(temp, output);
  } catch (error) {
    // Attempt every cleanup even if one fails. Keep the original write error.
    for (const file of [...created, staging]) {
      try {
        if (file === staging) fs.rmSync(staging, { recursive: true, force: true });
        else fs.rmSync(file, { force: true });
      } catch (cleanupError) {
        console.warn(`Could not remove ${file}: ${cleanupError.message}`);
      }
    }
    throw error;
  }
  fs.rmSync(staging, { recursive: true, force: true });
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
