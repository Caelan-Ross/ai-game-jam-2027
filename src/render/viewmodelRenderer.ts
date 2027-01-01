import * as T from 'three';
import { FIELD_SWAP_TICKS, type SimSnapshot, type WeaponId } from '../sim';
import { PALETTE as P } from './lowPolyFactory';
import { WeaponAssembly, createRifleFrame, createRevolverFrame, createSpearFrame } from './weapons';

export class ViewmodelRenderer {
  private scene = new T.Scene();
  private camera = new T.PerspectiveCamera(60, 1, 0.018, 6);
  private kits: Record<WeaponId, WeaponAssembly> = {
    rifle: new WeaponAssembly(createRifleFrame()),
    revolver: new WeaponAssembly(createRevolverFrame()),
    spear: new WeaponAssembly(createSpearFrame()),
  };
  private guard = 0;
  private aim = 0;
  private walk = 0;
  private lunge = 0;
  readonly muzzle = new T.Vector3();

  constructor() {
    const key = new T.DirectionalLight(P.sunKey, 2.28);
    key.position.set(-3, 4, 2);
    this.scene.add(key, new T.HemisphereLight(0xfff8ec, 0xa29288, 1.84));
    for (const k of Object.values(this.kits)) this.scene.add(k.frame.root);
  }

  update(s: SimSnapshot, aspect: number, dt: number) {
    const { weapon: w, player: p, reducedShake } = s;
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
    const kit = this.kits[w.active];
    for (const k of Object.values(this.kits)) k.frame.root.visible = k === kit;
    const preview = w.fit && w.fit.weapon === w.active && w.fit.ticks <= FIELD_SWAP_TICKS / 2 ? w.fit : null;
    kit.fit(preview ? w.plan.partIds.map((id, i) => i + 1 === preview.socket ? preview.partId : id) : w.plan.partIds);
    for (const model of kit.parts.values()) model.hooks?.update?.(w, dt);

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
    const root = kit.frame.root;
    const x = Math.min(aspect / 1.65, 1.09) * 0.385 - this.aim * 0.086;
    root.position.set(x + Math.sin(this.walk) * speed * 0.0017,
      -0.376 - dip + Math.cos(2 * this.walk) * speed * 0.0012, -0.93 + kick * 0.07);
    root.rotation.set(kick * 0.046, 0.145, reload * 0.67 - draw * 0.39, 'YXZ');
    if (w.active === 'revolver') {
      root.position.x -= 0.074;
      root.position.y += 0.156;
      root.position.z += 0.098;
    } else if (w.active === 'spear') {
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
