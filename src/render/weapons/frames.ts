import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { PALETTE as P, createScrapMaterial } from '../lowPolyFactory';
import type { WeaponFrame } from './types';

type Point = [number, number, number];
type Sides = 6 | 8 | 12 | 16;
const mm = 0.001;
const axis = new T.Vector3(0, 1, 0);

// Drawings use millimetres. All Object3D transforms and baked vertices are
// metres, unit scale, with the shooter at +Z and the firing axis along -Z.
export class ScrapKit {
  readonly root = new T.Group();
  private pieces: T.BufferGeometry[] = [];
  private children: ScrapKit[] = [];

  anchor(name: string, x: number, y: number, z: number) {
    const node = new T.Object3D();
    node.name = name;
    node.position.set(x * mm, y * mm, z * mm);
    this.root.add(node);
    return node;
  }

  moving(name: string, x: number, y: number, z: number) {
    const child = new ScrapKit();
    child.paint = this.material;
    child.root.name = name;
    child.root.position.set(x * mm, y * mm, z * mm);
    this.children.push(child);
    this.root.add(child.root);
    return child;
  }

  // A rigid piece gets a constant vertex tint and one of two mask texels.
  private add(shape: T.BufferGeometry, color: number, x: number, y: number, z: number,
    rotation?: Point, stencil = false) {
    const g = shape.index ? shape.toNonIndexed() : shape;
    if (rotation) g.applyQuaternion(new T.Quaternion().setFromEuler(new T.Euler(...rotation)));
    g.translate(x, y, z).scale(mm, mm, mm);
    const uv = g.getAttribute('uv');
    const tint = new T.Color(color);
    const rgb = new Float32Array(uv.count * 3);
    for (let i = 0; i < uv.count; i++) {
      tint.toArray(rgb, i * 3);
      if (stencil) uv.setXY(i, uv.getX(i), uv.getY(i) * 0.49);
      else uv.setXY(i, color === P.wornEdge ? 0.75 : 0.25, 0.75);
    }
    g.setAttribute('color', new T.BufferAttribute(rgb, 3));
    this.pieces.push(g);
  }

  box(color: number, x: number, y: number, z: number, w: number, h: number, d: number, rotation?: Point) {
    this.add(new T.BoxGeometry(w, h, d), color, x, y, z, rotation);
  }

  // Clip the four long edges of a forging, keeping its end faces square.
  forging(color: number, x: number, y: number, z: number, w: number, h: number, d: number, clip: number) {
    const a = w / 2, b = h / 2;
    const outline = new T.Shape([
      [-a + clip, b], [a - clip, b], [a, b - clip], [a, -b + clip],
      [a - clip, -b], [-a + clip, -b], [-a, -b + clip], [-a, b - clip],
    ].map(([u, v]) => new T.Vector2(u, v)));
    const g = new T.ExtrudeGeometry(outline, { depth: d, bevelEnabled: false });
    this.add(g, color, x, y, z - d / 2);
  }

  pipe(color: number, x: number, y: number, z: number, r: number, length: number,
    sides: Sides = 12, front = r, rotation: Point = [-Math.PI / 2, 0, 0]) {
    this.add(new T.CylinderGeometry(front, r, length, sides), color, x, y, z, rotation);
  }

  rod(color: number, from: Point, to: Point, radius: number, endRadius = radius, sides: Sides = 6) {
    const start = new T.Vector3(...from);
    const delta = new T.Vector3(...to).sub(start);
    const mid = start.addScaledVector(delta, 0.5);
    const g = new T.CylinderGeometry(endRadius, radius, delta.length(), sides);
    g.applyQuaternion(new T.Quaternion().setFromUnitVectors(axis, delta.normalize()));
    this.add(g, color, mid.x, mid.y, mid.z);
  }

  // An actual open bore, including return walls, even from underneath.
  ring(color: number, x: number, y: number, z: number, outer: number, inner: number,
    depth: number, sides: Sides = 12, rotation?: Point) {
    const shape = new T.Shape();
    const hole = new T.Path();
    for (let i = 0; i < sides; i++) {
      const a = i * Math.PI * 2 / sides;
      const op = i ? 'lineTo' : 'moveTo';
      shape[op](outer * Math.cos(a), outer * Math.sin(a));
      hole[op](inner * Math.cos(a), -inner * Math.sin(a));
    }
    shape.holes.push(hole);
    const g = new T.ExtrudeGeometry(shape, { depth, bevelEnabled: false });
    this.add(g.translate(0, 0, -depth / 2), color, x, y, z, rotation);
  }

  // The white upper half is reserved for vertex-tinted hardware. Only the
  // player-facing inset samples the lettering in the lower half.
  stencil(texture: T.CanvasTexture | null, x: number, y: number, z: number, w: number, h: number) {
    if (texture) {
      const canvas = texture.image as HTMLCanvasElement;
      const ctx = canvas.getContext('2d')!;
      const lettering = ctx.getImageData(0, 0, canvas.width, canvas.height);
      canvas.height *= 2;
      ctx.putImageData(lettering, 0, canvas.height / 2);
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, canvas.width, canvas.height / 2);
      this.material.map = texture;
    }
    this.add(new T.PlaneGeometry(w, h), texture ? 0xffffff : P.steel, x, y, z, undefined, true);
  }

  private paint?: T.MeshStandardMaterial;
  get material() {
    if (!this.paint) {
      const mat = createScrapMaterial({ color: 0xffffff });
      mat.vertexColors = true;
      // Green scales .75 matte paint to .35 where the exposed edges are polished.
      mat.roughnessMap = new T.DataTexture(new Uint8Array([
        0,255,0,255, 0,255,0,255, 0,255,0,255, 0,119,0,255,
      ]), 2, 2);
      mat.roughnessMap.needsUpdate = true;
      this.paint = mat;
    }
    return this.paint;
  }

  /** Bake one draw per independently moving group, sharing one surface. */
  finish() {
    if (this.pieces.length) {
      const geometry = mergeGeometries(this.pieces);
      this.root.add(new T.Mesh(geometry, this.material));
      this.pieces.length = 0;
    }
    for (const child of this.children) child.finish();
    return this.root;
  }
}

export function disposeHardware(root: T.Object3D) {
  const materials = new Set<T.Material>();
  const textures = new Set<T.Texture>();
  const geometries = new Set<T.BufferGeometry>();
  root.traverse(node => {
    if (!(node instanceof T.Mesh)) return;
    geometries.add(node.geometry);
    for (const m of Array.isArray(node.material) ? node.material : [node.material]) materials.add(m);
  });
  for (const geometry of geometries) geometry.dispose();
  for (const material of materials) {
    for (const value of Object.values(material)) if (value instanceof T.Texture) textures.add(value);
    material.dispose();
  }
  for (const texture of textures) texture.dispose();
  root.removeFromParent();
  root.clear();
}

function frame(weapon: WeaponFrame['weapon'], k: ScrapKit, mounts: Point[]): WeaponFrame {
  k.root.name = weapon;
  const sockets = new Map(mounts.map((p, i) => [i + 1, k.anchor('socket_' + (i + 1), ...p)]));
  return { weapon, root: k.finish(), sockets };
}

export function createRifleFrame(): WeaponFrame {
  const k = new ScrapKit();
  k.forging(P.darkSteel, 0, -32, 0, 156, 126, 480, 15);
  k.box(P.steel, 0, 91, 0, 134, 22, 458);
  k.box(P.oil, 0, 110, -38, 94, 16, 270);
  for (const side of [-1, 1]) {
    k.box(P.steel, side * 71, 50, -170, 14, 76, 100);
    k.pipe(P.wornEdge, side * 52, 62, 235, 10, 22, 6);
  }
  k.box(P.wood, 0, -148, 148, 92, 180, 95, [-0.23, 0, 0]);
  k.forging(P.oldOxide, 0, -13, 221, 168, 194, 38, 16);
  k.box(P.steel, 0, -60, -216, 180, 60, 48);
  // Outboard rail behind the widest chute, physically independent of the bore.
  k.box(P.darkSteel, -139, -48, -210, 124, 36, 50);
  k.box(P.steel, -228, -48, -247, 54, 46, 124);
  k.box(P.wood, 0, -132, -211, 115, 75, 56);
  return frame('rifle', k, [
    [0, 31, 0], [0, 0, -240], [0, -95, -55], [0, -13, 240], [0, 118, -38],
    [0, 0, -240], // Socket 6's datum is extended by the installed barrel.
    [-255, -48, -255],
  ]);
}

export function createRevolverFrame(): WeaponFrame {
  const k = new ScrapKit();
  k.box(P.darkSteel, 0, -167, 20, 135, 36, 328);
  k.forging(P.steel, 0, 160, -4, 94, 22, 296, 6);
  k.box(P.oil, 0, 171, -4, 22, 4, 286);
  k.box(P.steel, 0, 0, -146, 135, 314, 28);
  k.forging(P.oldOxide, 0, -20, 170, 35, 296, 24, 7);
  k.pipe(P.wornEdge, 0, 0, 183, 13, 8, 6);
  k.box(P.wornEdge, 0, 136, 173, 41, 58, 25, [-0.24, 0, 0]);
  k.box(P.wood, 0, -262, 195, 84, 202, 74);
  return frame('revolver', k, [[0, 0, 0], [0, 78, -160], [0, -185, 195]]);
}

export function createSpearFrame(): WeaponFrame {
  const k = new ScrapKit();
  k.pipe(P.darkSteel, 0, 0, -120, 24, 1740, 8);
  k.pipe(P.steel, 0, 0, -1020, 66, 60, 8);
  k.pipe(P.wornEdge, 0, 0, -1041, 70, 14, 8);
  k.pipe(P.oldOxide, 0, 0, 736, 57, 28, 8);
  return frame('spear', k, [[0, 0, 0], [0, 0, -1050]]);
}
