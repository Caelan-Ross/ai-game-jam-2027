import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import {
  PALETTE,
  createFacetedBox,
  createFacetedCylinder,
  createRangeFloorTexture,
  createSawbladeStencilTexture,
  createScrapMaterial,
  disposeObjectTree,
} from '../../src/render/lowPolyFactory';

describe('lowPolyFactory', () => {
  it('builds flat-shaded scrap materials with Look & Sound defaults', () => {
    const matte = createScrapMaterial({ color: PALETTE.pipe });
    expect(matte.flatShading).toBe(true);
    expect(matte.roughness).toBe(0.75);
    expect(matte.color.getHex()).toBe(PALETTE.pipe);

    const metal = createScrapMaterial({ color: PALETTE.wornEdge, roughness: 0.35, metalness: 0.8 });
    expect(metal.roughness).toBe(0.35);
    expect(metal.metalness).toBe(0.8);
    matte.dispose();
    metal.dispose();
  });

  it('builds faceted low-poly boxes and cylinders and disposes trees cleanly', () => {
    const group = new THREE.Group();
    const mat = createScrapMaterial({ color: PALETTE.steel });
    const box = createFacetedBox(1, 2, 3, mat);
    const cyl = createFacetedCylinder(0.11, 0.11, 0.28, 8, mat);
    group.add(box, cyl);

    expect(box.castShadow).toBe(true);
    expect(cyl.receiveShadow).toBe(true);
    expect(group.children).toHaveLength(2);

    // Safe null return in headless Node without DOM document
    expect(createRangeFloorTexture()).toBeNull();
    expect(createSawbladeStencilTexture()).toBeNull();

    expect(() => disposeObjectTree(group)).not.toThrow();
  });
});
