import * as THREE from 'three';

/**
 * Locked Look & Sound Color Law palette (docs/design/look-and-sound.md §3).
 * Neutral family covers scenery; gameplay/faction swatches stay strictly reserved.
 */
export const PALETTE = {
  oil: 0x162125,
  steel: 0x506064,
  dust: 0xb5a58b,
  oldOxide: 0x794d39,
  wornEdge: 0xd7ceb4,
  pipe: 0xd5a340,
  flame: 0xe06a2b,
  rail: 0xc9413b,
  fitRing: 0xf2bd55,
  carryJaws: 0x8dd4dc,
  ivory: 0xf1efe4,
  danger: 0xff496e,
  rust: 0xff9554,
  scorchCore: 0xffca65,
  wood: 0x6f472c,
  tape: 0xb5aa87,
  darkSteel: 0x2c363b,
  canTin: 0xd4cfc2,
  canStripe: 0xc9413b,
  concrete: 0x7d7668,
  skyTop: 0x99b7ba,
  skyHorizon: 0xf0c99e,
  sunKey: 0xffdfad,
} as const;

export interface ScrapMaterialOptions {
  color: number;
  roughness?: number;
  metalness?: number;
  emissive?: number;
  emissiveIntensity?: number;
  flatShading?: boolean;
}

/**
 * Creates a chunky low-poly flat-shaded MeshStandardMaterial adhering to the
 * plain-language style law (matte painted base 0.75, rubbed bare metal ~0.35,
 * hard facet breaks without smooth subdivision).
 */
export function createScrapMaterial(options: ScrapMaterialOptions): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color: options.color,
    roughness: options.roughness ?? 0.75,
    metalness: options.metalness ?? 0.18,
    emissive: options.emissive ?? 0x000000,
    emissiveIntensity: options.emissiveIntensity ?? 0,
    flatShading: options.flatShading ?? true,
  });
}

/**
 * Builds a single-bevel chunky low-poly box using ExtrudeGeometry or BoxGeometry.
 * Using BoxGeometry keeps triangle count razor-low (12 tris/box) while flat shading
 * preserves crisp sunlit/shadow planes.
 */
export function createFacetedBox(
  width: number,
  height: number,
  depth: number,
  material: THREE.Material,
  castShadow = true,
  receiveShadow = true,
): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), material);
  mesh.castShadow = castShadow;
  mesh.receiveShadow = receiveShadow;
  return mesh;
}

/**
 * Builds a chunky low-poly cylinder with explicit radial segments per Look & Sound §1:
 * 6 sides for bolts, 8 for cans/drums/limbs, 12 for near barrels, 16 for pull rings.
 */
export function createFacetedCylinder(
  radiusTop: number,
  radiusBottom: number,
  height: number,
  radialSegments: 6 | 8 | 10 | 12 | 16,
  material: THREE.Material,
  castShadow = true,
  receiveShadow = true,
): THREE.Mesh {
  const mesh = new THREE.Mesh(
    new THREE.CylinderGeometry(radiusTop, radiusBottom, height, radialSegments),
    material,
  );
  mesh.castShadow = castShadow;
  mesh.receiveShadow = receiveShadow;
  return mesh;
}

// One atlas keeps painted parts in their original single draw, including the two stencils.
// Roughness (green) and height (red) share a second, linear canvas.
export const surface = { steel: 0, yellow: 1, timber: 2, sheet: 3, girder: 4, plain: 5, saw: 6, kin: 7 };
const cell = 256;

function canvas2D(w: number, h: number) {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  return canvas.getContext('2d', { willReadFrequently: true });
}

function painter(ctx: CanvasRenderingContext2D, seed: number) {
  const rand = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
  function patch(x: number, y: number, w: number, h: number, color: string, tilt = 0) {
    ctx.fillStyle = color;
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = i * Math.PI / 4;
      const u = Math.cos(a) * w * (0.45 + rand() * 0.55);
      ctx.lineTo(x + u, y + u * tilt + Math.sin(a) * h * (0.45 + rand() * 0.55));
    }
    ctx.fill();
  }
  return { rand, patch };
}

function panel(ctx: CanvasRenderingContext2D, kind: number) {
  const { rand, patch } = painter(ctx, kind + 146);
  const wood = kind === surface.timber, sheet = kind === surface.sheet;
  const yellow = kind === surface.yellow, beam = kind === surface.girder;
  ctx.fillStyle = ['#dddcd9', '#c99634', '#8c5e3e', '#e1d9cb', '#bcb6ae'][kind];
  ctx.fillRect(0, 0, cell, cell);
  for (let i = 0; i < 180; i++) {
    patch(rand()*256, rand()*256, 5 + rand()*51, 2 + rand()*29,
      i % 3 ? '#2518120c' : '#fff4d81b', rand()*0.5 - 0.25);
  }
  if (sheet) {
    for (let x = 0; x < 256; x += 28) {
      ctx.fillStyle = '#32221a51';
      ctx.fillRect(x, 0, 7, 256);
      ctx.fillStyle = '#fffceb7c';
      ctx.fillRect(x + 8, 0, 3, 256);
    }
  }
  for (let i = 0; i < 860; i++) {
    const x = rand()*256, y = rand()*256;
    const length = rand() ** 3 * (wood ? 156 : 65) + 2;
    const tint = i % 4 ? (wood ? '#23120c55' : '#1b141112') : '#fffbd53a';
    if (sheet) patch(x, y, 1, length, tint);
    else patch(x, y, length, wood ? 0.4 + rand()*2 : 0.65, tint, wood ? 0.025*Math.sin(y/17) : 0);
  }
  if (wood) {
    for (const [x, y] of [[53, 61], [158, 185]]) {
      for (let i = 5; i; i--) patch(x, y, 11*i, 3*i, i % 2 ? '#24140e81' : '#ad754e91');
    }
    return;
  }
  // Feather the larger oxide islands into fine chips and bare scratches.
  for (let i = 0; i < (yellow ? 130 : 54); i++) {
    const x = rand()*256, y = i % 3 ? (rand() < 0.5 ? 248 : 8) + rand()*14 - 7 : rand()*256;
    const r = 1 + rand()**3 * (sheet || beam ? 32 : 11);
    patch(x, y, r*1.7, r, yellow ? '#70401ccc' : '#82402045');
    patch(x, y, r, r*0.8, yellow ? '#423a32' : '#502f206a');
    if (i % 3 === 0) patch(x, y + 1, r*0.7, r*0.35, '#d0c9b6ba', -0.2);
  }
  if (kind === surface.steel) {
    for (let i = 0; i < 80; i++) {
      patch(rand()*256, rand()*256, 2 + rand()*22, 1.1, i%2 ? '#fff5d784' : '#2c252145', -0.22);
    }
  }
  if (beam || sheet) {
    for (const x of [17, 92, 164, 239]) for (const y of [20, 232]) {
      for (let j = 0; j < 6; j++) patch(x + rand()*9 - 4, y + 10, 1 + rand()*3, rand()*84, '#853d2144');
      patch(x, y+1, 7, 7, '#211a17b0');
      patch(x, y-1, 4, 4, '#e4dbcb');
    }
  }
}

export function createRangeFloorTexture(): THREE.CanvasTexture | null {
  const ctx = canvas2D(512, 512);
  if (!ctx) return null;
  const { rand, patch } = painter(ctx, 421);
  ctx.fillStyle = '#ba946b';
  ctx.fillRect(0, 0, 512, 512);
  // Wrap broad brushwork across boundaries so the dirt has no tile seams.
  for (let i = 0; i < 420; i++) {
    const x = rand()*512, y = rand()*512, w = rand()*114, h = 2 + rand()*38;
    const color = i % 2 ? '#ffe7ab18' : '#553c2914';
    const brush = new Path2D();
    for (let j = 0; j < 8; j++) {
      const a = j * Math.PI / 4;
      brush.lineTo(x + w*Math.cos(a)*rand(), y + h*Math.sin(a)*rand());
    }
    ctx.fillStyle = color;
    for (const u of [0, x > 256 ? -512 : 512]) for (const v of [0, y > 256 ? -512 : 512]) {
      ctx.setTransform(1, 0, 0, 1, u, v);
      ctx.fill(brush);
    }
    ctx.resetTransform();
  }
  for (let i = 0; i < 60; i++) {
    const x = 193 + (rand() - 0.5)*75, y = 342 + (rand() - 0.5)*48;
    patch(x, y, rand()*27, rand()*15, '#39291c17');
  }
  for (let j = 0; j < 2; j++) for (let i = 0; i < 33; i++) {
    patch(300 + j*62 + i*2, 25 + i*12, 25, 5, '#50392717', j ? -0.27 : 0.27);
  }
  for (let i = 0; i < 13500; i++) {
    const x = rand()*512, y = rand()*512, r = 0.45 + rand()**8 * 3.3;
    patch(x, y, r*1.5, r, i % 3 ? '#402c225c' : '#e9c39184');
    if (r > 1.7) patch(x-0.7, y-1, r, r*0.64, '#ffdfaea3');
  }
  const texture = new THREE.CanvasTexture(ctx.canvas);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(4, 4);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function relief(map: THREE.CanvasTexture, floor = false) {
  const { width, height } = map.image;
  const ctx = canvas2D(width, height);
  if (!ctx) return null;
  ctx.drawImage(map.image, 0, 0);
  const pixels = ctx.getImageData(0, 0, width, height);
  const data = pixels.data;
  for (let i = 0; i < data.length; i += 4) {
    const value = (data[i] + 2*data[i+1] + data[i+2])/4;
    data[i] = value;
    data[i+1] = floor ? 145 + value*0.65 : 294 - value*0.48;
    data[i+2] = 0;
  }
  ctx.putImageData(pixels, 0, 0);
  const mask = new THREE.CanvasTexture(ctx.canvas);
  mask.wrapS = map.wrapS;
  mask.wrapT = map.wrapT;
  mask.repeat.copy(map.repeat);
  return mask;
}

export function createGroundMaterial() {
  const material = createScrapMaterial({ color: 0xffffff, metalness: 0, roughness: 1 });
  const map = createRangeFloorTexture();
  if (map) {
    material.map = map;
    material.roughnessMap = material.bumpMap = relief(map, true);
    material.bumpScale = 0.045;
  }
  return material;
}

function makeAtlas() {
  const ctx = canvas2D(4*cell, 2*cell);
  if (!ctx) return null;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, 4*cell, 2*cell);
  for (let kind = 0; kind <= surface.girder; kind++) {
    ctx.save();
    ctx.translate(kind % 4 * cell, Math.floor(kind / 4)*cell);
    ctx.beginPath();
    ctx.rect(0, 0, cell, cell);
    ctx.clip();
    panel(ctx, kind);
    ctx.restore();
  }
  const map = new THREE.CanvasTexture(ctx.canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  const mask = relief(map);
  return { map, mask, ctx, users: 0, labels: new Set<number>() };
}

let atlas: ReturnType<typeof makeAtlas>;

export function weatheredMaterial() {
  const mat = createScrapMaterial({ color: 0xffffff, metalness: 0.13 });
  mat.vertexColors = true;
  const maps = atlas ??= makeAtlas();
  if (maps) {
    maps.users++;
    mat.map = maps.map;
    mat.roughnessMap = mat.bumpMap = maps.mask;
    mat.bumpScale = 0.016;
    function release() {
      mat.removeEventListener('dispose', release);
      if (maps && --maps.users === 0) {
        maps.map.dispose();
        maps.mask?.dispose();
        atlas = null;
      }
    }
    mat.addEventListener('dispose', release);
  }
  return mat;
}

export function addStencil(slot: number, texture: THREE.CanvasTexture | null) {
  if (!texture) return;
  if (atlas && !atlas.labels.has(slot)) {
    // Keep stencil texels square so mip selection preserves the thin lettering.
    const height = slot === surface.saw ? 64 : 128;
    atlas.ctx.drawImage(texture.image, slot % 4 * cell, cell, cell, height);
    atlas.map.needsUpdate = true;
    atlas.labels.add(slot);
  }
  texture.dispose();
}

export function disposeSurface(mat: THREE.Material) {
  for (const value of new Set(Object.values(mat))) {
    if (value instanceof THREE.Texture && value !== atlas?.map && value !== atlas?.mask) value.dispose();
  }
  mat.dispose();
}

// Map an entire rigid face into one cell, leaving a gutter for linear filtering.
// ExtrudeGeometry's stock UVs are in millimetres, so project each face locally.
export function paintGeometry(g: THREE.BufferGeometry, color: number, slot?: number, project = false) {
  const p = g.attributes.position, normal = g.attributes.normal;
  const uv = g.attributes.uv ?? new THREE.BufferAttribute(new Float32Array(p.count * 2), 2);
  const P = PALETTE;
  slot ??= color === P.pipe ? surface.yellow : color === P.wood ? surface.timber :
    [P.oil, P.darkSteel, P.steel, P.wornEdge, P.oldOxide, P.rail, P.flame, P.concrete].some(c => c === color)
      ? surface.steel : surface.plain;
  const tint = new THREE.Color(slot === surface.yellow || slot === surface.timber ? 0xffffff : color);
  if (slot === surface.steel) tint.multiplyScalar(1.44);
  const height = slot === surface.saw ? 0.25 : slot === surface.kin ? 0.5 : 1;
  const colors = new Float32Array(p.count*3);
  if (project) g.computeBoundingBox();
  const bounds = g.boundingBox;
  const coord = (i: number, axis: number) => (p.getComponent(i, axis) - bounds!.min.getComponent(axis)) /
    Math.max(0.001, bounds!.max.getComponent(axis) - bounds!.min.getComponent(axis));
  for (let i = 0; i < p.count; i++) {
    tint.toArray(colors, i*3);
    const side = Math.abs(normal.getX(i)) > 0.65;
    const u = project ? coord(i, side ? 2 : 0) : uv.getX(i);
    const v = project ? coord(i, Math.abs(normal.getY(i)) > 0.65 ? 2 : 1) : uv.getY(i);
    uv.setXY(i, (slot%4 + 0.025 + u*0.95)/4, (2 - Math.floor(slot/4) - height*(0.975 - v*0.95))/2);
  }
  g.setAttribute('uv', uv);
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
}

/**
 * Creates a crisp procedural canvas texture for the Sawblade Wide Sight's
 * dark-comedy player-facing stencil ("KILL THIS WAY").
 */
export function createSawbladeStencilTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = '#4f5c60';
  ctx.fillRect(0, 0, 256, 64);

  // Chipped orange/rust band
  ctx.fillStyle = '#d57034';
  ctx.fillRect(6, 10, 244, 44);
  ctx.fillStyle = '#3b4549';
  ctx.fillRect(12, 14, 18, 8);
  ctx.fillRect(222, 42, 20, 8);

  // Messily scrawled "KILL THIS WAY"
  ctx.fillStyle = '#f1efe4';
  ctx.font = 'bold 26px monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('KILL THIS WAY', 128, 34);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.magFilter = THREE.NearestFilter;
  return texture;
}

/** Disposes all geometries and materials inside a Three.js Object3D subtree cleanly. */
export function disposeObjectTree(root: THREE.Object3D): void {
  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      obj.geometry.dispose();
      const materials = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const mat of materials) disposeSurface(mat);
    }
  });
}
