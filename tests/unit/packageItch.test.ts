import { execFileSync } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { unzipSync, zipSync } from 'fflate';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
// @ts-expect-error Standalone ESM utility.
import { createReleaseManifest, detectArchiveSignature, inspectZipBuffer, inspectZipFile, packageItch, validateSourceMetadata } from '../../scripts/package-itch.mjs';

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

  const run = (...args: string[]) => execFileSync(process.execPath,
    [path.resolve('scripts/package-itch.mjs'), sourceDir, ...args],
    { cwd: dir, encoding: 'utf8', stdio: 'pipe' });

  it('defaults to a ZIP-specific CLI manifest and supports an override or opt-out', () => {
    run(outputZip, '--no-manifest');
    expect(fs.readdirSync(dir).sort()).toEqual(['build', 'export.zip']);
    run(outputZip, '--manifest', 'private.json');
    expect(fs.existsSync(path.join(dir, 'private.json'))).toBe(true);
    const stdout = run(outputZip);
    const manifest = JSON.parse(fs.readFileSync(outputZip + '.manifest.json', 'utf8'));
    expect(stdout).toContain(`SHA-256: ${manifest.zip.sha256}`);
  });

  it('updates the documented release pair on repeated default packaging', () => {
    const zip = path.join(dir, 'release/game-html5.zip');
    const manifest = path.join(dir, 'release/manifest.json');
    run();
    const first = JSON.parse(fs.readFileSync(manifest, 'utf8'));
    expect(first.zip.fileName).toBe('game-html5.zip');
    fs.writeFileSync(path.join(sourceDir, 'index.html'), 'second build');
    run(zip);
    const second = JSON.parse(fs.readFileSync(manifest, 'utf8'));
    expect(second.zip.sha256).not.toBe(first.zip.sha256);
    expect(second.zip.sha256).toBe(createHash('sha256').update(fs.readFileSync(zip)).digest('hex'));
  });

  it('keeps both custom ZIP manifests alongside an unrelated web manifest', () => {
    const web = path.join(dir, 'manifest.json');
    fs.writeFileSync(web, '{"name":"app"}');
    run('first.zip');
    const first = fs.readFileSync(path.join(dir, 'first.zip.manifest.json'), 'utf8');
    run('second.zip');
    expect(fs.readFileSync(web, 'utf8')).toBe('{"name":"app"}');
    expect(fs.readFileSync(path.join(dir, 'first.zip.manifest.json'), 'utf8')).toBe(first);
    expect(JSON.parse(first).zip.fileName).toBe('first.zip');
    expect(JSON.parse(fs.readFileSync(path.join(dir, 'second.zip.manifest.json'), 'utf8')).zip.fileName)
      .toBe('second.zip');
  });

  it.each([
    '{"name":"app"}', 'not JSON', '{"zip":{"fileName":"game-html5.zip"}}',
  ])('protects unrelated release manifests containing %s', contents => {
    const manifestPath = path.join(dir, 'release/manifest.json');
    const zip = path.join(dir, 'release/game-html5.zip');
    fs.mkdirSync(path.dirname(zip));
    fs.writeFileSync(manifestPath, contents);
    fs.writeFileSync(zip, 'previous ZIP');
    expect(() => run()).toThrow(/overwrite-manifest/);
    expect(fs.readFileSync(manifestPath, 'utf8')).toBe(contents);
    expect(fs.readFileSync(zip, 'utf8')).toBe('previous ZIP');
    const result = packageItch({ sourceDir, outputZip: zip, manifestPath, overwriteManifest: true });
    expect(JSON.parse(fs.readFileSync(manifestPath, 'utf8'))).toEqual(result.manifest);
  });

  it('protects even a matching manifest above 64 KiB and accepts one at the limit', () => {
    const manifestPath = path.join(dir, 'manifest.json');
    const build = () => packageItch({ sourceDir, outputZip, manifestPath });
    build();
    const padded = fs.readFileSync(manifestPath, 'utf8').padEnd(64 * 1024);
    fs.writeFileSync(manifestPath, padded + ' ');
    const previous = fs.readFileSync(outputZip);
    fs.writeFileSync(path.join(sourceDir, 'index.html'), 'new build');
    expect(build).toThrow(/overwrite-manifest/);
    expect(fs.readFileSync(manifestPath, 'utf8')).toBe(padded + ' ');
    expect(fs.readFileSync(outputZip)).toEqual(previous);
    fs.writeFileSync(manifestPath, padded);
    expect(build().manifest.zip.unpackedBytes).toBe(9);
  });

  it('requires explicit authorization to reuse a different ZIP’s manifest', () => {
    const shared = path.join(dir, 'shared.json');
    run('first.zip', '--manifest', shared);
    const previous = fs.readFileSync(shared);
    expect(() => run('second.zip', '--manifest', shared)).toThrow(/overwrite-manifest/);
    expect(fs.readFileSync(shared)).toEqual(previous);
    expect(fs.existsSync(path.join(dir, 'second.zip'))).toBe(false);
    run('second.zip', '--manifest', shared, '--overwrite-manifest');
    expect(JSON.parse(fs.readFileSync(shared, 'utf8')).zip.fileName).toBe('second.zip');
  });

  it('rejects a real ZIP renamed to data.bin', () => {
    fs.writeFileSync(path.join(sourceDir, 'data.bin'), zipSync({ file: new Uint8Array() }));
    expect(pack).toThrow(/Nested archive.*ZIP/);
  });

  it.each([
    ['504b0506', 'ZIP'], ['504b0708', 'ZIP'], ['377abcaf271c', '7z'], ['526172211a0700', 'RAR'],
    ['526172211a070100', 'RAR'], ['1f8b', 'GZIP'], ['425a68', 'BZIP2'], ['fd377a585a00', 'XZ'],
    ['28b52ffd2000010000', 'ZSTD'], ['502a4d1800000000', 'ZSTD'], ['5f2a4d1800000000', 'ZSTD'],
    ['04224d18', 'LZ4'], ['4d534346', 'CAB'],
  ])('rejects magic %s', (hex, format) => {
    fs.writeFileSync(outputZip, 'previous');
    fs.writeFileSync(path.join(sourceDir, 'payload.bin'), Buffer.from(hex, 'hex'));
    expect(pack).toThrow(new RegExp('Nested archive.*' + format));
    expect(fs.readFileSync(outputZip, 'utf8')).toBe('previous');
  });

  it('detects TAR at offset 257 only', () => {
    const header = Buffer.alloc(512);
    header.write('ustar', 257);
    expect(detectArchiveSignature(header.subarray(1))).toBeNull();
    fs.writeFileSync(path.join(sourceDir, 'data'), header);
    expect(pack).toThrow(/TAR/);
  });

  it.each([
    'empty.TgZ', 'backup.tar.zst', 'data.zst', 'data.ZSTD', 'archive.tzst', 'archive.tbz',
    'archive.tbz2', 'archive.txz', 'data.lz4', 'data.lzma', 'data.cab',
  ])('rejects nested archive name %s without replacing the output', name => {
    fs.writeFileSync(outputZip, 'previous');
    fs.writeFileSync(path.join(sourceDir, name), '');
    expect(pack).toThrow(/Nested archive/);
    expect(fs.readFileSync(outputZip, 'utf8')).toBe('previous');
  });

  it.each([
    'img', 'ISO', 'Dmg', 'vhd', 'vhdx', 'vmdk', 'vdi', 'qcow', 'qcow2', 'udf', 'toast',
    'nrg', 'mdf', 'cdr', 'ova', 'ovf', 'wim', 'squashfs', 'sfs', 'ext2', 'ext3', 'ext4',
  ])('rejects disk image names ending in .%s before reading data', extension => {
    const name = 'disk.' + extension;
    fs.writeFileSync(path.join(sourceDir, name), 'x');
    expect(pack).toThrow(/Disk image prohibited/);
    expect(() => inspectZipBuffer(zipSync({ 'index.html': Buffer.alloc(0), [name]: Buffer.alloc(1) })))
      .toThrow(/Disk image prohibited/);
  });

  it.each([
    [0, 'hsqs'], [0, 'sqsh'], [0, 'QFI\xfb'], [0, 'KDMV'], [0, '<<< Oracle VM VirtualBox Disk Image >>>'],
    [0, 'vhdxfile'], [0, 'conectix'], [0, 'MSWIM\0\0\0'], [3, 'NTFS    '], [32, 'NXSB'],
    [512, 'EFI PART'], [1024, 'H+\x00\x04'], [1024, 'HX\x00\x05'],
    [32769, 'CD001'], [34817, 'CD001'], [36865, 'CD001'],
    [32769, 'BEA01'], [32769, 'NSR02'], [32769, 'NSR03'],
    [-512, 'koly'], [-512, 'conectix'], [-511, 'conectix'],
  ] as const)('rejects a renamed disk image with signature at %i (%s)', (offset, signature) => {
    const data = Buffer.alloc(40000);
    data.write(signature, offset < 0 ? data.length + offset : offset, 'latin1');
    fs.writeFileSync(path.join(sourceDir, 'payload.bin'), data);
    expect(pack).toThrow(/Disk image prohibited.*payload.bin/);
    expect(fs.existsSync(outputZip)).toBe(false);
  });

  it.each(['H+', 'HX'])('allows bare 2-byte %s text at offset 1024 without HFS+/HFSX version bytes', token => {
    const data = Buffer.from('a'.repeat(1024) + token + '1;export default 0;');
    fs.writeFileSync(path.join(sourceDir, 'bundle.js'), data);
    expect(pack().entries).toHaveLength(2);
  });

  it.each(['FAT12   ', 'FAT16   ', 'FAT32   '])('requires the boot signature for %s', type => {
    const file = path.join(sourceDir, 'payload.bin');
    const data = Buffer.alloc(512);
    data.write(type, type.startsWith('FAT32') ? 82 : 54);
    fs.writeFileSync(file, data);
    expect(pack().entries).toHaveLength(2);
    data.writeUInt16LE(0xaa55, 510);
    fs.writeFileSync(file, data);
    expect(pack).toThrow(/Disk image prohibited.*FAT/);
  });

  it('rejects a renamed ext image only with plausible superblock fields', () => {
    const file = path.join(sourceDir, 'payload.bin');
    const data = Buffer.alloc(4 * MiB);
    randomBytes(MiB).copy(data, MiB);
    data.writeUInt16LE(0xef53, 1080);
    fs.writeFileSync(file, data);
    expect(pack().entries).toHaveLength(2);
    data.writeUInt32LE(1024, 1024);
    data.writeUInt32LE(4096, 1028);
    data.writeUInt32LE(0, 1048);
    fs.writeFileSync(file, data);
    expect(pack).toThrow(/Disk image prohibited.*ext2/);
  });

  it('stores a highly compressible file and preserves the export if storage exceeds the ZIP budget', () => {
    fs.writeFileSync(path.join(sourceDir, 'index.html'), '<canvas></canvas>'.padEnd(37));
    fs.writeFileSync(path.join(sourceDir, 'zeros.bin'), Buffer.alloc(MiB));
    const result = pack();
    expect(inspectZipFile(outputZip)).toEqual(result);
    expect(result.unpacked).toBe(MiB + 37);
    expect(result.unpacked).toBeLessThanOrEqual(result.compressed * 200);
    expect(result.entries).toContainEqual(expect.objectContaining({
      name: 'zeros.bin', method: 0, compressedSize: MiB,
    }));
    for (const entry of result.entries) expect(entry.size).toBeLessThanOrEqual(entry.compressedSize * 200);
    const bytes = fs.readFileSync(outputZip);
    expect(Buffer.from(unzipSync(bytes)['zeros.bin']).equals(Buffer.alloc(MiB))).toBe(true);
    expect(() => packageItch({ sourceDir, outputZip, maxCompressedBytes: MiB })).toThrow(/Compressed ZIP/);
    expect(fs.readFileSync(outputZip).equals(bytes)).toBe(true);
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
    data.fill(0, 0, 1082);
    data.fill(0, 32768, 37000);
    data.fill(0, data.length - 512);
    fs.mkdirSync(path.join(sourceDir, 'assets'));
    fs.writeFileSync(path.join(sourceDir, 'assets/a.bin'), data);
    fs.writeFileSync(path.join(sourceDir, 'empty'), '');
    const result = pack();
    const bytes = fs.readFileSync(outputZip);
    expect(inspectZipBuffer(bytes)).toEqual(result);
    expect(result.compressed).toBe(bytes.length);
    expect(result.entries).toContainEqual(expect.objectContaining({ name: 'assets/a.bin', method: 8 }));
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

  describe.each(['buffer', 'file'])('expansion limits via %s', mode => {
    function inspect(bytes: Uint8Array) {
      if (mode === 'buffer') return inspectZipBuffer(bytes);
      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'inspect-'));
      try {
        const file = path.join(dir, 'test.zip');
        fs.writeFileSync(file, bytes);
        return inspectZipFile(file);
      } finally {
        fs.rmSync(dir, { recursive: true, force: true });
      }
    }

    it('accepts 200x exactly and rejects one extra byte even with a compliant overall ratio', () => {
      // At level 6 both payloads deflate to 20 bytes.
      const fixture = (size: number) => zipSync({
        'index.html': Buffer.from('<canvas></canvas>'), 'test.bin': Buffer.alloc(size),
      }, { level: 6 });
      expect(inspect(fixture(4000)).entries[1]).toMatchObject({ size: 4000, compressedSize: 20 });
      const over = fixture(4001);
      expect(4001 + 17).toBeLessThan(over.length * 200);
      expect(() => inspect(over)).toThrow(/Entry exceeds 200x expansion limit: test.bin/);
    });

    it('accepts empty stored and deflated files but rejects nonempty entries with zero compressed size', () => {
      for (const level of [0, 6] as const) {
        expect(inspect(zipSync({ 'index.html': Buffer.alloc(0) }, { level })).unpacked).toBe(0);
      }
      const bytes = make();
      bytes.writeUInt32LE(0, bytes.readUInt32LE(bytes.length - 6) + 20);
      expect(() => inspect(bytes)).toThrow(/Entry exceeds 200x/);
    });

    it('checks the overall ratio independently when directory entries claim overlapping data', () => {
      // Ordinary disjoint entries within the per-file limit cannot exceed the overall limit.
      const bytes = Buffer.from(zipSync({ 'index.html': Buffer.alloc(0), data: randomBytes(1024) }));
      const first = bytes.readUInt32LE(bytes.length - 6);
      const second = first + 46 + 'index.html'.length;
      const compressedSize = bytes.readUInt32LE(second + 20);
      bytes.writeUInt32LE(compressedSize, first + 20);
      bytes.writeUInt32LE(compressedSize * 200, first + 24);
      const remaining = (bytes.length - compressedSize) * 200;
      expect(remaining + 1).toBeLessThan(compressedSize * 200);
      bytes.writeUInt32LE(remaining + 1, second + 24);
      expect(() => inspect(bytes)).toThrow(/ZIP exceeds 200x overall expansion limit/);
    });
  });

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
