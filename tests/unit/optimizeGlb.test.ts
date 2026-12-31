import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Document, NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { afterEach, beforeEach, expect, it } from 'vitest';
// @ts-expect-error Standalone ESM utility.
import { assetBytes, optimizeAsset } from '../../scripts/optimize-glb.mjs';

const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
let dir: string;
beforeEach(() => { dir = fs.mkdtempSync(path.join(os.tmpdir(), 'optimize-')); });
afterEach(() => fs.rmSync(dir, { recursive: true, force: true }));

function triangle() {
  const doc = new Document();
  const positions = doc.createAccessor().setBuffer(doc.createBuffer()).setType('VEC3')
    .setArray(new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0]));
  const mesh = doc.createMesh().addPrimitive(doc.createPrimitive().setAttribute('POSITION', positions));
  doc.createScene().addChild(doc.createNode().setMesh(mesh));
  return doc;
}

async function expectReadableTriangle(file: string) {
  const doc = await io.read(file);
  const positions = doc.getRoot().listMeshes()[0].listPrimitives()[0].getAttribute('POSITION')!;
  expect(positions.getCount()).toBe(3);
  expect(positions.getArray()!.every(Number.isFinite)).toBe(true);
}

function snapshot() {
  return new Map(fs.readdirSync(dir).map(name => [name, fs.readFileSync(path.join(dir, name))]));
}

it.each([
  ['mesh.GLTF', 'mesh.bin'],
  ['triangle.gltf', 'triangle.opt.0.bin'],
  ['test.gltf', 'test.bin'],
])('preserves the source and existing siblings of %s', async (name, uri) => {
  const input = path.join(dir, name);
  const doc = triangle();
  doc.getRoot().listBuffers()[0].setURI(uri);
  await io.write(input, doc);
  if (name === 'test.gltf') fs.writeFileSync(path.join(dir, 'test.opt.0.bin'), 'unrelated');
  const before = snapshot();
  const { output } = await optimizeAsset(input);
  for (const [file, bytes] of before) expect(fs.readFileSync(path.join(dir, file))).toEqual(bytes);
  const sidecar = JSON.parse(fs.readFileSync(output, 'utf8')).buffers[0].uri;
  expect(before.has(decodeURIComponent(sidecar))).toBe(false);
  await expectReadableTriangle(input);
  await expectReadableTriangle(output);
});

it('writes uppercase GLB as binary without external buffers', async () => {
  const input = path.join(dir, 'mesh.GLB');
  fs.writeFileSync(input, await io.writeBinary(triangle()));
  const { output } = await optimizeAsset(input);
  expect(fs.readFileSync(output).toString('ascii', 0, 4)).toBe('glTF');
  expect(fs.readdirSync(dir).sort()).toEqual(['mesh.GLB', 'mesh.opt.GLB']);
  await expectReadableTriangle(output);
});

it('skips dangling links and preserves earlier sidecars when optimizing again', async () => {
  const input = path.join(dir, 'mesh.gltf');
  await io.write(input, triangle());
  const link = path.join(dir, 'mesh.opt.0.bin');
  fs.symlinkSync('missing.bin', link);
  const { output } = await optimizeAsset(input);
  const buffer = () => JSON.parse(fs.readFileSync(output, 'utf8')).buffers[0].uri;
  const first = path.join(dir, buffer());
  const bytes = fs.readFileSync(first);
  await optimizeAsset(input);
  expect(fs.readlinkSync(link)).toBe('missing.bin');
  expect(fs.existsSync(path.join(dir, 'missing.bin'))).toBe(false);
  expect(path.join(dir, buffer())).not.toBe(first);
  expect(fs.readFileSync(first)).toEqual(bytes);
  await expectReadableTriangle(output);
});

it('rejects source paths, aliases and unsupported extensions before writing', async () => {
  const input = path.join(dir, 'source.gltf');
  const doc = triangle();
  doc.getRoot().listBuffers()[0].setURI('data%20file.glb');
  await io.write(input, doc);
  fs.linkSync(input, path.join(dir, 'alias.glb'));
  const before = snapshot();
  for (const file of ['source.gltf', 'data file.glb', 'alias.glb', 'bad.txt']) {
    await expect(optimizeAsset(input, path.join(dir, file))).rejects.toThrow(/source|extension/i);
    expect(snapshot()).toEqual(before);
  }
  await expect(optimizeAsset(path.join(dir, 'bad.txt'))).rejects.toThrow(/extension/i);
});

it('preserves existing image and buffer sidecars even for encoded output names', async () => {
  const doc = triangle();
  const texture = doc.createTexture().setURI('source.png').setMimeType('image/png')
    .setImage(Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=', 'base64'));
  const uv = doc.createAccessor().setBuffer(doc.getRoot().listBuffers()[0]).setType('VEC2')
    .setArray(new Float32Array([0, 0, 1, 0, 0, 1]));
  doc.getRoot().listMeshes()[0].listPrimitives()[0].setAttribute('TEXCOORD_0', uv)
    .setMaterial(doc.createMaterial().setOcclusionTexture(texture));
  const input = path.join(dir, 'source.gltf');
  await io.write(input, doc);
  fs.writeFileSync(path.join(dir, 'my mesh.0.png'), 'unrelated image');
  fs.writeFileSync(path.join(dir, 'my mesh.0.bin'), 'unrelated buffer');
  fs.linkSync(path.join(dir, 'source.png'), path.join(dir, 'image-alias.glb'));
  const before = snapshot();
  await expect(optimizeAsset(input, path.join(dir, 'image-alias.glb'))).rejects.toThrow(/source/);
  const output = path.join(dir, 'my mesh.gltf');
  await optimizeAsset(input, output);
  for (const [file, bytes] of before) expect(fs.readFileSync(path.join(dir, file))).toEqual(bytes);
  const result = await io.read(output);
  expect(result.getRoot().listTextures()[0].getImage()).toEqual(texture.getImage());
  await expectReadableTriangle(output);
});

it('optimizes a GLB via CLI and keeps a readable mesh', async () => {
  const input = path.join(dir, 'triangle.glb');
  await io.write(input, triangle());
  execFileSync(process.execPath, ['scripts/optimize-glb.mjs', input]);
  const result = await io.read(path.join(dir, 'triangle.opt.glb'));
  const primitive = result.getRoot().listMeshes()[0].listPrimitives()[0];
  expect(primitive.getAttribute('POSITION')?.getCount()).toBe(3);
});

it('counts both input and output .bin sidecars', async () => {
  const input = path.join(dir, 'input.gltf');
  const output = path.join(dir, 'input.opt.gltf');
  await io.write(input, triangle());
  const total = (file: string) => {
    const uri = JSON.parse(fs.readFileSync(file, 'utf8')).buffers[0].uri;
    expect(uri).toMatch(/\.bin$/);
    return fs.statSync(file).size + fs.statSync(path.join(path.dirname(file), uri)).size;
  };
  const before = total(input);
  const sidecar = path.join(dir, 'input.bin');
  const original = fs.readFileSync(sidecar);
  const result = await optimizeAsset(input);
  expect(fs.readFileSync(sidecar)).toEqual(original);
  expect(result.beforeBytes).toBe(before);
  expect(result.afterBytes).toBe(total(output));
  expect((await io.read(output)).getRoot().listMeshes()).toHaveLength(1);
});

it('counts shared, URI-encoded images once and skips embedded data', () => {
  const file = path.join(dir, 'fixture.gltf');
  fs.writeFileSync(path.join(dir, 'shared image.png'), Buffer.alloc(23));
  fs.writeFileSync(file, JSON.stringify({
    images: [{ uri: 'shared%20image.png' }, { uri: './shared%20image.png' }, { uri: 'data:image/png;base64,AA==' }],
  }));
  expect(assetBytes(file)).toBe(fs.statSync(file).size + 23);
});
