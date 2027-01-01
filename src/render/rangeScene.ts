import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { AMMO_POSITIONS, BITE_RAIL, CAN_HEIGHT, CAN_OFFSETS, CAN_RADIUS, PLATFORM, RAMPS, RANGE, SOLIDS, TABLE, VISE,
  WALLS, rampHeight, type Box, type Ramp, type SimSnapshot } from '../sim';
import { PALETTE as P, createFacetedCylinder, createRangeFloorTexture,
  createScrapMaterial, disposeObjectTree } from './lowPolyFactory';

const mid = (b: Box, k: 'x' | 'z') => (b.min[k] + b.max[k]) / 2;
const span = (b: Box, k: 'x' | 'z') => b.max[k] - b.min[k];

// Bake the painted steelwork once. Vertex colors keep seams and ribs out of the draw-call budget.
class Steelwork {
  private pieces: T.BufferGeometry[] = [];

  add(g: T.BufferGeometry, color: number) {
    const geometry = g.index ? g.toNonIndexed() : g;
    if (geometry !== g) g.dispose();
    geometry.deleteAttribute('uv');
    const rgb = new T.Color(color);
    const colors = new Float32Array(geometry.attributes.position.count * 3);
    for (let i = 0; i < colors.length; i += 3) rgb.toArray(colors, i);
    geometry.setAttribute('color', new T.BufferAttribute(colors, 3));
    this.pieces.push(geometry);
  }

  box(x: number, y: number, z: number, w: number, h: number, d: number, color: number,
    rx = 0, ry = 0, rz = 0) {
    this.add(new T.BoxGeometry(w, h, d).rotateX(rx).rotateZ(rz).rotateY(ry).translate(x, y, z), color);
  }

  build(scene: T.Object3D, shadows = true) {
    const mat = createScrapMaterial({ color: 0xffffff, metalness: 0.08 });
    mat.vertexColors = true;
    const mesh = new T.Mesh(mergeGeometries(this.pieces), mat);
    mesh.castShadow = mesh.receiveShadow = shadows;
    scene.add(mesh);
    this.pieces.forEach(g => g.dispose());
    return mesh;
  }
}

function wall(yard: Steelwork, wall: Box) {
  const across = span(wall, 'x') > span(wall, 'z');
  const length = span(wall, across ? 'x' : 'z');
  const h = wall.max.y;
  const panel = (u: number, y: number, width: number, height: number, depth: number, color: number) =>
    yard.box(mid(wall, 'x') + (across ? u : 0), y, mid(wall, 'z') + (across ? 0 : u),
      across ? width : depth, height, across ? depth : width, color);
  for (let i = 0; i < length; i += 2) {
    const x = i - length / 2;
    const color = [0x63554b, 0x616868, 0x765646, 0x525e60, 0x696964][(i / 2) % 5];
    panel(x + 1, h / 2, 2, h, 0.16, color);
    for (let j = 0; j < 9; j++) panel(x + 0.1 + j * 0.22, h / 2, 0.087, h, 0.2, color - 0x090909);
    panel(x, h / 2, 0.14, h + 0.14, 0.26, P.darkSteel);
  }
  panel(0, h, length, 0.12, 0.25, P.oldOxide);
  panel(0, 0.22, length, 0.44, 0.28, P.concrete);
  panel(0, 2.8, length, 0.12, 0.23, P.darkSteel);
}

function wedge(yard: Steelwork, r: Ramp) {
  const { min, max } = r;
  const h = rampHeight(r, min.z);
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute([
    min.x, 0, max.z, max.x, 0, max.z, min.x, 0, min.z, max.x, 0, min.z,
    min.x, h, min.z, max.x, h, min.z,
  ], 3));
  g.setIndex([0,1,5, 0,5,4, 0,4,2, 1,3,5, 2,4,5, 2,5,3, 0,2,3, 0,3,1]);
  g.computeVertexNormals();
  yard.add(g, P.steel);
  const slope = Math.atan2(h, span(r, 'z'));
  const paint = r.degrees > 45 ? P.oldOxide : P.pipe;
  for (const x of [min.x + 0.08, max.x - 0.08]) {
    yard.box(x, h / 2 + 0.004, mid(r, 'z'), 0.12, 0.007, Math.hypot(span(r, 'z'), h), paint, slope);
  }
  for (let i = 1; i <= 7; i++) {
    const z = min.z + span(r, 'z') * i / 8;
    yard.box(mid(r, 'x'), rampHeight(r, z) + 0.006, z, 1.63, 0.013, 0.048, P.darkSteel, slope);
  }
}

function bench(yard: Steelwork, b: Box) {
  const x = mid(b, 'x'), z = mid(b, 'z'), y = b.max.y;
  const w = span(b, 'x'), d = span(b, 'z');
  yard.box(x, y - 0.07, z, w, 0.14, d, P.wood);
  yard.box(x, y - 0.02, z, w, 0.04, d + 0.01, P.wornEdge);
  yard.box(x, 0.24, z, w - 0.28, 0.12, 0.12, P.oldOxide);
  for (const side of [-1, 1]) {
    const leg = x + side * (w / 2 - 0.18);
    for (const dir of [-1, 1]) {
      yard.box(leg, y / 2 - 0.06, z + dir * (d / 2 - 0.1), 0.135, y - 0.12, 0.14, P.darkSteel);
    }
    yard.box(leg, 0.045, z, 0.23, 0.09, d, P.steel);
    yard.box(leg - side * 0.16, 0.62, z + d / 2 - 0.11, 0.08, 0.52, 0.08, P.steel, 0, 0, side * 0.78);
  }
  if (b === TABLE) {
    yard.box(x, y - 0.13, b.max.z, w, 0.16, 0.025, P.darkSteel);
    for (const u of CAN_OFFSETS) {
      yard.box(u, y - 0.13, b.max.z + 0.018, 0.29, 0.1, 0.02, P.pipe);
      yard.box(u, y - 0.13, b.max.z + 0.032, 0.055, 0.1, 0.01, P.oil, 0, 0, -0.5);
    }
    return;
  }
  // Cantilever the sign over the rear edge, facing the firing line.
  const sx = b.max.x + 0.2, sz = b.min.z - 1.18;
  yard.box(b.min.x, 1.75, b.min.z, 0.1, 3.5, 0.1, P.darkSteel);
  yard.box(b.min.x, 3.45, (b.min.z + sz) / 2, 0.11, 0.11, b.min.z - sz + 0.1, P.steel);
  yard.box(x + 0.26, 3.45, sz, w + 0.62, 0.11, 0.12, P.steel);
  const sign = (u: number, v: number, depth: number, width: number, height: number, color: number) =>
    yard.box(sx + (u + depth) * Math.SQRT1_2, v, sz + (depth - u) * Math.SQRT1_2,
      width, height, 0.06, color, 0, Math.PI / 4);
  sign(0, 2.51, 0, 1.16, 0.84, P.oil);
  sign(0, 2.33, 0.04, 0.72, 0.12, P.carryJaws);
  for (const side of [-1, 1]) {
    sign(side * 0.3, 2.5, 0.04, 0.12, 0.34, P.carryJaws);
    sign(side * 0.23, 2.65, 0.04, 0.26, 0.19, P.carryJaws);
    sign(side * 0.56, 2.51, 0.04, 0.04, 0.84, P.carryJaws);
    for (let i = 0; i < 9; i++) sign(side * 0.4, 2.95 + i * 0.055, 0, i % 2 ? 0.03 : 0.068, 0.06, P.steel);
    yard.box(sx + side * 0.28, 3.44, sz - side * 0.14, 0.07, 0.08, 0.4, P.steel);
    yard.box(x + side * 0.16, y + 0.21, z, 0.15, 0.32, 0.32, P.steel);
    yard.box(x + side * 0.16, y + 0.35, z, 0.17, 0.065, 0.34, P.carryJaws);
  }
  yard.box(x, y + 0.1, z, 0.62, 0.18, 0.36, P.darkSteel);
  yard.box(x, y + 0.16, z, 1, 0.055, 0.055, P.wornEdge);
  yard.box(x + 0.48, y + 0.16, z, 0.04, 0.38, 0.04, P.wornEdge);
}

function skyline(scene: T.Scene) {
  const sky = new T.SphereGeometry(54, 24, 16);
  const vertices = sky.attributes.position;
  const colors = new Float32Array(vertices.count * 3);
  const horizon = new T.Color(P.skyHorizon), zenith = new T.Color(0x719da9);
  for (let i = 0; i < vertices.count; i++) {
    const altitude = T.MathUtils.smoothstep(vertices.getY(i), 0, 36);
    horizon.clone().lerp(zenith, altitude).toArray(colors, i * 3);
  }
  sky.setAttribute('color', new T.BufferAttribute(colors, 3));
  scene.add(new T.Mesh(sky, new T.MeshBasicMaterial({ side: T.BackSide, vertexColors: true, fog: false })));

  const far = new Steelwork();
  // Staggered tiers of cut rock, factory sheds, stacks and a yard crane beyond the fence.
  for (let i = 0; i < 36; i++) {
    const a = i * Math.PI / 18;
    const h = 8 + 3 * Math.sin(i * 2.6) + 2 * Math.cos(i * 0.83);
    far.add(new T.CylinderGeometry(3.5, 7, h, 6).rotateY(a)
      .translate(32 * Math.cos(a), h / 2, 32 * Math.sin(a)), i % 2 ? 0xb28366 : 0x9b7360);
  }
  for (const x of [-17, -11, 9, 16]) {
    const h = 5.5 + Math.sin(x);
    far.box(x, h / 2, -19, 6, h, 6, P.steel);
    far.box(x, h, -19, 6.3, 0.24, 6.3, P.darkSteel);
    for (let i = -2; i < 3; i++) far.box(x + i, h - 0.86, -15.98, 0.86, 0.73, 0.08, P.oil);
    for (let i = 0; i < 2; i++) {
      const height = h + 5 - i * 2;
      const stack = (y: number, length: number, radius: number, color: number) =>
        far.add(new T.CylinderGeometry(radius, radius, length, 10).translate(x + i * 1.7, y, -20), color);
      stack(height / 2, height, 0.56, P.oldOxide);
      stack(height, 0.27, 0.65, P.oil);
      stack(height - 1, 0.62, 0.565, P.wornEdge);
      stack(height - 2.4, 0.62, 0.565, P.wornEdge);
    }
  }
  for (const x of [-6.4, -5.3]) far.box(x, 5.5, -17, 0.18, 11, 0.24, P.darkSteel);
  for (let i = 4; i < 11; i++) far.box(-5.85, i, -17, 0.12, 1.5, 0.14, P.oldOxide, 0, 0, i % 2 ? 0.8 : -0.8);
  for (const y of [10.8, 11.55]) far.box(-3, y, -17, 11, 0.15, 0.35, P.pipe);
  for (let i = -8; i < 3; i++) far.box(i, 11.18, -17, 0.11, 1.22, 0.19, P.pipe, 0, 0, i % 2 ? 0.91 : -0.91);
  far.box(-7.8, 10.32, -17, 1.4, 1, 1.1, P.darkSteel);
  far.box(1.8, 9.22, -17, 0.052, 3.3, 0.05, P.oil);
  far.box(1.8, 7.55, -17, 0.44, 0.49, 0.47, P.pipe);
  far.build(scene, false);
}

function makeCan() {
  const group = new T.Group();
  const body = createScrapMaterial({ color: P.canTin, roughness: 0.36, metalness: 0.32 });
  const stripe = createScrapMaterial({ color: P.canStripe, emissive: P.canStripe, emissiveIntensity: 0.28 });
  const rim = createScrapMaterial({ color: P.ivory });
  function ring(y: number, radius: number, h: number, mat: T.Material) {
    const piece = createFacetedCylinder(radius, radius, h, 8, mat);
    piece.position.y = y;
    group.add(piece);
  }
  ring(0, CAN_RADIUS - 0.004, CAN_HEIGHT, body);
  ring(0, CAN_RADIUS, 0.135, stripe);
  for (const side of [-1, 1]) ring(side * (CAN_HEIGHT / 2 - 0.01), CAN_RADIUS, 0.02, rim);
  const barb = createFacetedCylinder(0, 0.045, 0.24, 6, createScrapMaterial({ color: P.oldOxide }));
  barb.rotation.x = -1.16;
  barb.position.z = 0.15;
  group.add(barb);
  const outline = new T.Mesh(new T.CylinderGeometry(0.127, 0.127, 0.31, 8, 1, true),
    new T.MeshBasicMaterial({ wireframe: true, color: 0x78ffff, depthTest: false, depthWrite: false }));
  outline.renderOrder = 10;
  group.add(outline);
  const shield = new T.Mesh(new T.BoxGeometry(0.14, 0.15, 0.024), createScrapMaterial({ color: P.steel }));
  shield.position.z = CAN_RADIUS;
  const flag = new T.Mesh(new T.BoxGeometry(0.04, 0.09, 0.04), createScrapMaterial({ color: P.pipe }));
  flag.position.y = 0.18;
  group.add(shield, flag);
  return { group, body, stripe, barb, outline, shield, flag };
}

export class RangeScene {
  readonly scene = new T.Scene();
  readonly sun = new T.DirectionalLight(P.sunKey, 3.1);
  private cans = CAN_OFFSETS.map(makeCan);
  private pickups = AMMO_POSITIONS.map(({ x, z }) => {
    const pile = new Steelwork();
    pile.box(0, 0.022, 0, 0.32, 0.044, 0.21, P.oil);
    for (let i = 0; i < 6; i++) {
      const u = (i % 3 - 1) * 0.096, v = i < 3 ? -0.05 : 0.05;
      pile.add(new T.CylinderGeometry(0.037, 0.042, 0.14, 8).translate(u, 0.11, v), 0xffbd37);
      pile.add(new T.CylinderGeometry(0.011, 0.036, 0.065, 8).translate(u, 0.21, v), P.wornEdge);
    }
    const mesh = pile.build(this.scene, false);
    mesh.position.set(x, 0, z);
    return mesh;
  });
  private guides = new T.Group();

  constructor() {
    const { scene, sun } = this;
    scene.background = new T.Color(P.skyTop);
    scene.fog = new T.Fog(P.skyHorizon, 12, 40);
    scene.add(new T.HemisphereLight(0xeef7ff, 0xc6ad91, 1.85));
    sun.position.set(-9, 16, 5);
    sun.target.position.set(0, 0, -4);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    Object.assign(sun.shadow.camera, { left: -15, right: 15, top: 15, bottom: -15, near: 0.5, far: 42 });
    sun.shadow.camera.updateProjectionMatrix();
    sun.shadow.normalBias = 0.018;
    sun.shadow.bias = -0.00062;
    sun.shadow.autoUpdate = false;
    sun.shadow.needsUpdate = true;
    scene.add(sun, sun.target);
    skyline(scene);
    scene.add(this.guides);

    const ground = createScrapMaterial({ color: 0xffedd6, metalness: 0 });
    ground.map = createRangeFloorTexture();
    const floor = new T.Mesh(new T.PlaneGeometry(RANGE.right - RANGE.left, RANGE.back - RANGE.front), ground);
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(0, RANGE.floor, (RANGE.front + RANGE.back) / 2);
    floor.receiveShadow = true;
    scene.add(floor);
    const yard = new Steelwork();
    for (const b of SOLIDS) {
      if (WALLS.includes(b)) wall(yard, b);
      else if (b === BITE_RAIL) {
        const x = mid(b, 'x'), z = mid(b, 'z'), w = span(b, 'x');
        yard.box(x, 0.525, z, w, b.max.y, span(b, 'z'), P.darkSteel);
        for (const side of [-1, 1]) {
          const face = z + side * 0.104;
          yard.box(x, 0.88, face, w, 0.24, 0.01, P.oil);
          for (let i = -3; i <= 3; i++) yard.box(x + i * 0.21, 0.88, face + side * 0.01,
            0.105, 0.235, 0.012, P.pipe, 0, 0, -0.48);
          yard.box(x + side * 0.69, 0.36, z, 0.1, 0.72, 0.23, P.oldOxide);
        }
        yard.box(x, 1.026, z, w, 0.048, 0.232, P.wornEdge);
      }
      else if (b === PLATFORM) yard.box(mid(b, 'x'), b.max.y / 2, mid(b, 'z'), span(b, 'x'), b.max.y, span(b, 'z'), P.concrete);
      else if (b === VISE || b === TABLE) bench(yard, b);
    }
    RAMPS.forEach(r => wedge(yard, r));
    yard.box(0, 0.003, 0, 6.4, 0.005, 0.17, P.pipe);
    for (const side of [-1, 1]) {
      for (let i = 0; i < 8; i++) yard.box(side * 2.52, 0.003, -i - 0.5, 0.056, 0.005, 0.69, P.wornEdge);
      for (let i = 0; i < 14; i++) yard.box(side * (3.1 - 0.21 * i), 0.007, 0, 0.075, 0.005, 0.17, P.oil, 0, 0.48);
    }
    // A dark backstop behind the cans keeps pale rims visible against the fence.
    yard.box(0, 1.56, RANGE.front + 0.05, 8.6, 2.64, 0.08, P.darkSteel);
    for (const x of CAN_OFFSETS) {
      yard.box(x * 1.75, 1.45, RANGE.front + 0.108, 1.39, 2.38, 0.055, P.oil);
      yard.box(x * 1.75, 2.6, RANGE.front + 0.15, 0.55, 0.065, 0.04, P.wornEdge);
    }
    // Stencil the firing distance in paint at the center of the line.
    const plate = document.createElement('canvas');
    plate.width = 256;
    plate.height = 96;
    const ink = plate.getContext('2d')!;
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
    marker.rotation.x = -Math.PI / 2;
    marker.position.set(0, 0.013, 0);
    scene.add(marker);
    yard.build(scene);
    for (const can of this.cans) scene.add(can.group);
  }

  update(range: SimSnapshot['range'], alpha: number, tick: number) {
    this.pickups.forEach((mesh, i) => { mesh.visible = range.pickups[i] > 0; });
    while (this.guides.children.length < range.guides.length) {
      this.guides.add(new T.Mesh(new T.OctahedronGeometry(0.04),
        new T.MeshBasicMaterial({ color: 0xffdb49, depthTest: false, depthWrite: false })));
    }
    this.guides.children.forEach((mark, i) => {
      mark.visible = !!range.guides[i];
      if (mark.visible) mark.position.copy(range.guides[i]);
    });
    for (const c of range.cans) {
      const { group, body, stripe, barb, outline, shield, flag } = this.cans[c.id];
      const { previousPosition: a, position: b, previousRotation: r, rotation: s } = c;
      const mix = T.MathUtils.lerp;
      const y = mix(a.y, b.y, alpha) + (c.settled ? CAN_RADIUS : CAN_HEIGHT / 2);
      if (group.position.y !== y || group.position.x !== b.x || group.position.z !== b.z || (!c.standing && !c.settled)) {
        this.sun.shadow.needsUpdate = true;
      }
      group.position.set(mix(a.x, b.x, alpha), y, mix(a.z, b.z, alpha));
      group.rotation.set(mix(r.x, s.x, alpha), mix(r.y, s.y, alpha), mix(r.z, s.z, alpha), 'YXZ');
      body.color.setHex(c.rust ? P.rust : P.canTin);
      stripe.color.setHex(c.rust ? P.oldOxide : P.canStripe);
      barb.visible = c.rust;
      shield.visible = c.guard && c.standing;
      flag.visible = c.windingUp && c.standing;
      outline.visible = c.markedUntil > tick;
      body.emissive.setHex(c.scorch ? 0xff5108 : 0);
      body.emissiveIntensity = c.scorch ? Math.min(1, (c.scorchUntil - tick) / 30) : 0;
      stripe.emissive.setHex(c.scorch ? 0xff9900 : P.canStripe);
      stripe.emissiveIntensity = c.scorch ? 1 : 0.28;
    }
  }

  dispose() {
    this.sun.dispose();
    disposeObjectTree(this.scene);
  }
}
