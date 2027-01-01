/// <reference types="vite/client" />
import * as THREE from 'three';
import base from '../../../assets/authored/range/range-color.webp?url';
import normal from '../../../assets/authored/range/range-normal.webp?url';
import orm from '../../../assets/authored/range/range-orm.webp?url';
import dust from '../../../assets/authored/range/yard-dust.webp?url';
import floorBase from '../../../assets/third-party/polyhaven/textures/concrete_floor_worn_001/diff_1k.jpg?url';
import floorNormal from '../../../assets/third-party/polyhaven/textures/concrete_floor_worn_001/nor_gl_1k.jpg?url';
import floorRough from '../../../assets/third-party/polyhaven/textures/concrete_floor_worn_001/rough_1k.jpg?url';
import treadBase from '../../../assets/third-party/polyhaven/textures/metal_plate/diff_1k.jpg?url';
import treadNormal from '../../../assets/third-party/polyhaven/textures/metal_plate/nor_gl_1k.jpg?url';
import treadRough from '../../../assets/third-party/polyhaven/textures/metal_plate/rough_1k.jpg?url';

const urls = { base, normal, orm, dust, floorBase, floorNormal, floorRough, treadBase, treadNormal, treadRough };
type Source = keyof typeof urls;
let images: Record<Source, HTMLImageElement> | undefined;
let pending: Promise<void> | undefined;

// Vite emits relative file URLs, including under an opaque-origin game iframe.
// Decode in parallel and publish the set atomically. A retry after failure
// starts cleanly. Node simulation tests don't need a DOM or a WebGL context.
export async function preloadRangeMaterials(): Promise<void> {
  if (typeof document === 'undefined' || images) return;
  pending ??= (async () => {
    const loaded = {} as Record<Source, HTMLImageElement>;
    await Promise.all((Object.keys(urls) as Source[]).map(async key => {
      const image = new Image();
      image.crossOrigin = 'anonymous';
      image.src = urls[key];
      try {
        await image.decode();
      } catch (cause) {
        throw new Error(`Could not decode required range texture ${urls[key]}`, { cause });
      }
      loaded[key] = image;
    }));
    images = loaded;
  })().finally(() => { pending = undefined; });
  return pending;
}

function texture(key: Source, srgb = false): THREE.Texture {
  const map = new THREE.Texture(images![key]);
  map.name = key;
  map.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  map.needsUpdate = true;
  return map;
}

export const surface = {
  steel: 0, yellow: 1, timber: 2, sheet: 3,
  girder: 4, plain: 5, saw: 6, kin: 7,
  polished: 8, rust: 9, leather: 10, cloth: 11,
  tally: 12, skin: 13, graffiti: 14, graffitiAlt: 15,
  red: 16, hook: 17,
} as const;

// Matches scripts/range-materials/generate.mjs. Edge-dilated gutters protect
// adjacent materials when a narrow part is sampled at an oblique angle.
const cell = 768, pad = 32, size = cell - 2 * pad;
export const atlasSize = 4 * cell;

export function atlasRect(slot: number) {
  if (slot === surface.red || slot === surface.hook) {
    return { x: (slot === surface.red ? 2 : 3)*cell+pad, y: cell+size/4+3*pad, width: size, height: size*0.75-2*pad };
  }
  return {
    x: slot % 4 * cell + pad, y: Math.floor(slot / 4) * cell + pad, width: size,
    height: slot === surface.saw || slot === surface.kin ? size / 4 : size,
  };
}

function makeAtlas() {
  const maps = {
    map: texture('base', true), normal: texture('normal'), orm: texture('orm'),
    users: 0, labels: new Set<number>(), ink: null as CanvasRenderingContext2D | null,
  };
  for (const map of [maps.map, maps.normal, maps.orm]) shared.add(map);
  return maps;
}

type Atlas = ReturnType<typeof makeAtlas>;
let atlas: Atlas | undefined;
const shared = new WeakSet<THREE.Texture>();

export function bindAtlas(mat: THREE.MeshStandardMaterial) {
  if (typeof document === 'undefined' || !images) return;
  const maps = atlas ??= makeAtlas();
  maps.users++;
  mat.map = maps.map;
  mat.normalMap = maps.normal;
  mat.aoMap = mat.roughnessMap = mat.metalnessMap = maps.orm;
  mat.roughness = mat.metalness = 1;
  // Every atlas channel shares the same mesh UVs. Keep Three's standard BRDF
  // and specular occlusion, but read the packed ORM triplet just once.
  mat.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <metalnessmap_fragment>',
        THREE.ShaderChunk.metalnessmap_fragment.replace('texture2D( metalnessMap, vMetalnessMapUv )', 'texelRoughness'))
      .replace('#include <aomap_fragment>',
        THREE.ShaderChunk.aomap_fragment.replace('texture2D( aoMap, vAoMapUv )', 'texelRoughness'));
  };
  function release() {
    mat.removeEventListener('dispose', release);
    if (--maps.users === 0) {
      maps.map.dispose();
      maps.normal.dispose();
      maps.orm.dispose();
      atlas = undefined;
    }
  }
  mat.addEventListener('dispose', release);
}

export function disposeSurface(mat: THREE.Material) {
  // The last atlas consumer owns the shared textures. A material may also
  // appear on several meshes, so skip its atlas even after the last release.
  for (const value of new Set(Object.values(mat))) {
    if (value instanceof THREE.Texture && !shared.has(value)) value.dispose();
  }
  mat.dispose();
}

/** The hand-painted sight lettering is already baked, including normal and ORM. */
export function createSawbladeStencilTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined' || !images) return null;
  const { x, y, width, height } = atlasRect(surface.saw);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.drawImage(images.base, x, y, width, height, 0, 0, width, height);
  const label = new THREE.CanvasTexture(canvas);
  label.colorSpace = THREE.SRGBColorSpace;
  label.name = 'sawblade-brush';
  return label;
}

/** Copy a user-defined label once. Built-in fittings already have baked ink. */
export function addStencil(slot: number, label: THREE.CanvasTexture | null) {
  if (!label) return;
  if (atlas && images && !atlas.labels.has(slot) && label.name !== 'sawblade-brush') {
    if (!atlas.ink) {
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = atlasSize;
      atlas.ink = canvas.getContext('2d');
      atlas.ink?.drawImage(images.base, 0, 0);
    }
    if (atlas.ink) {
      const { x, y, width, height } = atlasRect(slot);
      atlas.ink.drawImage(label.image, x, y, width, height);
      atlas.map.image = atlas.ink.canvas;
      atlas.map.needsUpdate = true;
      atlas.labels.add(slot);
    }
  }
  label.dispose();
}

function tile(map: THREE.Texture, repeats: number) {
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(repeats, repeats);
  map.anisotropy = map.colorSpace === THREE.SRGBColorSpace ? 4 : 1;
  return map;
}

export function createRangeFloorTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined' || !images) return null;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = images.dust.width;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Could not composite range ground textures');
  ctx.drawImage(images.dust, 0, 0);
  ctx.globalCompositeOperation = 'overlay';
  ctx.globalAlpha = 0.56;
  ctx.drawImage(images.floorBase, 0, 0, canvas.width, canvas.height);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.name = 'concrete_floor_worn_001-dust';
  tile(map, 3);
  return map;
}

export function createGroundMaterial() {
  const mat = new THREE.MeshStandardMaterial({ color: 0xb89469, roughness: 0.88, metalness: 0, flatShading: true });
  const map = createRangeFloorTexture();
  if (map) {
    mat.color.setHex(0xeadcc4);
    mat.map = map;
    mat.normalMap = tile(texture('floorNormal'), 3);
    mat.normalScale.setScalar(1.35);
    mat.roughnessMap = tile(texture('floorRough'), 3);
    // The concrete's roughness averages 0.54. Dust dulls the specular lobe.
    mat.roughness = 1.53;
  }
  return mat;
}

/** For ramp and landing meshes only. One UV unit spans one diamond-plate tile. */
export function createTreadMaterial() {
  const mat = new THREE.MeshStandardMaterial({ color: 0x655448, roughness: 0.7, metalness: 0.38, flatShading: true });
  if (typeof document !== 'undefined' && images) {
    mat.color.setRGB(3.1, 3.6, 5.5);
    mat.map = tile(texture('treadBase', true), 1);
    mat.normalMap = tile(texture('treadNormal'), 1);
    mat.roughnessMap = tile(texture('treadRough'), 1);
    mat.roughness = 1;
  }
  return mat;
}
