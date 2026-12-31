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
