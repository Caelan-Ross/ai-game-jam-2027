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
  skyHorizon: 0xd4c7ad,
  sunKey: 0xffe8c2,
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

/**
 * Generates a lightweight deterministic procedural canvas texture (256x256)
 * for the scrapyard floor grid/dust with subtle 2m bay markers so player speed
 * and distances read immediately at 60 FPS without external image requests.
 */
export function createRangeFloorTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  // Base dusty concrete/earth
  ctx.fillStyle = '#8b7f6c';
  ctx.fillRect(0, 0, 256, 256);

  // Subtle deterministic patches of worn dust & oil stain
  ctx.fillStyle = '#7d7261';
  ctx.fillRect(14, 20, 92, 64);
  ctx.fillRect(144, 132, 84, 78);

  ctx.fillStyle = '#6c6254';
  ctx.fillRect(160, 28, 52, 42);
  ctx.fillRect(28, 172, 66, 48);

  // 2m yard expansion joints
  ctx.strokeStyle = 'rgba(22, 33, 37, 0.36)';
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, 252, 252);

  // Subtle rivet/bolt seam ticks
  ctx.fillStyle = 'rgba(215, 206, 180, 0.22)';
  ctx.fillRect(0, 126, 256, 3);
  ctx.fillRect(126, 0, 3, 256);

  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(10, 10);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.magFilter = THREE.NearestFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  return texture;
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
      for (const mat of materials) {
        if (mat instanceof THREE.MeshStandardMaterial && mat.map) {
          mat.map.dispose();
        }
        mat.dispose();
      }
    }
  });
}
