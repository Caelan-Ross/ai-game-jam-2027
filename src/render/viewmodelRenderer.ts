import * as T from 'three';
import { FIELD_SWAP_TICKS, type SimSnapshot, type WeaponId } from '../sim';
import { PALETTE as P } from './lowPolyFactory';
import { spearExtension } from './weapons/parts/spearParts';
import { WeaponAssembly, createRifleFrame, createRevolverFrame, createSpearFrame } from './weapons';

const { damp, lerp, smoothstep } = T.MathUtils;
const kicks = {
  bolt: { back: 0.077, pitch: 0.096, decay: 16 },
  pile_driver: { back: 0.13, pitch: 0.18, decay: 12 },
  ratchet: { back: 0.04, pitch: 0.04, decay: 48 },
  revolver: { back: 0.064, pitch: 0.21, decay: 18 },
  slag_three: { back: 0.099, pitch: 0.32, decay: 14 },
};

export class ViewmodelRenderer {
  private scene = new T.Scene();
  readonly camera = new T.PerspectiveCamera(60, 1, 0.012, 6);
  private kits: Record<WeaponId, WeaponAssembly> = {
    rifle: new WeaponAssembly(createRifleFrame()),
    revolver: new WeaponAssembly(createRevolverFrame()),
    spear: new WeaponAssembly(createSpearFrame()),
  };
  private guard = 0;
  private aim = 0;
  private walk = 0;
  private windup = 0;
  private sprint = 0;
  private landing = 0;
  private grounded = true;
  private shots = 0;
  private kickAge = 1;
  private active: WeaponId = 'rifle';
  private eye = new T.Vector3();
  private orientation = new T.Quaternion();
  readonly muzzle = new T.Vector3();

  constructor() {
    const key = new T.DirectionalLight(P.sunKey, 2.68);
    key.position.set(-3, 4, 2);
    const rim = new T.DirectionalLight(0xdde7ff, 1.26);
    rim.position.set(2, 1, -3);
    this.scene.add(key, rim, new T.HemisphereLight(0xfff8ec, 0xa29288, 1.32));
    for (const k of Object.values(this.kits)) this.scene.add(k.frame.root);
  }

  get assembly() { return this.kits[this.active]; }

  setDualWield(enabled: boolean) {
    for (const kit of Object.values(this.kits)) kit.frame.setDualWield(enabled);
  }

  update(s: SimSnapshot, aspect: number, dt: number) {
    const { weapon: w, player: p, reducedShake } = s;
    if (this.active !== w.active) {
      this.kickAge = 1;
      this.aim = this.windup = 0;
      this.active = w.active;
    }
    const kit = this.assembly;
    for (const k of Object.values(this.kits)) k.frame.root.visible = k === kit;
    const preview = w.fit && w.fit.weapon === w.active && w.fit.ticks <= FIELD_SWAP_TICKS / 2 ? w.fit : null;
    kit.fit(preview ? w.plan.partIds.map((id, i) => i + 1 === preview.socket ? preview.partId : id) : w.plan.partIds);
    for (const model of kit.parts.values()) model.hooks?.update?.(w, dt);

    const speed = p.grounded && !reducedShake ? Math.hypot(p.velocity.x, p.velocity.z) : 0;
    this.walk += speed * dt * 2.08;
    this.sprint = reducedShake ? 0 : damp(this.sprint, Number(p.sprinting), 11, dt);
    this.landing = reducedShake ? 0 : !this.grounded && p.grounded ? 0.065 : damp(this.landing, 0, 15, dt);
    this.grounded = p.grounded;
    this.guard = damp(this.guard, Number(w.guarding), 19, dt);
    const aiming = Number(w.ads && !w.drawTicks && !w.fit && !w.reloadTicks);
    this.aim = damp(this.aim, aiming, 21, dt);
    if (Math.abs(this.aim - aiming) < 0.001) this.aim = aiming;

    const draw = w.drawTicks / w.plan.drawTicks;
    const fit = w.fit ? Math.sin(Math.PI * w.fit.ticks / FIELD_SWAP_TICKS) : 0;
    const reload = w.plan.weapon !== 'spear' ? Math.sin(Math.PI * w.reloadTicks / w.plan.reloadTicks) : 0;
    const dip = draw * draw * 0.56 + fit * 0.41 + reload * 0.127 + this.landing + this.sprint * 0.064;
    const root = kit.frame.root;
    const sidearm = w.active === 'revolver';
    const spear = w.active === 'spear';
    const scale = sidearm ? 0.68 : 1;
    root.scale.setScalar(scale);
    const reach = Math.min(aspect / 1.65, 1.07);
    root.position.set(reach * (sidearm ? 0.214 : spear ? 0.338 : 0.323) + Math.sin(this.walk)*speed*0.0036,
      (sidearm ? -0.164 : spear ? -0.226 : -0.354) - dip + Math.cos(2*this.walk)*speed*0.0024,
      sidearm ? -0.92 : spear ? -1.092 : -1.23);
    root.rotation.set(0, sidearm ? 0.15 : spear ? 0.49 : 0.215,
      reload * (sidearm ? 0.96 : 0.67) - draw*0.39 - this.sprint*0.32 + Math.sin(this.walk)*speed*0.004, 'YXZ');
    root.rotation.y += this.sprint*0.24 + reload*0.23;

    if (spear) {
      const charge = Math.min(1, w.chargeTicks / w.plans.spear.chargeTicks);
      const extension = spearExtension(w.thrust?.progress ?? 0);
      this.windup = damp(this.windup, charge, w.thrust ? 32 : 15, dt);
      const brace = this.windup * (1 - extension);
      // Compress world reach into the arm stroke. The Slide Pole's sleeve carries its extra length.
      const armReach = kit.parts.get(1)?.tipCarrier ? w.plans.spear.range : w.effectiveRange;
      root.position.z += brace*0.201 - extension*(0.38 + (armReach - 2.8)*0.2);
      root.position.x += brace*0.07 - this.guard*0.174;
      root.position.y += this.guard*0.159 - brace*0.046;
      root.rotation.x = 0.071 + this.guard*0.29 - brace*0.065;
      root.rotation.y += this.guard*0.67 - extension*0.34;
      root.rotation.z += this.guard*0.19 - brace*0.215;
      // Guide the actual point (or fork midpoint) onto the same axis as the contact sweep.
      if (extension) {
        kit.muzzleTip.getWorldPosition(this.eye);
        root.position.x -= this.eye.x * extension;
        root.position.y -= this.eye.y * extension;
      }
    } else {
      // Solve the eye pose in frame space. The anchor itself stays 15 cm in
      // front of the camera, so it has a finite projection, even at full ADS.
      const anchor = kit.adsEyeAnchor;
      this.eye.copy(anchor.position);
      this.orientation.copy(anchor.quaternion);
      for (let node = anchor.parent; node && node !== root; node = node.parent) {
        node.updateMatrix();
        this.eye.applyMatrix4(node.matrix);
        this.orientation.premultiply(node.quaternion);
      }
      this.orientation.invert();
      this.eye.applyQuaternion(this.orientation).multiplyScalar(-scale);
      this.eye.z -= 0.15;
      root.position.lerp(this.eye, this.aim);
      root.quaternion.slerp(this.orientation, this.aim);

      // An accepted shot may fall between rendered ticks. Count volleys once,
      // then sample a damped spring analytically, independent of frame rate.
      const shot = s.range.totalShots > this.shots && w.cycleTicks > 0 && !w.drawTicks;
      this.kickAge = shot ? 0 : Math.min(1, this.kickAge + dt);
      const id = w.plan.partIds[0];
      const kick = id === 'pile_driver' || id === 'ratchet' || id === 'slag_three'
        ? kicks[id] : sidearm ? kicks.revolver : kicks.bolt;
      const t = this.kickAge * kick.decay;
      const impulse = reducedShake || this.kickAge === 1 ? 0 : Math.exp(-t) * (Math.cos(t*1.12) + Math.sin(t*1.12));
      const rattle = reducedShake || this.kickAge === 1 ? 0 : Math.exp(-t*1.5) * Math.sin(9*t);
      if (kit.frame.hammer) kit.frame.hammer.rotation.x = 0.61 * smoothstep(this.kickAge, 0.03, 0.18);
      root.position.z += impulse * kick.back;
      root.position.x += rattle * 0.014;
      root.rotateX(impulse * kick.pitch);
      root.rotateZ(rattle * 0.041 + (sidearm ? -0.084 * impulse : 0));
    }
    this.shots = s.range.totalShots;
    this.camera.aspect = aspect;
    this.camera.fov = lerp(60, kit.sight?.adsFov ?? 42, this.aim ** 2);
    this.camera.updateProjectionMatrix();
    root.updateMatrixWorld();
    this.muzzle.setFromMatrixPosition(kit.muzzleTip.matrixWorld).project(this.camera);
  }

  draw(renderer: T.WebGLRenderer) {
    renderer.clearDepth();
    renderer.render(this.scene, this.camera);
  }

  dispose() {
    for (const kit of Object.values(this.kits)) kit.dispose();
    this.scene.clear();
  }
}
