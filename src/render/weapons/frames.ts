import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { PALETTE as P, addStencil, disposeSurface, paintGeometry, weatheredMaterial } from '../lowPolyFactory';
import { shaftHand, triggerHand } from './hands';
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

  // Baked into geometry, leaving socket transforms and longitudinal distances unchanged.
  crossSection = 1;
  private add(shape: T.BufferGeometry, color: number, x: number, y: number, z: number,
    rotation?: Point, slot?: number) {
    const g = shape.index ? shape.toNonIndexed() : shape;
    paintGeometry(g, color, slot, shape instanceof T.ExtrudeGeometry);
    if (rotation) g.applyQuaternion(new T.Quaternion().setFromEuler(new T.Euler(...rotation)));
    g.translate(x, y, z).scale(mm, mm, mm);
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

  stencil(texture: T.CanvasTexture | null, x: number, y: number, z: number, w: number, h: number, slot: number) {
    // Acquire the shared atlas before copying in this part's label.
    if (this.material.map) addStencil(slot, texture);
    this.add(new T.PlaneGeometry(w, h), texture ? 0xffffff : P.steel, x, y, z, undefined, slot);
  }

  private paint?: T.MeshStandardMaterial;
  get material() {
    return this.paint ??= weatheredMaterial();
  }

  /** Bake one draw per independently moving group, sharing one surface. */
  finish() {
    if (this.pieces.length) {
      const geometry = mergeGeometries(this.pieces);
      if (this.crossSection !== 1) geometry.scale(this.crossSection, this.crossSection, 1);
      this.root.add(new T.Mesh(geometry, this.material));
      this.pieces.length = 0;
    }
    for (const child of this.children) {
      child.crossSection = this.crossSection;
      child.finish();
    }
    return this.root;
  }
}

export function disposeHardware(root: T.Object3D) {
  const materials = new Set<T.Material>();
  const geometries = new Set<T.BufferGeometry>();
  root.traverse(node => {
    if (!(node instanceof T.Mesh)) return;
    geometries.add(node.geometry);
    for (const m of Array.isArray(node.material) ? node.material : [node.material]) materials.add(m);
  });
  for (const geometry of geometries) geometry.dispose();
  for (const material of materials) disposeSurface(material);
  root.removeFromParent();
  root.clear();
}

function frame(weapon: WeaponFrame['weapon'], k: ScrapKit, mounts: Point[]): WeaponFrame {
  k.root.name = weapon;
  const sockets = new Map(mounts.map((p, i) => [i + 1, k.anchor('socket_' + (i + 1), ...p)]));
  const adsEyeAnchor = k.anchor('frame-eye', 0, weapon === 'revolver' ? 214 : 200, 840);
  const support = k.root.getObjectByName('hand-left');
  const grip = k.root.getObjectByName('hand-right')!;
  const solo = grip.position.clone();
  return { weapon, root: k.finish(), sockets, adsEyeAnchor, hammer: k.root.getObjectByName('hammer'),
    setDualWield(enabled) {
      if (support) support.visible = !enabled;
      if (weapon === 'spear') grip.position.z = enabled ? -0.08 : solo.z;
    },
  };
}

export function createRifleFrame(): WeaponFrame {
  const k = new ScrapKit();
  k.forging(P.darkSteel, 0, -32, 0, 156, 126, 476, 15);
  k.box(P.steel, 0, 91, 0, 134, 22, 458);
  k.box(P.oil, 0, 110, -38, 94, 16, 270);
  for (const side of [-1, 1]) {
    k.box(P.steel, side * 72, 50, -170, 14, 76, 100);
    k.pipe(P.wornEdge, side * 52, 62, 235, 10, 22, 6);
  }
  k.box(P.wood, 0, -148, 148, 92, 180, 95, [-0.23, 0, 0]);
  k.forging(P.oldOxide, 0, -13, 221, 168, 194, 38, 16);
  k.box(P.steel, 0, -60, -216, 180, 58, 45);
  // Outboard rail behind the widest chute, physically independent of the bore.
  k.box(P.darkSteel, -139, -48, -210, 124, 36, 50);
  k.box(P.steel, -228, -48, -247, 54, 46, 124);
  k.forging(P.wood, 0, -111, -369, 118, 107, 374, 18);
  for (const z of [-236, -523]) k.forging(P.steel, 0, -111, z, 125, 112, 25, 17);
  k.box(P.pipe, -79, -32, -11, 12, 96, 311);
  for (const z of [-137, 112]) k.rod(P.steel, [-81,-31,z], [-93,-31,z], 13);
  triggerHand(k, [0,-157,158]);
  shaftHand(k, [0,-113,-410], -1, false);
  return frame('rifle', k, [
    [0, 31, 0], [0, 0, -240], [0, -95, -55], [0, -13, 240], [0, 118, -38],
    [0, 0, -240], // Socket 6's datum is extended by the installed barrel.
    [-255, -48, -255],
  ]);
}

export function createRevolverFrame(): WeaponFrame {
  const k = new ScrapKit();
  k.box(P.darkSteel, 0, -167, 20, 132, 36, 328);
  k.forging(P.steel, 0, 160, -4, 94, 22, 296, 6);
  k.box(P.oil, 0, 171, -4, 22, 4, 286);
  k.box(P.steel, 0, 0, -146, 135, 314, 28);
  k.forging(P.oldOxide, 0, -20, 170, 35, 296, 24, 7);
  k.pipe(P.wornEdge, 0, 0, 183, 13, 8, 6);
  const hammer = k.moving('hammer', 0, 103, 176);
  hammer.forging(P.steel, 0, 25, 12, 37, 68, 32, 6);
  hammer.box(P.wornEdge, 0, 57, 25, 47, 16, 58, [-0.24, 0, 0]);
  for (const side of [-1, 1]) k.box(P.darkSteel, side*37, 186, 122, 31, 42, 34);
  triggerHand(k, [0,-261,193], true);
  k.box(P.wood, 0, -262, 195, 84, 202, 71);
  return frame('revolver', k, [[0, 0, 0], [0, 78, -160], [0, -185, 195]]);
}

export function createSpearFrame(): WeaponFrame {
  const k = new ScrapKit();
  k.pipe(P.darkSteel, 0, 0, -120, 34, 1737, 8);
  k.pipe(P.steel, 0, 0, -1020, 97, 60, 8);
  k.pipe(P.wornEdge, 0, 0, -1041, 102, 14, 8);
  k.pipe(P.oldOxide, 0, 0, 736, 83, 28, 8);
  shaftHand(k, [0,0,201], 1);
  shaftHand(k, [0,0,-485], -1);
  return frame('spear', k, [[0, 0, 0], [0, 0, -1050]]);
}
