#!/usr/bin/env node
/** Usage: node scripts/package-itch.mjs [sourceDir=dist] [outputZip=release/game-html5.zip] [--manifest path | --no-manifest] [--overwrite-manifest] */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { parseArgs } from 'node:util';
import fs from 'node:fs';
import path from 'node:path';
import { Deflate, Zip, ZipDeflate, ZipPassThrough } from 'fflate';

export const limits = Object.freeze({
  compressed: 512 * 1024 ** 2,
  unpacked: 2 * 1024 ** 3,
  file: 512 * 1024 ** 2,
  entries: 10_000,
  expansion: 200,
});
const signatures = [
  ['ZIP', '504b0304'], ['ZIP', '504b0506'], ['ZIP', '504b0708'],
  ['7z', '377abcaf271c'], ['RAR', '526172211a0700'], ['RAR', '526172211a070100'],
  ['LZ4', '04224d18'], ['CAB', '4d534346'],
  ['GZIP', '1f8b'], ['BZIP2', '425a68'], ['XZ', 'fd377a585a00'],
].map(([name, hex]) => [name, Buffer.from(hex, 'hex')]);

export function detectArchiveSignature(headerBytes) {
  const header = Buffer.from(headerBytes.buffer, headerBytes.byteOffset, headerBytes.length);
  if (header.length >= 4) {
    const magic = header.readUInt32LE(0);
    // Zstandard permits 16 skippable frame IDs in addition to the standard frame.
    if (magic === 0xfd2fb528 || (magic & 0xfffffff0) === 0x184d2a50) return 'ZSTD';
  }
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
  if (/\.(zip|7z|rar|tar|gz|tgz|bz2|xz|zst|zstd|tzst|tbz|tbz2|txz|lz4|lzma|cab)$/i.test(name)) {
    throw new Error(`Nested archive prohibited: ${name}`);
  }
  if (/\.(img|iso|dmg|vhd|vhdx|vmdk|vdi|qcow2?|udf|toast|nrg|mdf|cdr|ova|ovf|wim|squashfs|sfs|ext[234])$/i.test(name)) {
    throw new Error(`Disk image prohibited: ${name}`);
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

const diskHeaders = [
  [0, 'hsqs', 'SquashFS'], [0, 'sqsh', 'SquashFS'], [0, 'QFI\xfb', 'QCOW'],
  [0, 'KDMV', 'VMDK'], [0, '<<< Oracle VM VirtualBox Disk Image >>>', 'VDI'],
  [0, 'vhdxfile', 'VHDX'], [0, 'conectix', 'VHD'], [0, 'MSWIM\0\0\0', 'WIM'],
  [3, 'NTFS    ', 'NTFS'], [32, 'NXSB', 'APFS'], [512, 'EFI PART', 'GPT'],
  [1024, 'H+\x00\x04', 'HFS+'], [1024, 'HX\x00\x05', 'HFSX'],
];

function detectDiskImageSignature(fd, size, header) {
  for (const [offset, magic, format] of diskHeaders) {
    if (header.toString('latin1', offset, offset + magic.length) === magic) return format;
  }
  if (size >= 512 && header.readUInt16LE(510) === 0xaa55 &&
      (['FAT12   ', 'FAT16   '].includes(header.toString('latin1', 54, 62)) ||
       header.toString('latin1', 82, 90) === 'FAT32   ')) return 'FAT';
  // The short ext magic alone can occur in ordinary binary assets.
  if (size >= 2048 && header.readUInt16LE(1080) === 0xef53 &&
      header.readUInt32LE(1048) <= 6 && header.readUInt32LE(1024) > 0 &&
      header.readUInt32LE(1028) > 0) return 'ext2/3/4';

  // Optical volume descriptors start one byte into successive 2048-byte sectors.
  if (size >= 32774) {
    for (const offset of [32769, 34817, 36865]) {
      if (size < offset + 5) break;
      const id = readAt(fd, offset, 5).toString('latin1');
      if (id === 'CD001') return 'ISO 9660';
      if (offset === 32769 && ['BEA01', 'NSR02', 'NSR03'].includes(id)) return 'UDF';
    }
  }
  if (size >= 512) {
    const footer = readAt(fd, size - 512, 9).toString('latin1');
    if (footer.startsWith('koly')) return 'DMG';
    if (footer.startsWith('conectix') || footer.startsWith('conectix', 1)) return 'VHD';
  }
  return null;
}

export function detectProhibitedFormat(fd, size) {
  const header = readAt(fd, 0, Math.min(size, 1082));
  const archive = detectArchiveSignature(header);
  if (archive) return { kind: 'Nested archive', format: archive };
  const disk = detectDiskImageSignature(fd, size, header);
  return disk ? { kind: 'Disk image', format: disk } : null;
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
    const match = withFile(file, readFlags, fd => detectProhibitedFormat(fd, size));
    if (match) throw new Error(`${match.kind} prohibited (${match.format}): ${name}`);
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
    if (size > 0 && (compressedSize === 0 || size > compressedSize * limits.expansion)) {
      throw new Error(`Entry exceeds ${limits.expansion}x expansion limit: ${name}`);
    }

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
  if (unpacked > 0 && (compressed === 0 || unpacked > compressed * limits.expansion)) {
    throw new Error(`ZIP exceeds ${limits.expansion}x overall expansion limit`);
  }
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

const deflateOptions = { level: 6 };

// Positional reads let the compression probe and ZIP writer reuse the descriptor.
function* fileChunks(fd, buffer, size, name) {
  let offset = 0;
  do {
    const n = fs.readSync(fd, buffer, 0, Math.min(size - offset, buffer.length), offset);
    if (!n && offset < size) throw new Error(`Source truncated: ${name}`);
    offset += n;
    yield [buffer.subarray(0, n), offset === size];
  } while (offset < size);
}

function canDeflate(fd, buffer, size, name) {
  if (size < 64) return false;
  let bytes = 0;
  const probe = new Deflate(deflateOptions, chunk => { bytes += chunk.length; });
  for (const [chunk, final] of fileChunks(fd, buffer, size, name)) {
    probe.push(chunk, final);
    // Once enough output has been emitted, even a fully compressible tail is safe.
    if (bytes * limits.expansion >= size) return true;
  }
  return false;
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
      const stream = canDeflate(input, buffer, size, name)
        ? new ZipDeflate(name, deflateOptions) : new ZipPassThrough(name);
      // Zip retains each input until end(). Keep only metadata in that list
      // so finished compressors and their working buffers can be collected.
      const entry = { filename: name, size, compression: stream.compression, flag: stream.flag };
      zip.add(entry);
      stream.ondata = (error, chunk, final) => {
        if (final) entry.crc = stream.crc;
        entry.ondata(error, chunk, final);
      };
      for (const [chunk, final] of fileChunks(input, buffer, size, name)) stream.push(chunk, final);
    });
  }
  zip.end();
}

function gitState(cwd) {
  const git = (...args) => execFileSync('git', args, {
    cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'],
  }).trim();
  try {
    return { commitSha: git('rev-parse', '--verify', 'HEAD'), gitDirty: !!git('status', '--porcelain') };
  } catch {
    return { commitSha: null, gitDirty: null };
  }
}

function toolVersion(name) {
  const file = new URL(`../node_modules/${name}/package.json`, import.meta.url);
  return JSON.parse(fs.readFileSync(file, 'utf8')).version;
}

export function createReleaseManifest({ outputZip, result, cwd = process.cwd(), git = gitState(cwd) }) {
  const hash = createHash('sha256');
  withFile(outputZip, readFlags, fd => {
    const buffer = Buffer.allocUnsafe(64 * 1024);
    for (let n; (n = fs.readSync(fd, buffer));) hash.update(buffer.subarray(0, n));
  });
  return {
    ...git,
    createdAtUtc: new Date().toISOString(),
    tools: { node: process.version, vite: toolVersion('vite'), fflate: toolVersion('fflate') },
    zip: {
      fileName: path.basename(outputZip), compressedBytes: result.compressed,
      unpackedBytes: result.unpacked, entryCount: result.entries.length, sha256: hash.digest('hex'),
    },
  };
}

const defaultZip = 'release/game-html5.zip';

export function defaultManifestPath(outputZip) {
  return path.resolve(outputZip) === path.resolve(defaultZip)
    ? path.join(path.dirname(outputZip), 'manifest.json')
    : `${outputZip}.manifest.json`;
}

function isReleaseManifest(file, outputZip) {
  const contents = withFile(file, readFlags, fd => {
    const { size } = fs.fstatSync(fd);
    return size <= 64 * 1024 ? readAt(fd, 0, size).toString('utf8') : null;
  });
  if (contents === null) return false;
  let manifest;
  try {
    manifest = JSON.parse(contents);
  } catch {
    return false;
  }
  return typeof manifest?.createdAtUtc === 'string' && Number.isFinite(Date.parse(manifest.createdAtUtc)) &&
    ['node', 'vite', 'fflate'].every(name => typeof manifest.tools?.[name] === 'string') &&
    manifest.zip?.fileName === path.basename(outputZip) &&
    typeof manifest.zip.sha256 === 'string' && /^[a-f0-9]{64}$/i.test(manifest.zip.sha256);
}

function validateManifestPath(sourceDir, outputZip, manifestPath, overwriteManifest) {
  // Resolve existing ancestors even when the final directory has yet to be created.
  let parent = path.dirname(manifestPath);
  while (!fs.statSync(parent, { throwIfNoEntry: false })) {
    const ancestor = path.dirname(parent);
    if (ancestor === parent) throw new Error('Manifest directory unavailable');
    parent = ancestor;
  }
  const target = path.resolve(fs.realpathSync(parent), path.relative(parent, manifestPath));
  const relative = path.relative(fs.realpathSync(sourceDir), target);
  if (!path.isAbsolute(relative) && relative !== '..' && !relative.startsWith('..' + path.sep)) {
    throw new Error('Manifest must be outside the source directory');
  }
  const zip = path.join(fs.realpathSync(path.dirname(outputZip)), path.basename(outputZip));
  const existing = fs.lstatSync(target, { throwIfNoEntry: false });
  if (!path.relative(zip, target) || (existing && !existing.isFile())) {
    throw new Error('Manifest must be a separate file from the ZIP');
  }
  if (existing && overwriteManifest !== true && !isReleaseManifest(target, outputZip)) {
    throw new Error(`Refusing to replace unrelated file ${target}. Use --overwrite-manifest to replace it explicitly.`);
  }
}

export function packageItch({
  sourceDir = 'dist', outputZip = defaultZip, maxCompressedBytes = limits.compressed,
  manifestPath, overwriteManifest = false,
} = {}) {
  const { files, unpacked } = validateSourceFiles(sourceDir);
  const parent = path.dirname(outputZip);
  fs.mkdirSync(parent, { recursive: true });
  if (manifestPath !== undefined) {
    manifestPath = path.resolve(manifestPath);
    validateManifestPath(sourceDir, outputZip, manifestPath, overwriteManifest);
  }
  // Snapshot before creating untracked staging files or replacing an existing export.
  const git = manifestPath ? gitState(process.cwd()) : undefined;
  const staging = fs.mkdtempSync(path.join(parent, '.itch-'));
  const temp = path.join(staging, path.basename(outputZip));
  try {
    withFile(temp, 'wx', fd => writeZip(fd, files, Math.min(maxCompressedBytes, limits.compressed)));
    const result = inspectZipFile(temp);
    if (result.entries.length !== files.length || result.unpacked !== unpacked) {
      throw new Error('ZIP contents differ from source');
    }
    if (manifestPath) {
      // Hash the completed ZIP. Renaming preserves its bytes. Stage the private
      // file in its own directory so replacing a link never writes through it.
      const manifest = createReleaseManifest({ outputZip: temp, result, git });
      const dir = path.dirname(manifestPath);
      fs.mkdirSync(dir, { recursive: true });
      const privateDir = fs.mkdtempSync(path.join(dir, '.manifest-'));
      try {
        const file = path.join(privateDir, 'manifest.json');
        fs.writeFileSync(file, JSON.stringify(manifest, null, 2) + '\n', { mode: 0o600 });
        // Another export may have claimed the path while this ZIP was being built.
        validateManifestPath(sourceDir, outputZip, manifestPath, overwriteManifest);
        fs.renameSync(temp, outputZip);
        fs.renameSync(file, manifestPath);
        result.manifest = manifest;
      } finally {
        fs.rmSync(privateDir, { recursive: true, force: true });
      }
    } else {
      fs.renameSync(temp, outputZip);
    }
    return result;
  } finally {
    fs.rmSync(staging, { recursive: true, force: true });
  }
}

if (import.meta.main) {
  try {
    const { positionals, values } = parseArgs({
      allowPositionals: true, options: {
        manifest: { type: 'string' }, 'no-manifest': { type: 'boolean' }, 'overwrite-manifest': { type: 'boolean' },
      },
    });
    if (positionals.length > 2 || (values['no-manifest'] && (values.manifest !== undefined || values['overwrite-manifest']))) {
      throw new Error('Expected [sourceDir] [outputZip] [--manifest path | --no-manifest] [--overwrite-manifest]');
    }
    const [sourceDir, outputZip = defaultZip] = positionals;
    const manifestPath = values['no-manifest'] ? undefined : values.manifest ?? defaultManifestPath(outputZip);
    const { entries, unpacked, compressed, manifest } = packageItch({
      sourceDir, outputZip, manifestPath, overwriteManifest: values['overwrite-manifest'],
    });
    console.log(`Validated ${outputZip}: ${entries.length} entries, ${unpacked} bytes unpacked, ${compressed} bytes compressed`);
    if (manifest) console.log(`SHA-256: ${manifest.zip.sha256} (manifest: ${manifestPath})`);
  } catch (error) {
    console.error(`itch.io ZIP validation failed: ${error.message}`);
    process.exitCode = 1;
  }
}
