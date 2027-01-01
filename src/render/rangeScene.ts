import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { AMMO_POSITIONS, BITE_RAIL, CAN_HEIGHT, CAN_OFFSETS, CAN_RADIUS, PLATFORM, RAMPS, RANGE, SOLIDS, TABLE, VISE,
  WALLS, rampHeight, type Box, type Ramp, type SimSnapshot } from '../sim';
import { PALETTE as P, createFacetedCylinder, createGroundMaterial, paintGeometry, surface, weatheredMaterial,
  createScrapMaterial, disposeObjectTree } from './lowPolyFactory';

const mid = (b: Box, k: 'x' | 'z') => (b.min[k] + b.max[k]) / 2;
const span = (b: Box, k: 'x' | 'z') => b.max[k] - b.min[k];

// Bake the painted steelwork once. Vertex colors keep seams and ribs out of the draw-call budget.
class Steelwork {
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

  build(scene: T.Object3D, shadows = true) {
    const mat = weatheredMaterial();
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
  const panel = (u: number, y: number, width: number, height: number, depth: number, color: number, slot?: number) =>
    yard.box(mid(wall, 'x') + (across ? u : 0), y, mid(wall, 'z') + (across ? 0 : u),
      across ? width : depth, height, across ? depth : width, color, 0, 0, 0, slot);
  for (let i = 0; i < length; i += 2) {
    const x = i - length / 2;
    const color = [0xa07b60, 0x7b8284, 0xad6a49, 0x687077, 0xa6957b][(i / 2) % 5];
    panel(x + 1, h / 2, 1.984, h, 0.16, color, surface.sheet);
    for (let j = 0; j < 9; j++) panel(x + 0.14 + j * 0.22, h / 2, 0.042, h - 0.12, 0.19, color - 0x090909, surface.steel);
    panel(x, h / 2, 0.14, h + (across ? 0.14 : 0.16), 0.26, P.darkSteel);
  }
  panel(0, h, length - 0.2, 0.12, 0.25, P.oldOxide);
  panel(0, 0.215, length - 0.2, 0.45, 0.28, P.concrete);
  panel(0, 2.8, length - 0.2, 0.12, 0.23, P.darkSteel);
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
  yard.box(x, y - 0.095, z, w - 0.02, 0.09, d - 0.02, P.oldOxide);
  for (let i = -1; i <= 1; i++) {
    yard.box(x, y - 0.025, z + i*d/3, w, 0.05, d/3 - 0.006, P.wood);
  }
  yard.box(x, 0.24, z, w - 0.28, 0.12, 0.12, P.oldOxide);
  for (const side of [-1, 1]) {
    const leg = x + side * (w / 2 - 0.18);
    for (const dir of [-1, 1]) {
      yard.box(leg, y / 2 - 0.035, z + dir * (d / 2 - 0.1), 0.135, y - 0.19, 0.14, P.darkSteel);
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
  sign(0, 2.51, 0, 1.16, 0.84, 0x60626a);
  const stencil = 0xd7e8ca;
  sign(0, 2.33, 0.04, 0.72, 0.1, stencil);
  for (const side of [-1, 1]) {
    sign(side * 0.3, 2.467, 0.04, 0.12, 0.17, stencil);
    sign(side * 0.23, 2.65, 0.04, 0.26, 0.19, stencil);
    sign(side * 0.555, 2.51, 0.04, 0.04, 0.834, P.oldOxide);
    for (const v of [2.18, 2.84]) {
      yard.add(new T.CylinderGeometry(0.031, 0.031, 0.022, 6).rotateX(Math.PI/2).rotateY(Math.PI/4)
        .translate(sx+(side*0.47+0.039)*Math.SQRT1_2, v, sz+(0.039-side*0.47)*Math.SQRT1_2), P.steel);
    }
    for (let i = 0; i < 9; i++) sign(side * 0.4, 2.953 + i * 0.055, i % 2 ? -0.012 : 0.006, i % 2 ? 0.03 : 0.068, 0.06, P.steel);
    yard.box(sx + side * 0.28, 3.44, sz - side * 0.14, 0.07, 0.08, 0.38, P.steel);
    yard.box(x + side * 0.16, y + 0.21, z, 0.15, 0.32, 0.32, P.steel, 0, 0, 0, surface.girder);
    yard.box(x + side * 0.16, y + 0.35, z, 0.17, 0.065, 0.34, stencil, 0, 0, 0, surface.girder);
  }
  yard.box(x, y + 0.1, z, 0.62, 0.18, 0.36, P.darkSteel);
  yard.box(x, y + 0.16, z, 1, 0.055, 0.055, P.wornEdge);
  yard.box(x + 0.474, y + 0.16, z, 0.04, 0.38, 0.04, P.wornEdge);
}

// Recess the ties into the dirt. Keep the rail heads low and the gantry feet at the boundary, outside the player's path.
function railYard(yard: Steelwork) {
  const angle = -0.37, x0 = -2.34;
  const track = (u: number, y: number, v: number, w: number, h: number, d: number, color: number) =>
    yard.box(x0 + u*Math.cos(angle) + v*Math.sin(angle), y, -4 + v*Math.cos(angle) - u*Math.sin(angle),
      w, h, d, color, 0, angle);
  for (let i = -14; i <= 14; i++) {
    const v = i * 0.7;
    track(0, -0.051, v, 2.54, 0.146, 0.248, P.wood);
    for (const s of [-1, 1]) {
      track(s*0.84, 0.026, v, 0.42, 0.024, 0.21, P.oldOxide);
      track(s*0.99, 0.044, v, 0.059, 0.027, 0.058, P.darkSteel);
    }
  }
  for (const s of [-1, 1]) {
    track(s*0.84, 0.043, 0, 0.165, 0.029, 20.55, P.oldOxide);
    track(s*0.84, 0.079, 0, 0.072, 0.061, 20.54, P.darkSteel);
    track(s*0.84, 0.115, 0, 0.115, 0.036, 20.56, 0x88776a);
  }

  // Windblown ballast along the sleepers and tufts of dry grass under the fence.
  for (let i = 0; i < 96; i++) {
    const z = -13.2 + (i * 1.767) % 18;
    const x = x0 + (z+4)*Math.tan(angle) + (i%2 ? -1 : 1)*(1.38 + 0.65*Math.sin(i*3.4));
    const size = 0.03 + 0.065*Math.sin(i*4.2)**2;
    yard.add(new T.DodecahedronGeometry(size).scale(1.3, 0.46, 0.92).rotateY(i*1.37)
      .translate(x, 0.003, z), i%3 ? 0x886749 : 0xbe9871);
  }
  for (const [x, z] of [[-7.3,-11.6], [-5.3,-12.2], [-4.6,-6.6], [4.1,-8.9], [6.9,-12.3], [8.2,-11.8]]) {
    for (let i = 0; i < 13; i++) {
      const h = 0.31 + 0.19*Math.cos(i*7);
      yard.add(new T.ConeGeometry(0.045, h, 4).rotateZ(Math.sin(i)*0.82).rotateY(i*2)
        .translate(x + Math.sin(i*5)*0.23, h*0.34, z + Math.cos(i*3)*0.13), i%2 ? 0xcd9951 : 0x967447);
    }
  }

  const beam = (x: number, y: number, z: number, w: number, h: number, d: number, rz = 0) =>
    yard.box(x, y, z, w, h, d, 0x887f79, 0, 0, rz, surface.girder);
  const z = -6.35, y = 4.26;
  for (let i = -4; i <= 4; i++) {
    const x = i*2.2;
    beam(x, y, z, 2.198, 0.76, 0.21);
    beam(x - 1.1, y, z, 0.084, 0.77, 0.49);
    for (const s of [-1, 1]) for (const sign of [-1, 1]) {
      yard.add(new T.CylinderGeometry(0.045, 0.045, 0.07, 6).rotateX(Math.PI/2)
        .translate(x+s*0.94, y+sign*0.27, z+0.115), P.steel);
    }
  }
  for (const s of [-1, 1]) {
    beam(0, y+s*0.402, z, 19.87, 0.087, 0.62);
    beam(s*9.83, 2.37, z, 0.23, 4.72, 0.68);
    beam(s*9.69, 2.35, z, 0.11, 4.69, 0.95);
    beam(s*8.2, 2.55, z, 0.28, 4.04, 0.35, s*0.81);
    beam(s*7.95, 2.7, z, 0.36, 3.44, 0.12, s*0.81);
    for (const x of [4.65, 6.85]) {
      beam(s*x, y, z+0.138, 0.42, 0.73, 0.094);
      for (const dy of [-0.25, 0.25]) for (const dx of [-0.11, 0.11]) {
        yard.add(new T.CylinderGeometry(0.041, 0.041, 0.05, 6).rotateX(Math.PI/2)
          .translate(s*x+dx, y+dy, z+0.193), P.darkSteel);
      }
    }
    // Rows of salvage against the far fence, well clear of the shooting lane.
    for (const [x, depth] of [[5.9, -13.53], [6.68, -13.51], [6.33, -12.82]]) {
      const drum = (radius: number, height: number, cy: number, color: number) =>
        yard.add(new T.CylinderGeometry(radius, radius, height, 12).translate(s*x, cy, depth), color, surface.girder);
      drum(0.36, 1.06, 0.522, 0xb26340);
      for (const h of [0.04, 0.33, 0.71, 1.044]) drum(0.38, 0.049, h, P.steel);
    }
    for (let i = 0; i < (s < 0 ? 3 : 2); i++) {
      const x = s*(8.55 + (i === 2 ? 0.5 : i*1.08)), cy = i === 2 ? 1.55 : 0.51;
      yard.box(x, cy, -12.64, 1, 1, 1, P.wood);
      for (const sign of [-1, 1]) {
        yard.box(x+sign*0.38, cy, -12.64, 0.089, 1.025, 1.032, P.darkSteel);
      }
      yard.box(x, cy, -12.106, 1.2, 0.136, 0.056, P.wood, 0, 0, 0.76);
    }
  }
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
  // Draw through the remaining gaps after opaque yard geometry writes depth.
  const dome = new T.Mesh(sky, new T.MeshBasicMaterial({ side: T.BackSide, vertexColors: true, fog: false }));
  dome.renderOrder = 3;
  scene.add(dome);

  const far = new Steelwork();
  // Staggered tiers of cut rock, factory sheds, stacks and a yard crane beyond the fence.
  for (let i = 0; i < 36; i++) {
    const a = i * Math.PI / 18;
    const h = 8 + 3 * Math.sin(i * 2.6) + 2 * Math.cos(i * 0.83);
    far.add(new T.CylinderGeometry(3.5, 7, h, 6).rotateY(a)
      .translate(32 * Math.cos(a), h / 2 - 0.01 * (i+1), 32 * Math.sin(a)), i % 2 ? 0xb28366 : 0x9b7360);
  }
  for (const x of [-17, -11, 9, 16]) {
    const h = 5.5 + Math.sin(x);
    far.box(x, h / 2, -19, 6, h, 6, P.steel);
    far.box(x, h, -19, 5.98, 0.24, 6.3, P.darkSteel);
    for (let i = -2; i < 3; i++) far.box(x + i, h - 0.86, -15.98, 0.86, 0.73, 0.08, P.oil);
    for (let i = 0; i < 2; i++) {
      const height = h + 5 - i * 2;
      const stack = (y: number, length: number, radius: number, color: number) =>
        far.add(new T.CylinderGeometry(radius, radius, length, 10).translate(x + i * 1.7, y, -20), color);
      stack(height / 2 + 0.4, height - 0.8, 0.56, P.oldOxide);
      stack(height, 0.27, 0.65, P.oil);
      stack(height - 1, 0.62, 0.565, P.wornEdge);
      stack(height - 2.4, 0.62, 0.565, P.wornEdge);
    }
  }
  for (const x of [-6.4, -5.3]) far.box(x, 5.5, -17, 0.18, 11, 0.24, P.darkSteel);
  for (let i = 4; i < 11; i++) far.box(-5.85, i, -17, 0.12, 1.5, i % 2 ? 0.14 : 0.16, P.oldOxide, 0, 0, i % 2 ? 0.8 : -0.8);
  for (const y of [10.8, 11.55]) far.box(-3, y, -17, 11, 0.15, 0.35, P.pipe);
  for (let i = -8; i < 3; i++) far.box(i, 11.18, -17, 0.11, 1.22, i % 2 ? 0.19 : 0.21, P.pipe, 0, 0, i % 2 ? 0.91 : -0.91);
  far.box(-7.8, 10.32, -17, 1.44, 1, 1.1, P.darkSteel);
  far.box(1.8, 9.22, -17, 0.052, 3.3, 0.05, P.oil);
  far.box(1.8, 7.55, -17, 0.44, 0.49, 0.47, P.pipe);
  far.build(scene, false).renderOrder = 2;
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
  ring(0, CAN_RADIUS - 0.004, CAN_HEIGHT - 0.024, body);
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
  readonly sun = new T.DirectionalLight(P.sunKey, 2.84);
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
    scene.fog = new T.Fog(P.skyHorizon, 8, 35);
    scene.add(new T.HemisphereLight(0xc4d7fa, 0xb89077, 1.02));
    sun.position.set(-13, 13, 4.5);
    sun.target.position.set(0, 0, -4);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    Object.assign(sun.shadow.camera, { left: -15, right: 15, top: 15, bottom: -15, near: 0.5, far: 42 });
    sun.shadow.camera.updateProjectionMatrix();
    sun.shadow.radius = 1.35;
    sun.shadow.normalBias = 0.009;
    sun.shadow.bias = -0.00018;
    sun.shadow.autoUpdate = false;
    sun.shadow.needsUpdate = true;
    scene.add(sun, sun.target);
    skyline(scene);
    scene.add(this.guides);

    const ground = createGroundMaterial();
    const floor = new T.Mesh(new T.PlaneGeometry(RANGE.right - RANGE.left, RANGE.back - RANGE.front), ground);
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(0, RANGE.floor, (RANGE.front + RANGE.back) / 2);
    floor.receiveShadow = true;
    floor.renderOrder = 1;
    scene.add(floor);
    const yard = new Steelwork();
    railYard(yard);
    for (const b of SOLIDS) {
      if (WALLS.includes(b)) wall(yard, b);
      else if (b === BITE_RAIL) {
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
      for (let i = 0; i < 8; i++) yard.box(side * 2.52, 0.003, -i - 0.5, 0.056, 0.005, 0.69, P.wornEdge);
      for (let i = 0; i < 14; i++) yard.box(side * (3.1 - 0.21 * i), 0.007, 0, 0.075, 0.005, 0.17, P.oil, 0, 0.48);
    }
    // A dark backstop behind the cans keeps pale rims visible against the fence.
    yard.box(0, 1.56, RANGE.front + 0.05, 8.6, 2.64, 0.08, 0x505053, 0, 0, 0, surface.girder);
    for (const x of CAN_OFFSETS) {
      yard.box(x * 1.75, 1.45, RANGE.front + 0.108, 1.39, 2.38, 0.055, 0x3f4247, 0, 0, 0, surface.girder);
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
      marker.rotation.x = -Math.PI / 2;
      marker.position.set(0, 0.013, 0);
      scene.add(marker);
    }
    yard.build(scene).name = 'yard';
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
