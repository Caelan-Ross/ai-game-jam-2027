import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { PALETTE as P, paintGeometry, surface, weatheredMaterial } from '../lowPolyFactory';
import type { DetailTier } from '../weapons';

export type Point = [number, number, number];
export type Quality = 0 | 1 | 2 | 3;
export const quality: Record<DetailTier, Quality> = { '1x': 0, '2x': 1, '3x': 2, '10x': 3 };
const up = new T.Vector3(0, 1, 0);

export function seeded(seed: number) {
  return () => ((seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296);
}

/** Static batches in metres. Bake each transform before merging, one atlas per draw. */
export class Steelwork {
  private pieces: T.BufferGeometry[] = [];

  add(g: T.BufferGeometry, color: number, slot?: number) {
    const geometry = g.index ? g.toNonIndexed() : g;
    if (geometry !== g) g.dispose();
    paintGeometry(geometry, color, slot, !geometry.attributes.uv);
    this.pieces.push(geometry);
  }

  box(x: number, y: number, z: number, w: number, h: number, d: number, color: number,
    rx = 0, ry = 0, rz = 0, slot?: number) {
    this.add(new T.BoxGeometry(w, h, d).rotateX(rx).rotateZ(rz).rotateY(ry).translate(x, y, z), color, slot);
  }

  rod(a: Point, b: Point, radius: number, color: number, sides = 8, slot?: number, endRadius = radius) {
    const start = new T.Vector3(...a);
    const direction = new T.Vector3(...b).sub(start);
    const shape = new T.CylinderGeometry(endRadius, radius, direction.length(), sides);
    start.addScaledVector(direction, 0.5);
    shape.applyQuaternion(new T.Quaternion().setFromUnitVectors(up, direction.normalize()));
    this.add(shape.translate(start.x, start.y, start.z), color, slot);
  }

  cable(points: Point[], radius: number, color = 0x393433, segments = 14, sides = 5) {
    const path = new T.CatmullRomCurve3(points.map(p => new T.Vector3(...p)));
    this.add(new T.TubeGeometry(path, segments, radius, sides), color, surface.plain);
  }

  // Crease actual sheet metal along a trapezoid profile. UVs pass across the
  // folds uninterrupted so a tag reads as one broad stroke, even up close.
  sheet(x: number, y: number, z: number, w: number, h: number, color: number, yaw = 0, roll = 0,
    pitch = 0, slot: number = surface.sheet, ragged = 0, pitchWidth = 0.23) {
    const folds = Math.max(2, Math.round(w / pitchWidth));
    const g = new T.PlaneGeometry(w, h, folds * 4, 1);
    const v = g.attributes.position;
    for (let i = 0; i < v.count; i++) {
      const j = i % (folds * 4 + 1);
      const dent = Math.sin(j * 0.69 + x) * Math.sin(j * 0.22);
      v.setZ(i, (j % 4 === 1 || j % 4 === 2 ? 0.019 : -0.019) + ragged * 0.13 * dent);
      v.setY(i, v.getY(i) + (i <= folds*4 ? ragged * (dent - 0.3) : -ragged * 0.1 * dent));
    }
    const folded = g.toNonIndexed();
    g.dispose();
    folded.computeVertexNormals();
    this.add(folded.rotateX(pitch).rotateZ(roll).rotateY(yaw).translate(x, y, z), color, slot);
  }

  /** Rivet heads and washers on a plate whose local normal points to +Z. */
  rivet(x: number, y: number, z: number, size: number, q: Quality, yaw = 0) {
    const cap = (r: number, offset: number, height: number, color: number, sides: number) =>
      this.add(new T.CylinderGeometry(r * 0.91, r, height, sides).rotateX(Math.PI / 2)
        .translate(0, 0, offset).rotateY(yaw).translate(x, y, z), color, surface.steel);
    if (q === 3) cap(size*1.37, size*0.07, size*0.26, P.oldOxide, 10);
    cap(size, size*0.4, size*0.91, 0xa6a19a, q > 1 ? 8 : 6);
  }

  finishGeometry() {
    const geometry = mergeGeometries(this.pieces);
    for (const g of this.pieces) g.dispose();
    this.pieces.length = 0;
    return geometry;
  }

  build(scene: T.Object3D, shadows = true, name = 'steelwork') {
    const mesh = new T.Mesh(this.finishGeometry(), weatheredMaterial());
    mesh.name = name;
    mesh.castShadow = mesh.receiveShadow = shadows;
    scene.add(mesh);
    return mesh;
  }
}
