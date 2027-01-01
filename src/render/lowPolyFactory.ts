import * as THREE from 'three';
import { atlasRect, atlasSize, bindAtlas, disposeSurface, surface } from './materials/textures';

export { addStencil, createGroundMaterial, createRangeFloorTexture, createSawbladeStencilTexture,
  createTreadMaterial, disposeSurface, preloadRangeMaterials, surface } from './materials/textures';

/** Material tints and the gameplay signal colours shared by the yard and tools. */
export const PALETTE = {
  oil: 0x162125,
  steel: 0x506064,
  gunmetal: 0x687882,
  nickel: 0xa3a8a3,
  copper: 0xb26942,
  brass: 0xcf9550,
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
  canStripe: 0xd84352,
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

/** Plain colour for small independent props and gameplay indicators. */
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

/** A plain box for simple props. The weapon kit builds its own chamfers. */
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

/** The caller selects the segment count for the current model and tier. */
export function createFacetedCylinder(
  radiusTop: number,
  radiusBottom: number,
  height: number,
  radialSegments: number,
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

// The yard, weapons and hands all keep their existing single-draw batches.
export function weatheredMaterial() {
  const mat = new THREE.MeshStandardMaterial({
    color: 0xffffff, roughness: 1, metalness: 1, vertexColors: true,
  });
  bindAtlas(mat);
  return mat;
}

function defaultSurface(color: number): number {
  switch (color) {
    case PALETTE.pipe: return surface.yellow;
    case PALETTE.rail: return surface.red;
    case PALETTE.wood: return surface.timber;
    case PALETTE.tape: return surface.cloth;
    case PALETTE.rust:
    case PALETTE.oldOxide: return surface.rust;
    case PALETTE.nickel:
    case PALETTE.brass:
    case PALETTE.wornEdge: return surface.polished;
    case PALETTE.copper:
    case PALETTE.gunmetal:
    case PALETTE.oil:
    case PALETTE.darkSteel:
    case PALETTE.steel: return surface.steel;
    default: return surface.plain;
  }
}

// Project extrusions in local coordinates. The dominant axis must be omitted
// exactly once, even on 45-degree bevels, to avoid degenerate tangent frames.
export function paintGeometry(g: THREE.BufferGeometry, color: number, slot = defaultSurface(color), project = false) {
  const p = g.attributes.position, normal = g.attributes.normal;
  const uv = g.attributes.uv ?? new THREE.BufferAttribute(new Float32Array(p.count * 2), 2);
  const rect = atlasRect(slot);
  const painted = slot === surface.yellow || slot === surface.tally || slot === surface.timber ||
    slot === surface.rust || slot === surface.red;
  const tint = new THREE.Color(painted ? 0xffffff : color);
  if (slot === surface.steel) tint.multiplyScalar(1.85);
  if (slot === surface.timber) tint.setRGB(0.66, 0.77, 0.88);
  if (slot === surface.leather || slot === surface.cloth) tint.multiplyScalar(1.28);
  const colors = new Float32Array(p.count * 3);
  if (project) g.computeBoundingBox();
  const bounds = g.boundingBox;
  const coord = (i: number, axis: number) => (p.getComponent(i, axis) - bounds!.min.getComponent(axis)) /
    Math.max(1e-6, bounds!.max.getComponent(axis) - bounds!.min.getComponent(axis));
  for (let i = 0; i < p.count; i++) {
    tint.toArray(colors, i * 3);
    let u = uv.getX(i), v = uv.getY(i);
    if (project) {
      const nx = Math.abs(normal.getX(i)), ny = Math.abs(normal.getY(i)), nz = Math.abs(normal.getZ(i));
      if (nx >= ny && nx >= nz) {
        u = coord(i, 2);
        v = coord(i, 1);
      } else {
        u = coord(i, 0);
        v = coord(i, ny >= nz ? 2 : 1);
      }
    }
    uv.setXY(i, (rect.x + THREE.MathUtils.clamp(u, 0, 1) * rect.width) / atlasSize,
      1 - (rect.y + (1 - THREE.MathUtils.clamp(v, 0, 1)) * rect.height) / atlasSize);
  }
  g.setAttribute('uv', uv);
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
}

/** Disposes all geometries and materials inside a Three.js Object3D subtree cleanly. */
export function disposeObjectTree(root: THREE.Object3D): void {
  const materials = new Set<THREE.Material>();
  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      if (obj instanceof THREE.InstancedMesh) obj.dispose();
      obj.geometry.dispose();
      for (const mat of Array.isArray(obj.material) ? obj.material : [obj.material]) materials.add(mat);
    }
  });
  for (const mat of materials) disposeSurface(mat);
}
