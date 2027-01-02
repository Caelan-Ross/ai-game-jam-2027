import * as T from 'three';
import type { Drop, LootFrame } from '../sim/loot';
import { getPart, type Part } from '../sim/weapons/catalog';
import { PALETTE as P } from './lowPolyFactory';
import { disposeHardware, ScrapKit } from './weapons/frames';
import { screw } from './weapons/machining';
import { buildPartModel } from './weapons/registry';
import type { BuiltPartModel } from './weapons/types';

function tagFor(part: Part) {
  const k = new ScrapKit('10x');
  const fit = part.mode === 'field';
  k.root.name = fit ? 'fit-tag' : 'carry-tag';
  k.forging(P.gunmetal, 0, 0, -6, 192, 212, 10, 26);
  k.forging(P.oil, 0, 0, 0, 184, 204, 8, 24);
  k.forging(P.darkSteel, 0, -108, -3, 44, 42, 10, 8);
  screw(k, [0,-115,3], 10);
  if (fit) {
    // Suspend the open ring by its top lug. The recess stays dark through the hole.
    k.box(P.gunmetal, 0, 78, 10, 46, 30, 14);
    const pin = k.moving('pull-ring', 0, 78, 24);
    pin.ring(P.fitRing, 0, -63, 0, 65, 40, 17, 24);
    pin.box(P.fitRing, 0, -6, 1, 28, 30, 17);
    screw(k, [0,78,34], 10);
  } else {
    k.box(P.carryJaws, 0, -35, 12, 138, 24, 16);
    for (const side of [-1, 1]) {
      k.forging(P.carryJaws, side * 54, 17, 12, 34, 109, 18, 4);
      k.box(P.carryJaws, side * 53, 60, 14, 50, 26, 19);
      screw(k, [side * 54,-28,22], 11, undefined, P.oil);
    }
  }
  // The little stamp identifies the parent weapon even with the HUD hidden.
  const ink = P.wornEdge;
  if (part.weapon === 'spear') {
    k.box(ink, -13, -78, 7, 94, 7, 3);
    k.rod(ink, [32,-78,7], [62,-78,7], 15, 0);
  } else {
    const rifle = part.weapon === 'rifle';
    k.box(ink, 10, -73, 7, rifle ? 102 : 56, 8, 4);
    k.box(ink, -13, -75, 8, 38, 17, 4);
    k.box(ink, -25, -86, 7, 14, 20, 4, [0,0,-0.34]);
    if (rifle) k.box(ink, -46, -77, 7, 33, 16, 4);
  }
  // Painted hardware stays readable in deep shade. Depth testing still hides
  // the tag behind cover. All submeshes use the kit's baked vertex pigments.
  const root = k.finish();
  const paint = new T.MeshBasicMaterial({ vertexColors: true, toneMapped: false });
  root.traverse(node => { if (node instanceof T.Mesh) node.material = paint; });
  k.material.dispose();
  return root;
}

function rounds() {
  const k = new ScrapKit('10x');
  k.root.name = 'loose-rounds';
  k.forging(P.oil, 0, 0, 36, 164, 58, 54, 6);
  k.box(P.oldOxide, 0, 0, 44, 168, 62, 12);
  for (const x of [-52, 0, 52]) {
    k.pipe(P.brass, x, 0, 0, 23, 134, 12);
    k.pipe(P.wornEdge, x, 0, 73, 24, 9, 12);
    k.pipe(P.copper, x, 0, -89, 17, 44, 12, 3);
    k.pipe(P.nickel, x, 0, -62, 23, 10, 12, 17);
    k.pipe(P.oil, x, 0, 78, 9, 2, 8);
  }
  return k.finish();
}

type Item = {
  root: T.Group; body: T.Group; half: T.Vector3; tag?: T.Group; ring?: T.Object3D;
};

/** Templates own the GPU buffers. Each live copy has its own pose only. */
export class LootRenderer {
  private readonly live = new Map<number, Item>();
  private readonly models = new Map<string, BuiltPartModel>();
  private readonly tags = new Map<string, T.Group>();
  private readonly ammo = rounds();
  private readonly up = new T.Vector3();
  private readonly localUp = new T.Vector3();
  private readonly inverse = new T.Quaternion();

  constructor(private readonly parent: T.Object3D) {}

  private create(drop: Drop): Item {
    const root = new T.Group(), body = new T.Group();
    root.name = 'loot-' + drop.id;
    root.add(body);
    let tag: T.Group | undefined;
    let bounds: T.Box3;
    if (drop.kind === 'part') {
      const part = getPart(drop.partId)!;
      let model = this.models.get(part.id);
      if (!model) {
        model = buildPartModel(part.id, '10x');
        this.models.set(part.id, model);
      }
      const key = part.weapon + part.mode;
      if (!this.tags.has(key)) this.tags.set(key, tagFor(part));
      tag = this.tags.get(key)!.clone();
      root.add(tag);
      body.add(model.root.clone());
      bounds = model.meta.localBounds;
    } else {
      body.add(this.ammo.clone());
      bounds = new T.Box3().setFromObject(this.ammo, true);
    }
    const half = bounds.getSize(new T.Vector3()).multiplyScalar(0.5);
    bounds.getCenter(body.children[0].position).negate();
    // A loose part lies on its side. Keep small fittings legible and the
    // longest detached shaft inside the collision clearance.
    if (tag) {
      const radius = half.length();
      const scale = T.MathUtils.clamp(radius, 0.13, 0.25) / radius;
      body.scale.setScalar(scale);
      half.multiplyScalar(scale);
    }
    this.parent.add(root);
    const item = { root, body, half, tag, ring: tag?.getObjectByName('pull-ring') };
    this.live.set(drop.id, item);
    return item;
  }

  update(frame: LootFrame, alpha: number, tick: number, camera: T.Camera) {
    const seen = new Set<number>();
    this.up.set(0, 1, 0).applyQuaternion(camera.quaternion);
    for (const drop of frame.drops) {
      seen.add(drop.id);
      const { root, body, half, tag, ring } = this.live.get(drop.id) ?? this.create(drop);
      root.position.lerpVectors(drop.previousPosition, drop.position, alpha);
      const { x, y, z } = drop.rotation;
      body.rotation.set(x, y, z + (tag ? Math.PI / 2 : 0), 'YXZ');
      body.position.y = Math.abs(Math.sin(body.rotation.z)) * half.x + Math.abs(Math.cos(body.rotation.z)) * half.y;
      body.visible = root.position.distanceToSquared(camera.position) < 16 ** 2;
      if (!tag) continue;
      // Project the oriented bounds along camera-up so long barrels cannot
      // hide the ring, including when the player looks almost straight down.
      this.localUp.copy(this.up).applyQuaternion(this.inverse.copy(body.quaternion).invert());
      const extent = Math.abs(this.localUp.x) * half.x + Math.abs(this.localUp.y) * half.y
        + Math.abs(this.localUp.z) * half.z;
      tag.position.copy(body.position).addScaledVector(this.up, extent + 0.137);
      tag.quaternion.copy(camera.quaternion);
      if (ring) ring.rotation.z = 0.21 * Math.sin((tick + alpha) * 0.075 + drop.id);
    }
    for (const [id, item] of this.live) {
      if (seen.has(id)) continue;
      item.root.removeFromParent();
      this.live.delete(id);
    }
  }

  dispose() {
    for (const item of this.live.values()) item.root.removeFromParent();
    this.live.clear();
    for (const model of this.models.values()) model.dispose();
    this.models.clear();
    for (const tag of this.tags.values()) disposeHardware(tag);
    this.tags.clear();
    disposeHardware(this.ammo);
  }
}
