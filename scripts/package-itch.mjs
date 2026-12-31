#!/usr/bin/env node
/** Usage: node scripts/package-itch.mjs [sourceDir=dist] [outputZip=release/game-html5.zip] */
import fs from 'node:fs';
import path from 'node:path';
import { Zip, ZipDeflate, ZipPassThrough } from 'fflate';

export const limits = Object.freeze({
  compressed: 512 * 1024 ** 2,
  unpacked: 2 * 1024 ** 3,
  file: 512 * 1024 ** 2,
  entries: 10_000,
});
const signatures = [
  ['ZIP', '504b0304'], ['ZIP', '504b0506'], ['ZIP', '504b0708'],
  ['7z', '377abcaf271c'], ['RAR', '526172211a0700'], ['RAR', '526172211a070100'],
  ['GZIP', '1f8b'], ['BZIP2', '425a68'], ['XZ', 'fd377a585a00'],
].map(([name, hex]) => [name, Buffer.from(hex, 'hex')]);

export function detectArchiveSignature(headerBytes) {
  const header = Buffer.from(headerBytes.buffer, headerBytes.byteOffset, headerBytes.length);
  for (const [name, magic] of signatures) {
    if (header.subarray(0, magic.length).equals(magic)) return name;
  }
  return header.toString('latin1', 257, 262) === 'ustar' ? 'TAR' : null;
}

function validateName(name) {
  const unsafe = name.split('/').some(part => part === '..' || part === '.');
  if (!name || unsafe || name.startsWith('/') || name.includes('//') || /^(?:[a-z]:)|[\\\0]/i.test(name)) {
    throw new Error(`Unsafe ZIP path: ${name}`);
  }
  if (/\.(zip|7z|rar|tar|gz|tgz|bz2|xz)$/i.test(name)) {
    throw new Error(`Nested archive prohibited: ${name}`);
  }
}

function validateCount(count) {
  if (count > limits.entries) throw new Error(`Entry count exceeds ${limits.entries}`);
}

function validateSize(total, { name, size }) {
  if (size > limits.file) throw new Error(`File exceeds 512 MiB: ${name}`);
  if (total + size > limits.unpacked) throw new Error('Total unpacked size exceeds 2 GiB');
  return total + size;
}

function withFile(file, flags, fn) {
  const fd = fs.openSync(file, flags);
  try {
    return fn(fd);
  } finally {
    fs.closeSync(fd);
  }
}

function readAt(fd, position, length) {
  const data = Buffer.allocUnsafe(length);
  let offset = 0;
  while (offset < length) {
    const n = fs.readSync(fd, data, offset, length - offset, position + offset);
    if (!n) throw new Error('Unexpected end of file');
    offset += n;
  }
  return data;
}

const readFlags = fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW;

function* sourceFiles(root, dir = root) {
  const directory = fs.opendirSync(dir);
  try {
    for (let entry; (entry = directory.readSync());) {
      const file = path.join(dir, entry.name);
      const info = fs.lstatSync(file);
      if (info.isSymbolicLink()) throw new Error(`Symlinks prohibited: ${file}`);
      if (info.isDirectory()) {
        yield* sourceFiles(root, file);
        continue;
      }
      if (!info.isFile()) throw new Error(`Not a regular file: ${file}`);
      const name = path.relative(root, file).split(path.sep).join('/');
      yield { file, name, size: info.size };
    }
  } finally {
    directory.closeSync();
  }
}

export function validateSourceMetadata(sources) {
  const files = [];
  let unpacked = 0;
  for (const source of sources) {
    validateCount(files.length + 1);
    validateName(source.name);
    unpacked = validateSize(unpacked, source);
    files.push(source);
  }
  if (!files.some(({ name }) => name === 'index.html')) throw new Error('Missing root index.html');
  return { files, unpacked };
}

export function validateSourceFiles(sourceDir) {
  if (!fs.lstatSync(sourceDir).isDirectory()) throw new Error('Expected a source directory without symlinks');
  const { files, unpacked } = validateSourceMetadata(sourceFiles(sourceDir));

  // Complete the metadata pass before reading even one header.
  for (const { file, name, size } of files) {
    const header = withFile(file, readFlags, fd => readAt(fd, 0, Math.min(512, size)));
    const format = detectArchiveSignature(header);
    if (format) throw new Error(`Nested archive prohibited (${format}): ${name}`);
  }
  return { files, unpacked };
}

function validateCompressed(bytes, limit = limits.compressed) {
  if (bytes > limit) throw new Error(`Compressed ZIP exceeds ${limit} bytes`);
}

// Only classic, single-disk ZIP is needed within these limits. Read the tail and
// individual records by offset, never the complete archive or inflated payload.
function inspectZip(compressed, read) {
  validateCompressed(compressed);
  const tailLength = Math.min(compressed, 65535 + 22);
  const tail = read(compressed - tailLength, tailLength);
  let end = tail.length - 22;
  while (end >= 0 && (tail.readUInt32LE(end) !== 0x06054b50 ||
    end + 22 + tail.readUInt16LE(end + 20) !== tail.length)) end--;
  if (end < 0) throw new Error('Missing ZIP end record');
  const count = tail.readUInt16LE(end + 10);
  validateCount(count);
  let offset = tail.readUInt32LE(end + 16);
  const directory = offset;
  const directoryEnd = compressed - tail.length + end;
  if (tail.readUInt32LE(end + 4) || tail.readUInt16LE(end + 8) !== count ||
      directory + tail.readUInt32LE(end + 12) !== directoryEnd) {
    throw new Error('Invalid ZIP directory size or count');
  }

  const entries = [];
  const names = new Set();
  let unpacked = 0;
  for (let i = 0; i < count; i++) {
    const header = read(offset, 46);
    if (header.readUInt32LE(0) !== 0x02014b50) throw new Error('Invalid central directory entry');
    const nameBytes = read(offset + 46, header.readUInt16LE(28));
    const name = nameBytes.toString('utf8');
    validateName(name);
    if (names.has(name)) throw new Error(`Duplicate ZIP path: ${name}`);
    names.add(name);
    const flags = header.readUInt16LE(8);
    const method = header.readUInt16LE(10);
    if (flags & 1) throw new Error(`Encrypted entry: ${name}`);
    if (![0, 8].includes(method)) throw new Error(`Unsupported compression method: ${method}`);
    if ((header.readUInt16LE(40) & 0xf000) === 0xa000) throw new Error(`Symlink: ${name}`);
    const size = header.readUInt32LE(24);
    const compressedSize = header.readUInt32LE(20);
    unpacked = validateSize(unpacked, { name, size });

    const localOffset = header.readUInt32LE(42);
    const local = read(localOffset, 30);
    const dataOffset = localOffset + 30 + nameBytes.length + local.readUInt16LE(28);
    // fflate sets the streaming data-descriptor bit only on local headers.
    if (local.readUInt32LE(0) !== 0x04034b50 || ((local.readUInt16LE(6) ^ flags) & ~8) ||
        local.readUInt16LE(8) !== method || local.readUInt16LE(26) !== nameBytes.length ||
        !read(localOffset + 30, nameBytes.length).equals(nameBytes) ||
        dataOffset + compressedSize > directory) {
      throw new Error(`Invalid local ZIP header: ${name}`);
    }
    entries.push({ name, size, compressedSize, method, dataOffset, crc: header.readUInt32LE(16) });
    offset += 46 + nameBytes.length + header.readUInt16LE(30) + header.readUInt16LE(32);
  }
  if (offset !== directoryEnd) throw new Error('ZIP entry count mismatch');
  if (!names.has('index.html')) throw new Error('Missing root index.html');
  return { compressed, unpacked, entries };
}

export function inspectZipBuffer(bytes) {
  const buffer = Buffer.from(bytes.buffer, bytes.byteOffset, bytes.length);
  return inspectZip(buffer.length, (offset, length) => buffer.subarray(offset, offset + length));
}

export function inspectZipFile(file) {
  return withFile(file, 'r', fd => inspectZip(fs.fstatSync(fd).size,
    (offset, length) => readAt(fd, offset, length)));
}

function writeZip(fd, files, limit) {
  let written = 0;
  const zip = new Zip((error, chunk) => {
    if (error) throw error;
    written += chunk.length;
    validateCompressed(written, limit);
    fs.writeFileSync(fd, chunk);
  });
  const buffer = Buffer.allocUnsafe(64 * 1024);
  for (const { name, file, size } of files) {
    withFile(file, readFlags, input => {
      if (fs.fstatSync(input).size !== size) throw new Error(`Source changed: ${name}`);
      // Avoid allocating a Deflate dictionary for every tiny file.
      const stream = size < 64 ? new ZipPassThrough(name) : new ZipDeflate(name, { level: 6 });
      // Zip retains each input until end(). Keep only metadata in that list
      // so finished compressors and their working buffers can be collected.
      const entry = { filename: name, size, compression: stream.compression, flag: stream.flag };
      zip.add(entry);
      stream.ondata = (error, chunk, final) => {
        if (final) entry.crc = stream.crc;
        entry.ondata(error, chunk, final);
      };
      let remaining = size;
      do {
        const n = fs.readSync(input, buffer, 0, Math.min(remaining, buffer.length));
        if (!n && remaining) throw new Error(`Source truncated: ${name}`);
        remaining -= n;
        stream.push(buffer.subarray(0, n), remaining === 0);
      } while (remaining);
    });
  }
  zip.end();
}

export function packageItch({
  sourceDir = 'dist', outputZip = 'release/game-html5.zip', maxCompressedBytes = limits.compressed,
} = {}) {
  const { files, unpacked } = validateSourceFiles(sourceDir);
  const parent = path.dirname(outputZip);
  fs.mkdirSync(parent, { recursive: true });
  const staging = fs.mkdtempSync(path.join(parent, '.itch-'));
  const temp = path.join(staging, 'export.zip');
  try {
    withFile(temp, 'wx', fd => writeZip(fd, files, Math.min(maxCompressedBytes, limits.compressed)));
    const result = inspectZipFile(temp);
    if (result.entries.length !== files.length || result.unpacked !== unpacked) {
      throw new Error('ZIP contents differ from source');
    }
    fs.renameSync(temp, outputZip);
    return result;
  } finally {
    fs.rmSync(staging, { recursive: true, force: true });
  }
}

if (import.meta.main) {
  try {
    const [, , sourceDir, outputZip = 'release/game-html5.zip'] = process.argv;
    const { entries, unpacked, compressed } = packageItch({ sourceDir, outputZip });
    console.log(`Validated ${outputZip}: ${entries.length} entries, ${unpacked} bytes unpacked, ${compressed} bytes compressed`);
  } catch (error) {
    console.error(`itch.io ZIP validation failed: ${error.message}`);
    process.exitCode = 1;
  }
}
