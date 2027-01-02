import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { PassThrough, Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { createInflateRaw, crc32 } from 'node:zlib';
import { build, preview } from 'vite';
// @ts-expect-error Standalone ESM utility.
import { inspectZipFile, packageItch } from '../../scripts/package-itch.mjs';

async function buildFixture(dir: string) {
  await build({
    configFile: false, publicDir: false, logLevel: 'error',
    build: {
      outDir: dir,
      lib: { entry: 'tests/e2e/fixture.ts', formats: ['es'], fileName: () => 'fixture.js' },
    },
  });
  fs.writeFileSync(path.join(dir, 'index.html'), `<!doctype html><link rel="icon" href="data:,"><meta charset="utf-8">
    <style>body { margin: 0 } canvas { display: block }</style>
    <canvas tabindex="0"></canvas><script type="module" src="./fixture.js"></script>`);
}

// Extract sequentially and verify both actual length and CRC without buffering the ZIP.
async function extract(zip: string, target: string) {
  for (const entry of inspectZipFile(zip).entries) {
    const { name, dataOffset, compressedSize, method, size, crc } = entry;
    if (name.endsWith('/')) continue;
    const file = path.join(target, name);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    const source = compressedSize === 0 ? Readable.from([]) : fs.createReadStream(zip, {
      start: dataOffset, end: dataOffset + compressedSize - 1,
    });
    let bytes = 0;
    let checksum = 0;
    await pipeline(source, method === 8 ? createInflateRaw() : new PassThrough(),
      async function* verify(chunks) {
        for await (const chunk of chunks) {
          bytes += chunk.length;
          if (bytes > size) throw new Error(`Oversized ZIP payload: ${name}`);
          checksum = crc32(chunk, checksum);
          yield chunk;
        }
      }, fs.createWriteStream(file, { flags: 'wx' }));
    if (bytes !== size || checksum !== crc) throw new Error(`Corrupt ZIP payload: ${name}`);
  }
}

export async function startSandbox(useExport: boolean) {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'browser-zip-'));
  const clean = () => fs.rmSync(temp, { recursive: true, force: true });
  try {
    let zip = 'release/game-html5.zip';
    if (!useExport || !fs.existsSync(zip)) {
      const hasBuild = useExport && fs.existsSync('dist/index.html');
      if (useExport && !hasBuild && fs.existsSync('index.html')) {
        throw new Error('Missing export. Run npm run build and npm run package:itch first.');
      }
      const sourceDir = hasBuild ? 'dist' : path.join(temp, 'fixture');
      if (!hasBuild) await buildFixture(sourceDir);
      zip = path.join(temp, 'test.zip');
      packageItch({ sourceDir, outputZip: zip });
      console.info(`Testing temporary ZIP from ${hasBuild ? 'dist' : 'generic fixture'}`);
    } else {
      console.info(`Testing ${zip}`);
    }

    const root = path.join(temp, 'site');
    await extract(zip, path.join(root, 'nested/game'));
    // The export smoke test verifies range asset decodes inside the opaque iframe.
    const entry = '/nested/game/index.html' + (useExport ? '?dev=1&space=range' : '');
    fs.writeFileSync(path.join(root, 'index.html'), `<!doctype html><link rel="icon" href="data:,">
      <iframe sandbox="allow-scripts" width="960" height="540"
        src="${entry}"></iframe>`);
    const server = await preview({
      configFile: false, root: temp, build: { outDir: root }, appType: 'mpa',
      // The sandbox has an opaque origin. Let its module scripts load.
      preview: { host: '127.0.0.1', port: 0, cors: { origin: 'null' } },
    });
    const origin = new URL(server.resolvedUrls!.local[0]).origin;
    return {
      origin, url: origin + entry,
      async close() {
        try { await server.close(); } finally { clean(); }
      },
    };
  } catch (error) {
    clean();
    throw error;
  }
}
