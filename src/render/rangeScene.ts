import * as T from 'three';
import { SKY_ROTATION, SUN } from './post/environment';
import { COLOR_ONLY } from './post/rangeComposer';
import type { DetailTier } from './weapons';
import { Steelwork } from './yard/steelwork';
import { buildYard } from './yard/buildYard';
import { skyline } from './yard/skyline';
import { makeCan, makePickups, makePistolPickups } from './yard/targets';
import { AirlockYard } from './yard/airlock';
import { buildCombatAnnex } from './yard/combatAnnex';
import { annexDistance } from '../sim/range/annexGeometry';
import { EnemyRenderer } from './enemies';
import type { Zone } from '../sim/enemies/types';
import { LootRenderer } from './lootRenderer';
import { AMMO_TRAYS, BITE_RAIL, CAN_HEIGHT, CAN_OFFSETS, CAN_RADIUS, PLATFORM, RAMPS, RANGE, SOLIDS, TABLE, VISE,
  rampHeight, type Box, type Ramp, type SimSnapshot } from '../sim';
import { PALETTE as P, createGroundMaterial, surface,
  createScrapMaterial, disposeObjectTree } from './lowPolyFactory';

const mid = (b: Box, k: 'x' | 'z') => (b.min[k] + b.max[k]) / 2;
const span = (b: Box, k: 'x' | 'z') => b.max[k] - b.min[k];
// Keep stationary coordinates exact. Tiny roundoff from (1 - t)*x + t*x
// would otherwise invalidate the cached 2K shadow as alpha changes.
const mix = (from: number, to: number, t: number) => from + (to - from)*t;

function wedge(yard: Steelwork, r: Ramp) {
  const { min, max } = r;
  const h = rampHeight(r, min.z);
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute([
    min.x, 0, max.z, max.x, 0, max.z, min.x, 0, min.z, max.x, 0, min.z,
    min.x, h, min.z, max.x, h, min.z,
  ], 3));
  g.setIndex([0,1,5, 0,5,4, 0,4,2, 1,3,5, 2,4,5, 2,5,3, 0,2,3, 0,3,1]);
  const plates = g.toNonIndexed();
  g.dispose();
  plates.computeVertexNormals();
  yard.add(plates, 0xa77c5e, surface.girder);
  const slope = Math.atan2(h, span(r, 'z'));
  const paint = r.degrees > 45 ? P.oldOxide : P.pipe;
  for (const x of [min.x + 0.08, max.x - 0.08]) {
    yard.box(x, h / 2 + 0.004, mid(r, 'z'), 0.12, 0.007, Math.hypot(span(r, 'z'), h), paint, slope);
    const side = x < mid(r, 'x') ? -1 : 1;
    const edge = x + side*0.08;
    yard.box(edge, h*0.5-0.047, mid(r, 'z'), 0.053, 0.077, Math.hypot(span(r, 'z'), h),
      0x816f63, slope, 0, 0, surface.girder);
    for (const t of [0.061, 0.47, 0.76]) {
      const z = min.z + t*span(r, 'z');
      const y = rampHeight(r, z) - 0.075;
      yard.box(edge, y/2, z, 0.056, y, 0.088, P.darkSteel);
      yard.rivet(edge + 0.03*side, y-0.05, z, 0.027, 2, side*Math.PI/2);
    }
  }
  for (let i = 1; i <= 7; i++) {
    const z = min.z + span(r, 'z') * i / 8;
    yard.box(mid(r, 'x'), rampHeight(r, z) + 0.006, z, 1.63, 0.013, 0.048, P.darkSteel, slope);
  }
}

function bench(yard: Steelwork, b: Box) {
  const x = mid(b, 'x'), z = mid(b, 'z'), y = b.max.y;
  const w = span(b, 'x'), d = span(b, 'z');
  yard.box(x, y - 0.095, z, w - 0.02, 0.09, d - 0.02, P.oldOxide);
  for (let i = -1; i <= 1; i++) {
    yard.box(x, y - 0.025, z + i*d/3, w, 0.05, d/3 - 0.006, P.wood);
  }
  // Inset the west skid to clear the angled rail head under the vise.
  const inset = b === VISE ? 0.168 : 0;
  yard.box(x + inset/2, 0.24, z, w - 0.28 - inset, 0.12, 0.12, P.oldOxide);
  for (const side of [-1, 1]) {
    const leg = x + side * (w / 2 - 0.18) + (side < 0 ? inset : 0);
    for (const dir of [-1, 1]) {
      const pz = z + dir * (d / 2 - 0.1);
      yard.box(leg, y / 2 - 0.035, pz, 0.135, y - 0.19, 0.14, P.darkSteel);
      yard.box(leg, 0.133, pz, 0.182, 0.097, 0.184, 0x886850, 0, 0, 0, surface.girder);
      yard.rivet(leg, 0.134, pz + dir*0.092, 0.023, 2, dir > 0 ? 0 : Math.PI);
    }
    yard.box(leg, 0.045, z, 0.23, 0.09, d, P.steel);
    yard.box(leg - side * 0.16, 0.62, z + d / 2 - 0.11, 0.08, 0.52, 0.08, P.steel, 0, 0, side * 0.78);
  }
  if (b === TABLE) {
    yard.box(x, y - 0.13, b.max.z, w + 0.014, 0.15, 0.025, P.darkSteel);
    for (const u of CAN_OFFSETS) {
      yard.box(u, y - 0.13, b.max.z + 0.019, 0.29, 0.1, 0.02, P.pipe);
      yard.box(u, y - 0.13, b.max.z + 0.032, 0.055, 0.1, 0.01, P.oil, 0, 0, -0.5);
    }
    return;
  }
  // Cantilever the sign over the rear edge, facing the firing line.
  const sx = b.max.x + 0.2, sz = b.min.z - 1.18;
  yard.box(b.min.x - 0.06, 1.75, b.min.z, 0.1, 3.5, 0.1, P.darkSteel);
  yard.box(b.min.x - 0.06, 3.45, (b.min.z + sz) / 2, 0.11, 0.096, b.min.z - sz + 0.13, P.steel);
  yard.box(x + 0.26, 3.45, sz, w + 0.62, 0.11, 0.12, P.steel);
  const sign = (u: number, v: number, depth: number, width: number, height: number, color: number) =>
    yard.box(sx + (u + depth) * Math.SQRT1_2, v, sz + (depth - u) * Math.SQRT1_2,
      width, height, 0.06, color, 0, Math.PI / 4, 0, surface.girder);
  sign(0, 2.51, 0, 1.16, 0.84, 0x364a54);
  // The fixed jaw, slide, heel, spindle and hanging tommy bar form the
  // silhouette of the actual vise below, legible even from the ramps.
  const stencil = 0xc6e7e2;
  sign(-0.064, 2.455, 0.041, 0.6, 0.13, stencil);
  sign(-0.12, 2.338, 0.043, 0.198, 0.104, stencil);
  sign(-0.12, 2.253, 0.045, 0.47, 0.066, stencil);
  sign(0.306, 2.457, 0.049, 0.146, 0.05, P.wornEdge);
  sign(0.382, 2.407, 0.052, 0.037, 0.324, P.wornEdge);
  for (const side of [-1, 1]) {
    sign(0.382, 2.407+side*0.16, 0.055, 0.076, 0.052, P.wornEdge);
    sign(-0.064+side*0.222, 2.602, 0.042, 0.156, 0.164, stencil);
    sign(-0.064+side*0.189, 2.739, 0.044, 0.23, 0.11, stencil);
    sign(-0.064+side*0.189, 2.813, 0.046, 0.23, 0.038, P.wornEdge);
    sign(side * 0.555, 2.51, 0.04, 0.04, 0.834, P.oldOxide);
    for (const v of [2.18, 2.84]) {
      yard.add(new T.CylinderGeometry(0.031, 0.031, 0.022, 6).rotateX(Math.PI/2).rotateY(Math.PI/4)
        .translate(sx+(side*0.47+0.039)*Math.SQRT1_2, v, sz+(0.039-side*0.47)*Math.SQRT1_2), P.steel);
    }
    for (let i = 0; i < 9; i++) sign(side * 0.4, 2.953 + i * 0.055, i % 2 ? -0.012 : 0.006, i % 2 ? 0.03 : 0.068, 0.06, P.steel);
    yard.box(sx + side * 0.28, 3.44, sz - side * 0.14, 0.07, 0.08, 0.38, P.steel);
    yard.box(x + side*0.185, y+0.217, z, 0.15, 0.29, 0.284, 0x6294a1, 0, 0, 0, surface.girder);
    yard.box(x + side*0.148, y+0.343, z, 0.212, 0.072, 0.34, 0x8da3ab, 0, 0, 0, surface.steel);
    yard.box(x + side*0.05, y+0.357, z, 0.027, 0.069, 0.354, P.wornEdge, 0, 0, 0, surface.polished);
    yard.rivet(x+side*0.19, y+0.254, z+0.142, 0.025, 2);
    for (const end of [-1,1]) {
      const px = x+side*0.242, pz = z+end*0.179;
      yard.rod([px,y+0.05,pz],[px,y+0.078,pz],0.029,P.wornEdge,6,surface.polished);
    }
  }
  yard.box(x, y+0.027, z, 0.614, 0.054, 0.446, P.darkSteel, 0, 0, 0, surface.girder);
  yard.box(x, y+0.136, z, 0.64, 0.163, 0.25, 0x6895a3, 0, 0, 0, surface.girder);
  yard.rod([x-0.343,y+0.163,z],[x+0.487,y+0.163,z],0.035,0xb5a896,16,surface.steel);
  for (let i = 0; i < 6; i++) {
    const u = x+0.327+0.018*i;
    yard.rod([u,y+0.163,z],[u+0.011,y+0.163,z],0.041,P.wornEdge,16,surface.polished);
  }
  yard.rod([x+0.441,y+0.163,z],[x+0.513,y+0.163,z],0.055,P.steel,8);
  yard.rod([x+0.48,y+0.05,z-0.04],[x+0.48,y+0.408,z+0.086],0.016,P.wornEdge,12,surface.polished);
  for (const [h,dz] of [[0.05,-0.04],[0.408,0.086]]) {
    yard.add(new T.IcosahedronGeometry(0.031,1).translate(x+0.48,y+h,z+dz), P.steel);
  }
}

export class RangeScene {
  readonly scene = new T.Scene();
  readonly sun = new T.DirectionalLight(P.sunKey, 3.14);
  private cans = CAN_OFFSETS.map((_,i) => makeCan(i));
  readonly canAnchors = this.cans.map(c => c.group);
  readonly trayAnchors = AMMO_TRAYS.map(tray => new T.Vector3().copy(tray));
  private readonly fixtures: T.Object3D[] = [];
  private readonly firingLine = new T.Group();
  private readonly updatePickups = makePickups(this.firingLine);
  private readonly updatePistolBoxes = makePistolPickups(this.firingLine);
  private guides = new T.Group();
  private decor?: T.Group;
  private readonly horizon = new T.Group();
  private readonly district: T.Mesh;
  private readonly doors: AirlockYard;
  private pit?: T.Group;
  private crew?: EnemyRenderer;
  private salvage?: LootRenderer;
  private pitSerial = -1;

  constructor(tier: DetailTier = '1x') {
    const { scene, sun } = this;
    scene.background = new T.Color(P.skyTop);
    // Keep the backstop in clear air even at the rear of the firing bay.
    scene.fog = new T.Fog(0xe1bb94, 18.5, 38);
    scene.environmentIntensity = 0.64;
    scene.environmentRotation.setFromQuaternion(SKY_ROTATION);
    scene.add(new T.HemisphereLight(0xc4d7fa, 0xb89077, 0.45));
    sun.target.position.set(0, 0, -4);
    sun.position.copy(SUN).multiplyScalar(21).add(sun.target.position);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    Object.assign(sun.shadow.camera, { left: -15, right: 15, top: 15, bottom: -15, near: 0.5, far: 42 });
    sun.shadow.camera.updateProjectionMatrix();
    sun.shadow.radius = 2.05;
    sun.shadow.normalBias = 0.009;
    sun.shadow.bias = -0.00018;
    sun.shadow.autoUpdate = false;
    sun.shadow.needsUpdate = true;
    scene.add(sun, sun.target);
    this.district = skyline(this.horizon);
    scene.add(this.horizon);
    scene.add(this.guides);

    const ground = createGroundMaterial();
    const floor = new T.Mesh(new T.PlaneGeometry(RANGE.right - RANGE.left, RANGE.back - RANGE.front), ground);
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(0, RANGE.floor, (RANGE.front + RANGE.back) / 2);
    floor.receiveShadow = true;
    floor.renderOrder = 1;
    this.fixtures.push(floor);
    this.firingLine.add(floor);
    const yard = new Steelwork();
    for (const b of SOLIDS) {
      if (b === BITE_RAIL) {
        const x = mid(b, 'x'), z = mid(b, 'z'), w = span(b, 'x');
        yard.box(x, 0.504, z, w, b.max.y - 0.042, span(b, 'z'), P.darkSteel);
        for (const side of [-1, 1]) {
          const face = z + side * 0.104;
          yard.box(x, 0.88, face, w - 0.01, 0.24, 0.01, P.oil);
          for (let i = -3; i <= 3; i++) yard.box(x + i * 0.21, 0.88, face + side * 0.01,
            0.105, 0.235, 0.012, P.pipe, 0, 0, -0.48);
          yard.box(x + side * 0.69, 0.36, z, 0.1, 0.73, 0.23, P.oldOxide);
        }
        yard.box(x, 1.026, z, w + 0.008, 0.048, 0.232, P.wornEdge);
      }
      else if (b === PLATFORM) yard.box(mid(b, 'x'), b.max.y / 2, mid(b, 'z'), span(b, 'x'), b.max.y, span(b, 'z'), P.concrete);
      else if (b === VISE || b === TABLE) bench(yard, b);
    }
    RAMPS.forEach(r => wedge(yard, r));
    yard.box(0, 0.003, 0, 6.4, 0.005, 0.17, P.pipe);
    for (const side of [-1, 1]) {
      for (let i = 0; i < 14; i++) yard.box(side * (3.1 - 0.21 * i), 0.007, 0, 0.075, 0.005, 0.17, P.oil, 0, 0.48);
    }
    // A dark backstop behind the cans keeps pale rims visible against the fence.
    yard.box(0, 1.56, RANGE.front + 0.05, 8.6, 2.64, 0.08, 0x51565a, 0, 0, 0, surface.girder);
    for (const x of CAN_OFFSETS) {
      yard.box(x * 1.75, 1.45, RANGE.front + 0.108, 1.39, 2.38, 0.055, 0x313940, 0, 0, 0, surface.girder);
      yard.box(x * 1.75, 2.6, RANGE.front + 0.15, 0.55, 0.065, 0.04, P.wornEdge);
    }
    // Stencil the firing distance in paint at the center of the line.
    const plate = typeof document === 'undefined' ? null : document.createElement('canvas');
    const ink = plate?.getContext('2d');
    if (plate && ink) {
      plate.width = 256;
      plate.height = 96;
      ink.fillStyle = '#d5a340';
      ink.fillRect(0, 0, plate.width, plate.height);
      ink.fillStyle = '#162125';
      ink.font = 'bold 86px monospace';
      ink.textAlign = 'center';
      ink.fillText('08 M', 128, 78);
      const paint = createScrapMaterial({ color: 0xffffff });
      paint.map = new T.CanvasTexture(plate);
      paint.map.colorSpace = T.SRGBColorSpace;
      const marker = new T.Mesh(new T.PlaneGeometry(1.06, 0.4), paint);
      marker.layers.set(COLOR_ONLY);
      marker.rotation.x = -Math.PI / 2;
      marker.position.set(0, 0.013, 0);
      this.firingLine.add(marker);
    }
    const fixtures = yard.build(this.firingLine);
    fixtures.name = 'yard';
    this.fixtures.push(fixtures);
    this.setDetailTier(tier);
    for (const can of this.cans) this.firingLine.add(can.group);
    scene.add(this.firingLine);
    this.doors = new AirlockYard(scene);
  }

  setDetailTier(tier: DetailTier) {
    const next = buildYard(tier);
    if (this.decor) {
      this.decor.removeFromParent();
      disposeObjectTree(this.decor);
    }
    this.decor = next;
    this.firingLine.add(next);
    this.sun.shadow.needsUpdate = true;
  }

  // Only on a missed launcher shot. The movement boxes include empty
  // space under the benches, and don't include the raised backstop plates.
  launcherContact(origin: T.Vector3, direction: T.Vector3, range: number) {
    if (!this.firingLine.visible) {
      const d = annexDistance(origin, direction);
      return d <= range ? origin.clone().addScaledVector(direction, d) : undefined;
    }
    const ray = new T.Raycaster(origin, direction, 0, range);
    const solids = this.decor!.children.filter(child => child instanceof T.Mesh && child.castShadow);
    return ray.intersectObjects([...this.fixtures, ...solids], false)[0]?.point;
  }

  enemyAnchor(id: number, zone: Zone) { return this.crew?.attachment(id,zone); }

  prepareEnemy() { return this.crew?.prepareOne(); }

  updateBay(s: SimSnapshot, alpha: number, camera: T.PerspectiveCamera) {
    const pit = !!s.annex;
    if (s.gate) this.doors.update(s.gate,pit);
    if (this.firingLine.visible === pit) {
      this.firingLine.visible = !pit;
      if (!this.pit) {
        this.pit = buildCombatAnnex();
        this.crew = new EnemyRenderer(this.pit);
        this.salvage = new LootRenderer(this.pit);
        this.scene.add(this.pit);
      }
      this.pit.visible = pit;
      this.horizon.position.set(pit ? 32 : 0, 0, pit ? -4.7 : 0);
      // The old west lattice tower sits 18.2 m from the yard centre.
      // Give the wider pit and its full elbow clearance, keeping the sky dome fixed.
      this.district.scale.x = pit ? 1.39 : 1;
      const target = this.sun.target.position;
      target.set(pit ? 32 : 0,0,pit ? -6 : -4);
      this.sun.position.copy(SUN).multiplyScalar(pit ? 26 : 21).add(target);
      const span = pit ? 20 : 15;
      Object.assign(this.sun.shadow.camera, { left: -span, right: span, top: span, bottom: -span, far: pit ? 52 : 42 });
      this.sun.shadow.camera.updateProjectionMatrix();
      this.sun.shadow.needsUpdate = true;
    }
    if (s.annex) {
      if (this.pitSerial !== s.annex.serial) {
        this.pitSerial = s.annex.serial;
        this.crew!.reset();
      }
      this.crew!.update(s.annex,alpha,camera);
      this.salvage!.update(s.annex.loot,alpha,s.tick,camera);
    }
    this.update(s.range,alpha,s.tick);
  }

  update(range: SimSnapshot['range'], alpha: number, tick: number) {
    if (this.firingLine.visible && this.updatePistolBoxes(range.pistolBoxes)) this.sun.shadow.needsUpdate = true;
    if (this.firingLine.visible && this.updatePickups(range.pickups,range.trays)) {
      this.trayAnchors.forEach((anchor,i) => anchor.copy(range.trays[i]));
      this.sun.shadow.needsUpdate = true;
    }
    while (this.guides.children.length < range.guides.length) {
      this.guides.add(new T.Mesh(new T.OctahedronGeometry(0.04),
        new T.MeshBasicMaterial({ color: 0xffdb49, depthTest: false, depthWrite: false })));
    }
    this.guides.children.forEach((mark, i) => {
      mark.visible = !!range.guides[i];
      if (mark.visible) mark.position.copy(range.guides[i]);
    });
    for (const c of range.cans) {
      const { group, body, barb, outline, shield, flag } = this.cans[c.id];
      const { previousPosition: a, position: b, previousRotation: r, rotation: s } = c;
      const standing = c.standing || tick < c.contactTick;
      const rust = c.rust && !standing;
      const scorch = c.scorch && !standing;
      const x = mix(a.x, b.x, alpha), z = mix(a.z, b.z, alpha);
      const y = mix(a.y, b.y, alpha) + (c.settled ? CAN_RADIUS : CAN_HEIGHT / 2);
      if (group.position.y !== y || group.position.x !== x || group.position.z !== z ||
        (!standing && !c.settled) || shield.visible !== (c.guard && standing)) {
        this.sun.shadow.needsUpdate = true;
      }
      group.position.set(x, y, z);
      group.rotation.set(mix(r.x, s.x, alpha), mix(r.y, s.y, alpha), mix(r.z, s.z, alpha), 'YXZ');
      body.color.setHex(rust ? P.rust : 0xffffff);
      // The actual launched shaft is attached to this can by the FX renderer.
      barb.visible = false;
      shield.visible = c.guard && standing;
      flag.visible = (c.windingUp || c.interrupted) && standing;
      outline.visible = c.markedUntil > tick;
      body.emissive.setHex(scorch ? 0xff650a : rust ? P.rust : 0xfff3e6);
      // The enamel also catches the lane bounce. Keep the rust and scorch
      // responses independent of the clean paint.
      body.emissiveIntensity = scorch ? 0.26 + Math.min(1, (c.scorchUntil - tick)/30) : rust ? 0.26 : 0.48;
    }
  }

  dispose() {
    this.crew?.dispose();
    this.salvage?.dispose();
    this.sun.dispose();
    disposeObjectTree(this.scene);
  }
}
