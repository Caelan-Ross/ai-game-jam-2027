#!/usr/bin/env node
/**
 * General-purpose standalone HTML5 itch.io ZIP packager & validator.
 *
 * Enforces AI Game Jam 2027 submission ZIP constraints:
 * - Max 512 MiB compressed ZIP size
 * - Max 2 GiB total unpacked size
 * - Max 10,000 entries
 * - Max 512 MiB per individual file
 * - Deflate compression only (no passwords, no unsupported methods)
 * - No nested archive files (.zip, .7z, .rar, .tar, .gz, .bz2, .xz)
 * - Playable browser export must contain `index.html` at ZIP root
 *
 * Usage:
 *   node scripts/package-itch.mjs [sourceDir=dist] [outputZip=release/game-html5.zip]
 */
import fs from 'node:fs';
import path from 'node:path';
import { zipSync } from 'fflate';

const MAX_COMPRESSED_BYTES = 512 * 1024 * 1024; // 512 MiB
const MAX_UNPACKED_BYTES = 2 * 1024 * 1024 * 1024; // 2 GiB
const MAX_FILE_BYTES = 512 * 1024 * 1024; // 512 MiB
const MAX_ENTRIES = 10_000;
const NESTED_ARCHIVE_EXTS = new Set(['.zip', '.7z', '.rar', '.tar', '.gz', '.tgz', '.bz2', '.xz']);

const sourceDir = path.resolve(process.argv[2] ?? 'dist');
const outputZip = path.resolve(process.argv[3] ?? path.join('release', 'game-html5.zip'));

function formatMiB(bytes) {
  return `${(bytes / (1024 * 1024)).toFixed(2)} MiB`;
}

function collectFiles(dir, rootDir, acc = []) {
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  for (const entry of entries) {
    const absPath = path.join(dir, entry.name);
    if (entry.isSymbolicLink()) {
      throw new Error(`Symlinks are prohibited in submission ZIPs: ${absPath}`);
    }
    if (entry.isDirectory()) {
      collectFiles(absPath, rootDir, acc);
    } else if (entry.isFile()) {
      const relPath = path.relative(rootDir, absPath).split(path.sep).join('/');
      acc.push({ absPath, relPath });
    }
  }
  return acc;
}

if (!fs.existsSync(sourceDir) || !fs.statSync(sourceDir).isDirectory()) {
  console.error(`Source directory does not exist: ${sourceDir}`);
  console.error('Run `npm run build` first (after Jan 1, 2027 00:00 CT) to generate `dist/`.');
  process.exit(1);
}

const files = collectFiles(sourceDir, sourceDir);
const errors = [];

if (files.length === 0) {
  errors.push('Build directory is empty.');
}

if (files.length > MAX_ENTRIES) {
  errors.push(`Entry count ${files.length} exceeds limit of ${MAX_ENTRIES}.`);
}

if (!files.some((f) => f.relPath === 'index.html')) {
  errors.push('Missing `index.html` at the root of the HTML5 export.');
}

let totalUnpacked = 0;
const zipInput = {};

for (const file of files) {
  const ext = path.extname(file.relPath).toLowerCase();
  if (NESTED_ARCHIVE_EXTS.has(ext)) {
    errors.push(`Nested archive prohibited: ${file.relPath}`);
  }

  const stat = fs.statSync(file.absPath);
  if (stat.size > MAX_FILE_BYTES) {
    errors.push(`File exceeds 512 MiB limit (${formatMiB(stat.size)}): ${file.relPath}`);
  }
  totalUnpacked += stat.size;
  zipInput[file.relPath] = new Uint8Array(fs.readFileSync(file.absPath));
}

if (totalUnpacked > MAX_UNPACKED_BYTES) {
  errors.push(`Total unpacked size ${formatMiB(totalUnpacked)} exceeds 2 GiB limit.`);
}

if (errors.length > 0) {
  console.error('itch.io ZIP validation FAILED:');
  for (const err of errors) {
    console.error(`  - ${err}`);
  }
  process.exit(1);
}

const zipped = zipSync(zipInput, { level: 6 });

if (zipped.byteLength > MAX_COMPRESSED_BYTES) {
  console.error(
    `Compressed ZIP size ${formatMiB(zipped.byteLength)} exceeds 512 MiB limit.`,
  );
  process.exit(1);
}

fs.mkdirSync(path.dirname(outputZip), { recursive: true });
fs.writeFileSync(outputZip, zipped);

console.log('itch.io standalone HTML5 ZIP packaged & validated successfully:');
console.log(`  Output:     ${outputZip}`);
console.log(`  Entries:    ${files.length} / ${MAX_ENTRIES}`);
console.log(`  Unpacked:   ${formatMiB(totalUnpacked)} / 2048.00 MiB`);
console.log(`  Compressed: ${formatMiB(zipped.byteLength)} / 512.00 MiB (Deflate)`);
