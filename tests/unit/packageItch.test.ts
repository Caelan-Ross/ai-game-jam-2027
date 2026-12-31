import { execFileSync } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { unzipSync, zipSync } from 'fflate';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
// @ts-expect-error Standalone ESM utility.
import { createReleaseManifest, detectArchiveSignature, inspectZipBuffer, packageItch, validateSourceMetadata } from '../../scripts/package-itch.mjs';

const MiB = 1024 ** 2;
const root = { name: 'index.html', size: 0 };

describe('source metadata limits', () => {
  it('accepts exactly 10,000 entries and rejects the next entry', () => {
    const files = [root, ...Array.from({ length: 9999 }, (_, i) => ({ name: String(i), size: 1 }))];
    expect(validateSourceMetadata(files).files).toHaveLength(10_000);
    expect(() => validateSourceMetadata([...files, { name: 'extra', size: 0 }])).toThrow(/count/);
  });

  it('accepts 512 MiB per file and 2 GiB total, rejects either one byte over', () => {
    const files = Array.from({ length: 4 }, (_, i) => ({ name: String(i), size: 512 * MiB }));
    expect(validateSourceMetadata([root, ...files]).unpacked).toBe(2048 * MiB);
    expect(() => validateSourceMetadata([{ ...root, size: 512 * MiB + 1 }])).toThrow(/512 MiB/);
    expect(() => validateSourceMetadata([{ ...root, size: 1 }, ...files])).toThrow(/2 GiB/);
  });
});

describe('ZIP packaging', () => {
  let dir: string;
  let sourceDir: string;
  let outputZip: string;
  const pack = () => packageItch({ sourceDir, outputZip });
  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pack-'));
    sourceDir = path.join(dir, 'build');
    outputZip = path.join(dir, 'export.zip');
    fs.mkdirSync(sourceDir);
    fs.writeFileSync(path.join(sourceDir, 'index.html'), '<canvas></canvas>');
  });
  afterEach(() => fs.rmSync(dir, { recursive: true, force: true }));

  it('records the exact ZIP and installed tools in a private sibling manifest', () => {
    const manifestPath = path.join(dir, 'private', 'manifest.json');
    const result = packageItch({ sourceDir, outputZip, manifestPath });
    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
    const bytes = fs.readFileSync(outputZip);
    expect(Object.keys(unzipSync(bytes))).toEqual(['index.html']);
    expect(manifest.zip).toEqual({
      fileName: 'export.zip', compressedBytes: bytes.length, unpackedBytes: 17, entryCount: 1,
      sha256: createHash('sha256').update(bytes).digest('hex'),
    });
    expect(new Date(manifest.createdAtUtc).toISOString()).toBe(manifest.createdAtUtc);
    expect(manifest.tools.node).toBe(process.version);
    for (const name of ['vite', 'fflate']) {
      const pkg = JSON.parse(fs.readFileSync(`node_modules/${name}/package.json`, 'utf8'));
      expect(manifest.tools[name]).toBe(pkg.version);
    }
    expect(manifest).toHaveProperty('commitSha');
    expect(manifest).toHaveProperty('gitDirty');
    expect(createReleaseManifest({ outputZip, result, cwd: dir })).toMatchObject({
      commitSha: null, gitDirty: null, zip: manifest.zip,
    });
  });

  it('rejects manifest paths inside the source, via aliases or over the ZIP', () => {
    const alias = path.join(dir, 'alias');
    fs.symlinkSync(sourceDir, alias, 'dir');
    for (const manifestPath of [sourceDir, path.join(sourceDir, 'manifest.json'),
      path.join(alias, 'nested/manifest.json'), outputZip]) {
      expect(() => packageItch({ sourceDir, outputZip, manifestPath })).toThrow(/Manifest/);
    }
    expect(fs.existsSync(outputZip)).toBe(false);
    expect(fs.readdirSync(sourceDir)).toEqual(['index.html']);
  });

  it('defaults to a sibling CLI manifest and supports an override or opt-out', () => {
    const script = path.resolve('scripts/package-itch.mjs');
    const run = (...args: string[]) => execFileSync(process.execPath, [script, sourceDir, outputZip, ...args],
      { cwd: dir, encoding: 'utf8' });
    run('--no-manifest');
    expect(fs.readdirSync(dir).sort()).toEqual(['build', 'export.zip']);
    run('--manifest', 'private.json');
    expect(fs.existsSync(path.join(dir, 'private.json'))).toBe(true);
    const stdout = run();
    const manifest = JSON.parse(fs.readFileSync(path.join(dir, 'manifest.json'), 'utf8'));
    expect(stdout).toContain(`SHA-256: ${manifest.zip.sha256}`);
  });

  it('rejects a real ZIP renamed to data.bin', () => {
    fs.writeFileSync(path.join(sourceDir, 'data.bin'), zipSync({ file: new Uint8Array() }));
    expect(pack).toThrow(/Nested archive.*ZIP/);
  });

  it.each([
    ['504b0506', 'ZIP'], ['504b0708', 'ZIP'], ['377abcaf271c', '7z'], ['526172211a0700', 'RAR'],
    ['526172211a070100', 'RAR'], ['1f8b', 'GZIP'], ['425a68', 'BZIP2'], ['fd377a585a00', 'XZ'],
  ])('rejects magic %s', (hex, format) => {
    fs.writeFileSync(path.join(sourceDir, 'renamed'), Buffer.from(hex, 'hex'));
    expect(pack).toThrow(new RegExp('Nested archive.*' + format));
  });

  it('detects TAR at offset 257 only', () => {
    const header = Buffer.alloc(512);
    header.write('ustar', 257);
    expect(detectArchiveSignature(header.subarray(1))).toBeNull();
    fs.writeFileSync(path.join(sourceDir, 'data'), header);
    expect(pack).toThrow(/TAR/);
  });

  it('rejects nested archive names regardless of case', () => {
    fs.writeFileSync(path.join(sourceDir, 'empty.TgZ'), '');
    expect(pack).toThrow(/Nested archive/);
  });

  it('rejects symlinks', () => {
    fs.symlinkSync('index.html', path.join(sourceDir, 'link'));
    expect(pack).toThrow(/Symlink/);
  });

  it('checks root and file sizes before looking at payloads', () => {
    fs.renameSync(path.join(sourceDir, 'index.html'), path.join(sourceDir, 'data'));
    fs.writeFileSync(path.join(sourceDir, 'data'), Buffer.from('1f8b', 'hex'));
    expect(pack).toThrow(/Missing root/);
    fs.writeFileSync(path.join(sourceDir, 'index.html'), '');
    fs.truncateSync(path.join(sourceDir, 'index.html'), 512 * MiB + 1);
    expect(pack).toThrow(/512 MiB/);
  });

  it('round-trips multi-chunk and empty files and preserves the last good ZIP on overflow', () => {
    const data = randomBytes(170000);
    data.fill(0, 0, 512);
    fs.mkdirSync(path.join(sourceDir, 'assets'));
    fs.writeFileSync(path.join(sourceDir, 'assets/a.bin'), data);
    fs.writeFileSync(path.join(sourceDir, 'empty'), '');
    const result = pack();
    const bytes = fs.readFileSync(outputZip);
    expect(inspectZipBuffer(bytes)).toEqual(result);
    expect(result.compressed).toBe(bytes.length);
    const files = unzipSync(bytes);
    expect(Buffer.from(files['assets/a.bin']).equals(data)).toBe(true);
    expect(files.empty).toHaveLength(0);
    expect(() => packageItch({ sourceDir, outputZip, maxCompressedBytes: 100 })).toThrow(/Compressed/);
    expect(fs.readFileSync(outputZip).equals(bytes)).toBe(true);
    expect(fs.readdirSync(dir).sort()).toEqual(['build', 'export.zip']);
  });
});

describe('ZIP inspection', () => {
  const make = (name = 'index.html', level: 0 | 6 = 6) =>
    Buffer.from(zipSync({ [name]: new Uint8Array(100) }, { level }));

  it('accepts stored and Deflate only', () => {
    expect(inspectZipBuffer(make('index.html', 0)).entries[0].method).toBe(0);
    expect(inspectZipBuffer(make()).entries[0].method).toBe(8);
  });

  it.each(['../evil', '/absolute', 'a/../evil', 'a\\..\\evil', 'C:/evil'])('rejects %s', name => {
    expect(() => inspectZipBuffer(make(name))).toThrow(/Unsafe/);
  });

  it('requires a root index.html and consistent entry count', () => {
    expect(() => inspectZipBuffer(make('dist/index.html'))).toThrow(/Missing root/);
    const bytes = make();
    bytes.writeUInt16LE(2, bytes.length - 12);
    expect(() => inspectZipBuffer(bytes)).toThrow(/count/);
  });

  it.each([[8, 1, /Encrypted/], [10, 12, /compression/]] as const)('rejects invalid field %i', (field, value, error) => {
    const bytes = make();
    bytes.writeUInt16LE(value, bytes.readUInt32LE(bytes.length - 6) + field);
    expect(() => inspectZipBuffer(bytes)).toThrow(error);
  });
});
