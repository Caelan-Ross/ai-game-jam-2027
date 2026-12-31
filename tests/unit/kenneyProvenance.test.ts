import fs from 'node:fs';
import path from 'node:path';
import { expect, it } from 'vitest';

const root = path.resolve('assets/third-party/kenney');
const packs = [
  ['particle-pack', 'Particle Pack', 80, '.png'],
  ['prototype-textures', 'Prototype Textures', 39, '.png'],
  ['interface-sounds', 'Interface Sounds', 100, '.ogg'],
  ['impact-sounds', 'Impact Sounds', 130, '.ogg'],
] as const;

it('keeps Kenney license and provenance aligned with the vendored files', () => {
  const records = JSON.parse(fs.readFileSync(path.join(root, 'PROVENANCE.json'), 'utf8'));
  const license = fs.readFileSync(path.join(root, 'LICENSE.txt'), 'utf8');
  const expected = packs.map(([slug]) => slug).sort();
  expect(Object.keys(records).sort()).toEqual(expected);
  expect(fs.readdirSync(root).sort()).toEqual(['LICENSE.txt', 'PROVENANCE.json', ...expected]);
  expect(license).toContain('CC0 1.0');
  let total = 0;
  for (const [slug, name, fileCount, extension] of packs) {
    const sourceUrl = `https://kenney.nl/assets/${slug}`;
    const licenseUrl = 'https://creativecommons.org/publicdomain/zero/1.0/';
    expect(records[slug]).toMatchObject({
      name, sourceUrl, fileCount, extension, license: 'CC0 1.0', licenseUrl,
      acquiredAtCst: '2026-12-30 20:48 CST', acquiredAtUtc: '2026-12-31T02:48Z',
    });
    for (const text of [name, sourceUrl, licenseUrl]) expect(license).toContain(text);
    const files = fs.readdirSync(path.join(root, slug), { recursive: true, withFileTypes: true })
      .filter(entry => !entry.isDirectory());
    expect(files).toHaveLength(fileCount);
    expect(files.every(entry => entry.isFile() && path.extname(entry.name) === extension)).toBe(true);
    total += files.length;
  }
  expect(total).toBe(349);
});

it('contains no references to Castle Kit in names or contents', () => {
  for (const entry of fs.readdirSync(root, { recursive: true, withFileTypes: true })) {
    expect(entry.name).not.toMatch(/castle kit/i);
    if (entry.isFile()) {
      const file = path.join(entry.parentPath, entry.name);
      expect(fs.readFileSync(file, 'latin1'), file).not.toMatch(/castle kit/i);
    }
  }
});
