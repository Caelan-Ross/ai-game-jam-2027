import * as T from 'three';
import { FIELD_SWAP_TICKS, PARTS, type PartId, type SimSnapshot, type WeaponId } from '../sim';
import { PALETTE as P, createFacetedBox, createFacetedCylinder, createSawbladeStencilTexture,
  createScrapMaterial, disposeObjectTree } from './lowPolyFactory';

type Metal = T.MeshStandardMaterial;

// Parts share a local attachment frame. Positive Z faces the shooter.
class Kit {
  readonly root = new T.Group();
  readonly parts = new Map<PartId, T.Group>();
  private paints = new Map<number, Metal>();

  part(id: PartId) {
    const group = new T.Group();
    group.name = PARTS[id].name;
    this.parts.set(id, group);
    this.root.add(group);
    return group;
  }

  paint(color: number) {
    if (!this.paints.has(color)) this.paints.set(color, createScrapMaterial({ color }));
    return this.paints.get(color)!;
  }

  box(parent: T.Group, color: number, x: number, y: number, z: number, w: number, h: number, d: number) {
    const piece = createFacetedBox(w, h, d, this.paint(color), false, false);
    piece.position.set(x, y, z);
    parent.add(piece);
    return piece;
  }

  pipe(parent: T.Group, color: number, x: number, y: number, z: number, r: number, length: number,
    sides: 6 | 8 | 12 = 12) {
    const piece = createFacetedCylinder(r, r, length, sides, this.paint(color), false, false);
    piece.rotation.x = Math.PI / 2;
    piece.position.set(x, y, z);
    parent.add(piece);
    return piece;
  }
}

function rifle() {
  const k = new Kit();
  const root = k.root;
  k.box(root, P.darkSteel, 0, 0, 0, 0.21, 0.215, 0.5);
  k.box(root, P.steel, 0, 0.107, 0, 0.165, 0.034, 0.47);
  k.box(root, P.wood, 0, -0.04, 0.34, 0.174, 0.17, 0.23);
  k.box(root, P.pipe, 0, 0.01, 0.23, 0.216, 0.16, 0.073);
  k.box(root, P.oil, 0, -0.185, -0.134, 0.123, 0.22, 0.17).rotation.x = 0.17;
  for (const side of [-1, 1]) {
    k.pipe(root, P.wornEdge, side * 0.077, 0.048, 0.269, 0.013, 0.018, 6);
    k.pipe(root, P.steel, side * 0.065, -0.01, 0.46, 0.038, 0.45, 8);
    k.box(root, P.oldOxide, side * 0.107, 0, -0.028, 0.022, 0.12, 0.35);
  }
  const bolt = k.part('bolt');
  k.pipe(bolt, P.wornEdge, -0.111, 0.048, 0, 0.028, 0.24);
  const lever = new T.Group();
  lever.position.set(-0.117, 0.015, 0.077);
  bolt.add(lever);
  k.box(lever, P.steel, -0.064, 0, 0, 0.16, 0.028, 0.035);
  k.box(lever, P.wornEdge, -0.14, 0.032, 0, 0.033, 0.086, 0.036).rotation.z = 0.3;
  k.pipe(lever, P.oil, -0.15, 0.07, 0.02, 0.034, 0.14, 8);
  for (let i = 0; i < 3; i++) k.pipe(lever, P.tape, -0.15, 0.07, i * 0.032, 0.036, 0.028, 8);
  const ratchet = k.part('ratchet');
  const wheel = new T.Group();
  wheel.position.set(-0.144, 0.052, 0.075);
  ratchet.add(wheel);
  k.pipe(wheel, P.oil, 0, 0, 0, 0.099, 0.07);
  const heat = createScrapMaterial({ color: P.pipe, emissive: P.flame });
  const hub = k.pipe(wheel, P.pipe, 0, 0, 0.04, 0.081, 0.025);
  hub.material = heat;
  k.pipe(wheel, P.steel, 0, 0, 0.065, 0.04, 0.043, 6);
  for (let i = 0; i < 10; i++) {
    const a = i * Math.PI / 5;
    k.box(wheel, P.wornEdge, -0.1 * Math.sin(a), 0.1 * Math.cos(a), 0, 0.038, 0.04, 0.054).rotation.z = a;
  }

  const barrel = k.part('welded_pipe');
  k.pipe(barrel, P.steel, 0, 0, -0.53, 0.066, 0.58);
  for (const z of [-0.36, -0.64]) {
    k.pipe(barrel, P.wornEdge, 0, 0, z, 0.073, 0.037);
    k.box(barrel, P.oil, -0.036, 0.067, z, 0.044, 0.03, 0.04);
  }
  const fan = k.part('split_chute');
  for (const side of [-1, 1]) {
    k.box(fan, P.flame, side * 0.1, 0, -0.51, 0.18, 0.078, 0.45).rotation.y = -side * 0.28;
    k.box(fan, P.darkSteel, side * 0.173, 0, -0.52, 0.03, 0.105, 0.46).rotation.y = -side * 0.28;
    k.box(fan, P.pipe, side * 0.13, 0, -0.738, 0.264, 0.096, 0.065).rotation.y = -side * 0.34;
  }
  k.pipe(root, P.oil, 0, 0, -0.81, 0.086, 0.114);
  k.pipe(root, P.pipe, 0, 0, -0.82, 0.09, 0.035);
  const whistle = k.part('whistle_cap');
  k.pipe(whistle, P.steel, 0, 0, -0.933, 0.07, 0.16);
  k.box(whistle, P.wornEdge, 0, 0.074, -0.967, 0.036, 0.054, 0.038);
  const brake = k.part('scrap_brake');
  k.pipe(brake, P.pipe, 0, 0, -0.968, 0.098, 0.22);
  for (let i = 0; i < 3; i++) {
    const z = -0.912 - i * 0.06;
    k.pipe(brake, P.oil, 0, 0, z, 0.02, 0.202, 8).rotation.x = 0;
    k.pipe(brake, P.oil, 0, 0, z, 0.021, 0.202, 8).rotation.y = Math.PI / 2;
  }

  const sight = k.part('tube_sight');
  k.box(sight, P.oil, 0, 0.133, -0.05, 0.098, 0.06, 0.23);
  k.pipe(sight, P.steel, 0, 0.195, -0.046, 0.079, 0.31);
  for (const z of [-0.193, 0.101]) k.pipe(sight, P.oil, 0, 0.195, z, 0.092, 0.066);
  k.pipe(sight, P.pipe, 0, 0.195, 0.136, 0.081, 0.012);
  k.pipe(sight, 0x172831, 0, 0.195, 0.145, 0.066, 0.012);
  k.pipe(sight, 0x547279, -0.021, 0.217, 0.153, 0.016, 0.004, 6);
  k.pipe(sight, P.oil, 0, 0.276, -0.05, 0.032, 0.048, 8).rotation.x = 0;
  const saw = k.part('sawblade_sight');
  saw.position.y = 0.045;
  k.box(saw, P.oil, 0, 0.094, 0, 0.082, 0.078, 0.046);
  k.box(saw, P.steel, 0, 0.156, 0, 0.35, 0.103, 0.052);
  for (let i = -4; i <= 4; i++) {
    const tooth = createFacetedCylinder(0, 0.027, 0.06, 6, k.paint(P.wornEdge));
    tooth.position.set(i * 0.038, 0.228, 0);
    tooth.rotation.z = -0.28;
    saw.add(tooth);
  }
  const face = createScrapMaterial({ color: 0xffffff, metalness: 0 });
  face.map = createSawbladeStencilTexture();
  const stencil = new T.Mesh(new T.PlaneGeometry(0.35, 0.09), face);
  stencil.position.set(0, 0.159, 0.027);
  saw.add(stencil);

  k.box(root, P.oil, -0.118, -0.05, -0.314, 0.095, 0.077, 0.38);
  const barb = k.part('rusted_harpoon');
  k.pipe(barb, P.oldOxide, -0.18, -0.03, -0.455, 0.026, 0.65, 8);
  for (const side of [-1, 1]) {
    k.box(barb, P.oldOxide, -0.18 + side * 0.028, -0.03, -0.72, 0.034, 0.048, 0.15).rotation.y = side * 0.48;
  }
  const tow = k.part('tow_hook');
  k.pipe(tow, P.pipe, -0.186, -0.026, -0.26, 0.105, 0.068);
  k.pipe(tow, P.darkSteel, -0.186, -0.026, -0.22, 0.062, 0.026);
  k.pipe(tow, P.wornEdge, -0.186, -0.026, -0.2, 0.024, 0.026, 6);
  const hook = new T.Mesh(new T.TorusGeometry(0.074, 0.021, 6, 10, 4.7), k.paint(P.pipe));
  hook.rotation.z = 1.55;
  hook.position.set(-0.235, -0.02, -0.592);
  tow.add(hook);
  return { k, wheel, heat, lever };
}

function revolver() {
  const k = new Kit();
  const frame = k.root;
  k.box(frame, P.darkSteel, 0, -0.113, 0.026, 0.159, 0.069, 0.393);
  k.box(frame, P.steel, 0, 0.109, -0.04, 0.101, 0.04, 0.4);
  k.pipe(frame, P.steel, 0, 0.054, -0.335, 0.079, 0.408, 8);
  k.pipe(frame, P.wornEdge, 0, 0.054, -0.51, 0.084, 0.047, 8);
  k.box(frame, P.pipe, 0, 0.15, -0.49, 0.022, 0.054, 0.046);
  const cylinder = k.part('gate_six');
  k.pipe(cylinder, P.oldOxide, 0, 0, 0, 0.139, 0.246);
  for (let i = 0; i < 6; i++) {
    const x = Math.cos(i * Math.PI / 3) * 0.089, y = Math.sin(i * Math.PI / 3) * 0.089;
    k.pipe(cylinder, P.oil, x, y, 0.126, 0.038, 0.017, 8);
    k.pipe(cylinder, P.pipe, x, y, 0.137, 0.031, 0.016, 8);
    k.pipe(cylinder, P.darkSteel, x, y, 0.147, 0.01, 0.008, 6);
  }
  k.pipe(cylinder, P.steel, 0, 0, 0.139, 0.04, 0.066, 6);
  k.box(frame, P.wood, 0, -0.179, 0.2, 0.117, 0.34, 0.119).rotation.x = -0.33;
  const rag = k.part('rag_grip');
  for (let i = 0; i < 4; i++) {
    k.box(rag, P.tape, 0, -0.077 - i * 0.045, 0.17 + i * 0.015, 0.13, 0.04, 0.14).rotation.z = 0.13;
  }
  const bow = k.part('knuckle_bow');
  k.box(bow, P.pipe, -0.135, -0.179, 0.167, 0.04, 0.282, 0.058);
  for (const y of [-0.058, -0.299]) {
    k.box(bow, P.pipe, -0.068, y, 0.167, 0.137, 0.04, 0.058);
    k.pipe(bow, P.steel, -0.133, y, 0.2, 0.015, 0.014, 6);
  }
  return { k, cylinder };
}

function spear() {
  const k = new Kit();
  k.box(k.root, P.steel, 0, 0, -0.17, 0.072, 0.088, 1.8);
  k.box(k.root, P.wood, -0.038, 0, -0.12, 0.02, 0.05, 1.57);
  for (const z of [0.1, 0.16, 0.22, -0.65, -0.71, -0.77]) k.pipe(k.root, P.tape, 0, 0, z, 0.063, 0.052, 8);
  k.pipe(k.root, P.pipe, 0, 0, -1, 0.078, 0.115, 8);
  const spike = k.part('rusted_spike');
  const point = createFacetedCylinder(0, 0.105, 0.52, 6, k.paint(P.oldOxide));
  point.position.z = -1.3;
  point.rotation.x = -Math.PI / 2;
  spike.add(point);
  const fork = k.part('stove_fork');
  k.box(fork, P.oil, 0, 0, -1.054, 0.347, 0.079, 0.089);
  for (const side of [-1, 1]) {
    k.pipe(fork, P.steel, side * 0.15, 0, -1.28, 0.04, 0.48, 6);
    k.pipe(fork, P.wornEdge, side * 0.15, 0, -1.511, 0.041, 0.069, 6);
  }
  return k;
}

export class ViewmodelRenderer {
  private scene = new T.Scene();
  private camera = new T.PerspectiveCamera(60, 1, 0.018, 6);
  private ar = rifle();
  private six = revolver();
  private kits: Record<WeaponId, Kit> = { rifle: this.ar.k, revolver: this.six.k, spear: spear() };
  private guard = 0;
  private aim = 0;
  private walk = 0;
  private spin = 0;
  private lunge = 0;
  readonly muzzle = new T.Vector3();

  constructor() {
    const key = new T.DirectionalLight(P.sunKey, 2.28);
    key.position.set(-3, 4, 2);
    this.scene.add(key, new T.HemisphereLight(0xfff8ec, 0xa29288, 1.84));
    for (const k of Object.values(this.kits)) this.scene.add(k.root);
  }

  update(s: SimSnapshot, aspect: number, dt: number) {
    const { weapon: w, player: p, reducedShake } = s;
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
    const kit = this.kits[w.active];
    for (const k of Object.values(this.kits)) k.root.visible = k === kit;
    for (const [id, part] of kit.parts) {
      const preview = w.fit && w.fit.ticks <= FIELD_SWAP_TICKS / 2 && PARTS[id].socket === w.fit.socket;
      part.visible = preview ? id === w.fit?.partId : w.plan.partIds.includes(id);
    }
    const speed = p.grounded && !reducedShake ? Math.hypot(p.velocity.x, p.velocity.z) : 0;
    this.walk += speed * dt * 2.1;
    const smooth = (n: number, target: number) => T.MathUtils.damp(n, target, 17, dt);
    this.guard = smooth(this.guard, Number(w.guarding));
    this.aim = smooth(this.aim, Number(w.ads));
    const draw = w.drawTicks / w.plan.drawTicks;
    const fit = w.fit ? Math.sin(Math.PI * w.fit.ticks / FIELD_SWAP_TICKS) : 0;
    const reload = w.plan.weapon !== 'spear' ? Math.sin(Math.PI * w.reloadTicks / w.plan.reloadTicks) : 0;
    const dip = draw * draw * 0.56 + fit * 0.41 + reload * 0.127;
    const kick = reducedShake ? 0 : Math.min(1, w.recoil.pitch * 23);
    const root = kit.root;
    const x = Math.min(aspect / 1.65, 1.09) * 0.385 - this.aim * 0.086;
    root.position.set(x + Math.sin(this.walk) * speed * 0.0017,
      -0.376 - dip + Math.cos(2 * this.walk) * speed * 0.0012, -0.93 + kick * 0.07);
    root.rotation.set(kick * 0.046, 0.145, reload * 0.67 - draw * 0.39, 'YXZ');
    if (w.active === 'rifle') {
      const cycle = Math.sin(Math.PI * w.cycleTicks / PARTS.bolt.stats.cycleTicks);
      this.ar.lever.position.z = 0.077 + cycle * 0.14;
      this.ar.lever.rotation.z = -cycle * 0.63;
      if (!w.jamTicks && w.cycleTicks) this.spin += dt * 14;
      this.ar.wheel.rotation.z = this.spin;
      this.ar.heat.emissive.setHex(w.jamTicks ? P.danger : P.flame);
      this.ar.heat.emissiveIntensity = w.heat >= 10 ? 1.25 : 0;
    } else if (w.active === 'revolver') {
      root.position.y += 0.104;
      root.position.z += 0.146;
      this.six.cylinder.rotation.z = (w.ammo.revolver.loaded + w.cycleTicks / PARTS.gate_six.stats.cycleTicks) * Math.PI / 3;
    } else {
      const charge = Math.min(1, w.chargeTicks / w.plans.spear.chargeTicks);
      this.lunge = w.thrust ? 1 - (w.thrust.contact - s.tick) / w.plans.spear.contactTicks
        : smooth(this.lunge, 0);
      root.position.z += charge * 0.24 - this.lunge * 0.55;
      root.position.x -= this.guard * 0.19;
      root.position.y += this.guard * 0.12;
      root.rotation.x = 0.137 + this.guard * 0.24;
      root.rotation.y = 0.13 + this.guard * 1.03;
    }
    root.updateMatrixWorld();
    this.muzzle.set(0, w.active === 'rifle' ? 0 : 0.055, w.active === 'rifle' ? -1.03 : -0.54)
      .applyMatrix4(root.matrixWorld).project(this.camera);
  }

  draw(renderer: T.WebGLRenderer) {
    renderer.clearDepth();
    renderer.render(this.scene, this.camera);
  }

  dispose() { disposeObjectTree(this.scene); }
}
