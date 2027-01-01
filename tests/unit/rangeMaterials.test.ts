import * as T from 'three';
import sharp from 'sharp';
import { expect, it, vi } from 'vitest';
import { CAN_OFFSETS } from '../../src/sim';
import { makeCan } from '../../src/render/yard/targets';
import { atlasSize, atlasRect } from '../../src/render/materials/textures';
import {
  createGroundMaterial, createTreadMaterial, disposeObjectTree, disposeSurface,
  paintGeometry, PALETTE, preloadRangeMaterials, surface, weatheredMaterial,
} from '../../src/render/lowPolyFactory';

it('bakes distinct dielectric paint, oxidized pits and bare metal into the shipped ORM texture', async () => {
  const { data, info } = await sharp('assets/authored/range/range-orm.webp').removeAlpha()
    .raw().toBuffer({ resolveWithObject: true });
  expect(info).toMatchObject({ width: atlasSize, height: atlasSize, channels: 3 });
  const channels = (slot: number) => {
    const { x, y, width, height } = atlasRect(slot);
    const ao: number[] = [], roughness: number[] = [], metal: number[] = [];
    let bare = 0;
    for (let v = y; v < y+height; v+=7) for (let u = x; u < x+width; u+=7) {
      const i = (v*atlasSize + u)*3;
      ao.push(data[i]/255);
      roughness.push(data[i+1]/255);
      metal.push(data[i+2]/255);
      if (data[i+2] > 0.93*255 && data[i+1] < 0.37*255) bare++;
    }
    const median = (values: number[]) => values.sort((a,b) => a-b)[Math.floor(values.length/2)];
    return { minAO: Math.min(...ao), r: median(roughness), m: median(metal), exposed: bare/ao.length };
  };
  for (const [name, minR, maxR, minM, maxM] of [
    ['polished',0.30,0.34,0.90,1], ['steel',0.38,0.55,0.80,1],
    ['yellow',0.65,0.8,0,0.1], ['red',0.65,0.8,0,0.1], ['rust',0.8,0.95,0,0.15],
    ['timber',0.7,0.9,0,0], ['leather',0.7,0.9,0,0], ['cloth',0.7,0.9,0,0],
  ] as const) {
    const { r, m } = channels(surface[name]);
    expect(r, name).toBeGreaterThanOrEqual(minR);
    expect(r, name).toBeLessThanOrEqual(maxR);
    expect(m, name).toBeGreaterThanOrEqual(minM);
    expect(m, name).toBeLessThanOrEqual(maxM);
  }
  // Exposed chips occupy a minority of the plate. The four deeper tally cuts
  // reveal more bright metal and occlude more light than the adjacent paint.
  const paint = channels(surface.yellow), tally = channels(surface.tally);
  expect(paint.exposed).toBeGreaterThan(0.02);
  expect(paint.exposed).toBeLessThan(0.15);
  expect(tally.exposed).toBeGreaterThan(paint.exposed);
  expect(tally.minAO).toBeLessThan(0.5);
  expect(channels(surface.rust).minAO).toBeLessThan(0.7);
});

it('retains red enamel and 50 mm ivory faces on every can, including the guard inset', () => {
  const plain = atlasRect(surface.plain);
  const sample = (mesh: T.Mesh, x: number, y: number) => {
    const ray = new T.Raycaster(new T.Vector3(x,y,1),new T.Vector3(0,0,-1));
    const [hit] = ray.intersectObject(mesh);
    const { color } = mesh.geometry.attributes;
    const u = hit.uv!.x * atlasSize, v = (1-hit.uv!.y) * atlasSize;
    expect(u).toBeGreaterThanOrEqual(plain.x);
    expect(u).toBeLessThanOrEqual(plain.x + plain.width);
    expect(v).toBeGreaterThanOrEqual(plain.y);
    expect(v).toBeLessThanOrEqual(plain.y + plain.height);
    return new T.Color().fromBufferAttribute(color,hit.face!.a);
  };
  const luminance = (c: T.Color) => 0.2126*c.r + 0.7152*c.g + 0.0722*c.b;
  expect(PALETTE.canStripe).not.toBe(PALETTE.rail);
  for (const i of CAN_OFFSETS.keys()) {
    const { group, shield } = makeCan(i);
    const shell = group.getObjectByName('enamel-can') as T.Mesh;
    const red = sample(shell,0.01,0);
    expect(red.getHex()).toBe(PALETTE.canStripe);
    // Albedo guardrail against the sampled dark backstop and west mural.
    // End-to-end capture additionally covers fill, ink and tone mapping.
    for (const rgb of [0x171414,0x231f1d]) {
      expect((luminance(red)+0.05)/(luminance(new T.Color(rgb))+0.05)).toBeGreaterThanOrEqual(3.5);
    }
    for (const side of [-1,1]) {
      for (const h of [0.071,0.119]) {
        const ring = sample(shell,0.01,side*h);
        expect((luminance(ring)+0.05)/(luminance(red)+0.05)).toBeGreaterThanOrEqual(3.5);
      }
    }
    if (i === CAN_OFFSETS.length-1) {
      expect(sample(shield,0,0).getHex()).toBe(PALETTE.canStripe);
      expect(sample(shield,0.059,0).getHex()).toBe(PALETTE.ivory);
    }
    disposeObjectTree(group);
  }
});

it.each([surface.saw, surface.kin])('keeps light lettering and dark ground in optics cell %i at hip size', async slot => {
  const { x:left, y:top, width, height } = atlasRect(slot);
  const bytes = await sharp('assets/authored/range/range-color.webp')
    .extract({left,top,width,height}).resize(52,17,{fit:'fill'}).greyscale().raw().toBuffer();
  if (slot === surface.saw) {
    // Sample the lettering alone, excluding the amber arrow and oxide trim.
    // The ochre strokes must resolve at hip size without reverting to chalk.
    const strokes = bytes.subarray(3*52,11*52);
    expect(strokes.filter(value => value > 125).length).toBeGreaterThan(80);
    expect(strokes.filter(value => value > 185).length).toBeLessThan(8);
  } else {
    expect(bytes.filter(value => value > 165).length).toBeGreaterThan(80);
  }
  expect(bytes.filter(value => value < 75).length).toBeGreaterThan(110);
});

it('gives unlabelled machined parts and bindings their physical finish', () => {
  for (const [name, slot] of [
    ['nickel',surface.polished], ['brass',surface.polished], ['copper',surface.steel],
    ['gunmetal',surface.steel], ['rust',surface.rust], ['tape',surface.cloth],
  ] as const) {
    const g = new T.PlaneGeometry(1,1);
    paintGeometry(g, PALETTE[name]);
    const { uv } = g.attributes;
    const rect = atlasRect(slot);
    expect(uv.getX(0)*atlasSize, name).toBeCloseTo(rect.x, 2);
    expect((1-uv.getY(0))*atlasSize, name).toBeCloseTo(rect.y, 2);
    g.dispose();
  }
});

it('keeps every box face in its atlas cell, including bevels projected from local space', () => {
  for (const slot of Object.values(surface)) {
    const g = new T.BoxGeometry(0.7, 0.1, 1).rotateZ(Math.PI / 4);
    paintGeometry(g, 0xffffff, slot, true);
    const uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) {
      const { x, y, width, height } = atlasRect(slot);
      const u = uv.getX(i) * atlasSize, v = (1 - uv.getY(i)) * atlasSize;
      expect(u).toBeGreaterThanOrEqual(x - 0.001);
      expect(u).toBeLessThanOrEqual(x + width + 0.001);
      expect(v).toBeGreaterThanOrEqual(y - 0.001);
      expect(v).toBeLessThanOrEqual(y + height + 0.001);
    }
    g.dispose();
  }
});

it('retries failed decodes, shares the successful preload and releases independent PBR maps once', async () => {
  await preloadRangeMaterials();
  expect(weatheredMaterial().map).toBeNull();
  const decode = vi.fn().mockRejectedValueOnce(new Error('bad image')).mockResolvedValue(undefined);
  vi.stubGlobal('Image', class { decode = decode; });
  vi.stubGlobal('document', { createElement: () => ({ getContext: () => ({ drawImage: vi.fn() }) }) });

  await expect(preloadRangeMaterials()).rejects.toThrow(/decode required range texture/);
  expect(weatheredMaterial().map).toBeNull();
  decode.mockClear();
  await Promise.all([preloadRangeMaterials(), preloadRangeMaterials()]);
  expect(decode).toHaveBeenCalledTimes(10);

  const a = weatheredMaterial(), b = weatheredMaterial();
  expect(a.roughnessMap).toBe(a.metalnessMap);
  expect(a.roughnessMap).toBe(a.aoMap);
  expect(a.bumpMap).toBeNull();
  expect(a.map).toBe(b.map);
  expect(a.normalMap).toBe(b.normalMap);
  expect(a.aoMap).toBe(b.aoMap);
  const ground = createGroundMaterial(), tread = createTreadMaterial();
  expect(ground.normalScale.toArray()).toEqual([1.35, 1.35]);
  const maps = [a, ground, tread].flatMap(mat => {
    expect(mat.map?.colorSpace).toBe(T.SRGBColorSpace);
    expect(mat.normalMap?.colorSpace).toBe(T.NoColorSpace);
    expect(mat.roughnessMap?.colorSpace).toBe(T.NoColorSpace);
    expect(mat.map?.repeat).toEqual(mat.normalMap?.repeat);
    expect(mat.map?.repeat).toEqual(mat.roughnessMap?.repeat);
    return [mat.map!, mat.normalMap!, mat.roughnessMap!];
  });
  expect(new Set(maps).size).toBe(9);
  const releases = maps.map(map => vi.spyOn(map, 'dispose'));
  disposeSurface(a);
  for (const release of releases) expect(release).not.toHaveBeenCalled();
  for (const mat of [b, ground, tread]) disposeSurface(mat);
  for (const release of releases) expect(release).toHaveBeenCalledTimes(1);
});
