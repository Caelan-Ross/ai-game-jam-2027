import * as T from 'three';
import { FIELD_SWAP_TICKS, type SimSnapshot, type WeaponId } from '../sim';
import { PALETTE as P } from './lowPolyFactory';
import { SKY_ROTATION, SUN } from './post/environment';
import { WeaponReload } from './weapons/reload';
import { WeaponIdle } from './weapons/idle';
import { SightBlend, WeaponStride } from './weapons/stride';
import { jamShock } from './weapons/recoil';
import { BarrierClamp } from './weapons/parts/barrierClamp';
import { driveSpear, guardSpear, poseSpearArms } from './weapons/spearArms';
import { spearExtension } from './weapons/parts/spearParts';
import { WeaponAssembly, createRifleFrame, createRevolverFrame, createSpearFrame, type DetailTier } from './weapons';

const { damp, lerp, smoothstep } = T.MathUtils;
const kicks = {
  bolt: { back: 0.077, pitch: 0.096, decay: 16 },
  pile_driver: { back: 0.13, pitch: 0.18, decay: 12 },
  ratchet: { back: 0.04, pitch: 0.04, decay: 48 },
  revolver: { back: 0.064, pitch: 0.21, decay: 18 },
  slag_three: { back: 0.123, pitch: 0.47, decay: 9.2 },
};

function makeKits(tier: DetailTier) {
  return {
    rifle: new WeaponAssembly(createRifleFrame(tier)),
    revolver: new WeaponAssembly(createRevolverFrame(tier)),
    spear: new WeaponAssembly(createSpearFrame(tier)),
  };
}

export class ViewmodelRenderer {
  readonly scene = new T.Scene();
  readonly camera = new T.PerspectiveCamera(60, 1, 0.012, 6);
  private readonly key = new T.DirectionalLight(P.sunKey, 3.18);
  private worldCamera?: T.Camera;
  private readonly inverseLook = new T.Quaternion();
  private kits: Record<WeaponId, WeaponAssembly>;
  private dual = false;
  private readonly idle = new WeaponIdle();
  private readonly reload = new WeaponReload();
  onHarpoonSeat?: () => void;
  onBrassClink?: (count: number) => void;
  getReloadSnapshot() { return this.reload.snapshot(); }
  inspect = 0;
  private readonly inspectionRotation = new T.Euler(0, 0, 0, 'YXZ');
  private readonly guard = new SightBlend();
  private readonly sight = new SightBlend();
  private readonly stride = new WeaponStride();
  private windup = 0;
  private landing = 0;
  private grounded = true;
  private shots = 0;
  private kickAge = 1;
  private active: WeaponId = 'rifle';
  private eye = new T.Vector3();
  private orientation = new T.Quaternion();
  readonly muzzle = new T.Vector3();
  private readonly thrustTarget = new T.Vector3();

  constructor(tier: DetailTier = '1x') {
    const { key } = this;
    key.target.position.set(0, -0.14, -1.15);
    key.position.copy(SUN).multiplyScalar(4).add(key.target.position);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    Object.assign(key.shadow.camera, { near: 0.4, far: 7, left: -1.55, right: 1.55, bottom: -1.55, top: 1.55 });
    key.shadow.camera.updateProjectionMatrix();
    key.shadow.bias = -0.00018;
    key.shadow.normalBias = 0.002;
    key.shadow.radius = 1.1;
    const rim = new T.DirectionalLight(0xffe4c1, 1.7);
    rim.position.set(-2, 2.1, -3);
    this.scene.environmentIntensity = 0.84;
    this.scene.add(key, key.target, rim, new T.HemisphereLight(0xe5edff, 0xb88455, 0.24));
    this.kits = makeKits(tier);
    for (const k of Object.values(this.kits)) this.scene.add(k.frame.root);
  }

  get assembly() { return this.kits[this.active]; }
  get adsBlend() { return this.sight.value; }
  getPose() {
    const { rotation, position } = this.assembly.frame.root;
    return { ...this.stride.snapshot(), x: position.x, y: position.y, z: position.z,
      pitch: rotation.x, yaw: rotation.y, roll: rotation.z,
      sleeveTravel: -(this.assembly.parts.get(1)?.tipCarrier?.position.z ?? 0),
      tipNdc: [this.muzzle.x,this.muzzle.y], contactNdc: [this.thrustTarget.x,this.thrustTarget.y] };
  }

  setDetailTier(tier: DetailTier) {
    const next = makeKits(tier);
    this.reload.dispose();
    for (const k of Object.values(this.kits)) k.dispose();
    this.kits = next;
    for (const k of Object.values(next)) {
      k.frame.setDualWield(this.dual);
      this.scene.add(k.frame.root);
    }
  }

  // The camera is stationary in weapon space. Move the sun and reflections
  // into that same basis as the player looks around the range.
  lightFrom(camera: T.Camera) {
    this.worldCamera = camera;
    this.inverseLook.copy(camera.quaternion).invert();
    this.key.position.copy(SUN).applyQuaternion(this.inverseLook).multiplyScalar(4).add(this.key.target.position);
    this.scene.environmentRotation.setFromQuaternion(this.inverseLook.multiply(SKY_ROTATION));
  }

  setDualWield(enabled: boolean) {
    this.dual = enabled;
    for (const kit of Object.values(this.kits)) kit.frame.setDualWield(enabled);
  }

  triggerIdleFlourish(): void { this.idle.trigger(); }
  getIdleSnapshot() { return this.idle.snapshot(); }

  update(s: SimSnapshot, aspect: number, dt: number, interruptIdle = false, stowTool = false) {
    const { weapon: w, player: p, reducedShake } = s;
    if (this.active !== w.active) {
      this.kickAge = 1;
      this.sight.reset();
      this.guard.reset();
      this.windup = 0;
      this.active = w.active;
    }
    const kit = this.assembly;
    for (const k of Object.values(this.kits)) k.frame.root.visible = k === kit;
    const preview = w.fit && w.fit.weapon === w.active && w.fit.ticks <= FIELD_SWAP_TICKS / 2 ? w.fit : null;
    kit.fit(preview ? w.plan.partIds.map((id, i) => i + 1 === preview.socket ? preview.partId : id) : w.plan.partIds);
    const clamp = kit.parts.get(7)?.hooks;
    if (clamp instanceof BarrierClamp) clamp.engagement = p.brace;
    for (const model of kit.parts.values()) model.hooks?.update?.(w, dt, reducedShake);

    this.idle.update(s, dt, w.clamped || interruptIdle || !!this.inspect || s.range.totalShots > this.shots);
    this.landing = reducedShake ? 0 : !this.grounded && p.grounded ? 0.065 : damp(this.landing, 0, 15, dt);
    this.grounded = p.grounded;
    const aim = this.sight.update(w.ads && !w.drawTicks && !w.fit && !w.reloadTicks, dt);
    const mirror = kit.sight?.rearMirror;
    if (mirror) {
      const tip = s.range.mirror === 'left' ? -1 : s.range.mirror === 'right' ? 1 : 0;
      mirror.hinge.rotation.set(lerp(-0.151,0.032,aim),0.052 + tip*0.052,-tip*0.078,'YXZ');
    }

    const draw = w.drawTicks / w.plan.drawTicks;
    const fit = w.fit ? Math.sin(Math.PI * w.fit.ticks / FIELD_SWAP_TICKS) : 0;
    const reload = kit.frame.tier !== '10x' && w.plan.weapon !== 'spear' ? Math.sin(Math.PI * w.reloadTicks / w.plan.reloadTicks) : 0;
    const dip = draw * draw * 0.56 + fit * 0.41 + reload * 0.127 + this.landing;
    const root = kit.frame.root;
    root.traverseVisible(node => {
      if (node instanceof T.Mesh) node.castShadow = node.receiveShadow = true;
    });
    const sidearm = w.active === 'revolver';
    const spear = w.active === 'spear';
    const articulated = spear && kit.frame.tier === '10x';
    const scale = sidearm ? 0.68 : 1;
    root.scale.setScalar(scale);
    const reach = Math.min(aspect / 1.65, 1.07);
    // The articulated spear solves its carry from the fitted point below.
    // Accumulate draw, footfall and idle offsets relative to that pose.
    if (articulated) {
      root.position.set(0,-dip,0);
      root.rotation.set(0,0,-draw*0.39,'YXZ');
    } else {
      const carryX = spear ? Math.min(1,reach) * (this.dual ? 0.255 : 0.2) : reach * (sidearm ? 0.21 : 0.318);
      root.position.set(carryX,
        (sidearm ? -0.181 : spear ? (this.dual ? -0.266 : -0.275) : -0.36) - dip,
        sidearm ? -0.92 : spear ? (this.dual ? -1.15 : -1.1) : -1.23);
      root.rotation.set(0, (sidearm ? 0.08 : spear ? 0.49 : 0.103) + reload*0.23,
        reload * (sidearm ? 0.96 : 0.67) - draw*0.39, 'YXZ');
    }
    this.stride.apply(root, s, dt);
    // Let the stock follow the outside of the ribs when checking footing.
    // The subsequent sight solve still brings the bore onto the eye axis.
    if (!spear && !w.clamped) {
      const down = smoothstep(-p.pitch,1,1.48);
      root.position.x += down * (sidearm ? 0.112 : 0.207) * reach;
      root.rotation.z += down * 0.095;
    }

    let carryOffset = 0, guard = 0;
    if (spear) {
      const charge = Math.min(1, w.chargeTicks / w.plans.spear.chargeTicks);
      const extension = spearExtension(w.thrust?.progress ?? 0);
      // Reversible 150 ms lift. A jab out of guard owns the contact pose
      // even when a fast handle lands before the hands finish lowering.
      guard = this.guard.update(w.guarding,dt)*(1-extension);
      // Hold the cocked pose as the start of the stroke. Releasing the
      // button must not snap the hands back to carry before the drive.
      if (!articulated || !w.thrust || s.tick >= w.thrust.contact) {
        this.windup = damp(this.windup, charge, w.thrust ? 32 : 15, dt);
      }
      this.thrustTarget.set(0,0,0);
      if (articulated) {
        if (extension && s.range.thrustPoint && this.worldCamera) {
          this.worldCamera.updateMatrixWorld();
          this.thrustTarget.copy(s.range.thrustPoint).project(this.worldCamera);
          // A turn after contact must not drag the arm behind the player.
          if (this.thrustTarget.z > 1) this.thrustTarget.set(0,0,0);
          this.thrustTarget.x = T.MathUtils.clamp(this.thrustTarget.x,-0.52,0.52);
          this.thrustTarget.y = T.MathUtils.clamp(this.thrustTarget.y,-0.66,0.66);
        }
        // The spear already points downrange. Only a small part of the
        // running swing is needed to bring it level with the stride.
        root.rotation.y *= 0.4;
        this.idle.apply(kit);
        driveSpear(kit,this.windup,extension,this.thrustTarget,aspect);
        // Frame the carried head below the target row. Ease along the
        // projected shaft to the centered weapon lens on the contact beat.
        const clearance = kit.parts.get(2)?.id === 'rusted_spike' ? 0.029 : 0.077;
        carryOffset = clearance*(1-extension)*(1-guard)*(1-this.inspect);
      } else {
        const brace = this.windup*(1-extension);
        const carry = (1-extension) * (1-brace);
        const fork = kit.parts.get(2)?.id === 'stove_fork';
        const pitch = fork ? (this.dual ? -0.025 : 0) : (this.dual ? 0.081 : 0.06);
        root.rotation.x = lerp(0.071,pitch,carry);
        root.rotation.y += (this.dual ? 0.04 : 0.22)*carry;
        const armReach = kit.parts.get(1)?.tipCarrier ? w.plans.spear.range : w.effectiveRange;
        root.position.x += brace*0.07;
        root.position.y -= brace*0.046;
        root.position.z += brace*0.201 - extension*(0.38 + (armReach - 2.8)*0.2);
        root.rotation.x -= brace*0.065;
        root.rotation.y -= extension*0.34;
        root.rotation.z -= brace*0.215;
        this.idle.apply(kit);
        if (extension) {
          kit.muzzleTip.getWorldPosition(this.eye);
          root.position.x -= this.eye.x * extension;
          root.position.y -= this.eye.y * extension;
        }
      }
      guardSpear(kit.frame,guard);
    } else {
      this.idle.apply(kit);
      if (clamp instanceof BarrierClamp) clamp.brace(root,s);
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
      root.position.lerp(this.eye, aim);
      root.quaternion.slerp(this.orientation, aim);

      // An accepted shot may fall between rendered ticks. Count volleys once,
      // then sample a damped spring analytically, independent of frame rate.
      const shot = s.range.totalShots > this.shots && w.cycleTicks > 0 && !w.drawTicks;
      this.kickAge = shot ? 0 : Math.min(1, this.kickAge + dt);
      const id = w.plan.partIds[0];
      const kick = id === 'pile_driver' || id === 'ratchet' || id === 'slag_three'
        ? kicks[id] : sidearm ? kicks.revolver : kicks.bolt;
      const t = this.kickAge * kick.decay;
      const recoilScale = w.clamped && w.plans.rifle.alt.action === 'barrierClamp' ? w.plans.rifle.alt.recoilScale : 1;
      const impulse = reducedShake || this.kickAge === 1 ? 0 : recoilScale * Math.exp(-t) * (Math.cos(t*1.12) + Math.sin(t*1.12));
      const rattle = reducedShake || this.kickAge === 1 ? 0 : recoilScale * Math.exp(-t*1.5) * Math.sin(9*t);
      if (kit.frame.hammer) kit.frame.hammer.rotation.x = 0.61 * smoothstep(this.kickAge, 0.03, 0.18);
      root.position.z += impulse * kick.back;
      root.position.x += rattle * 0.014;
      root.rotateX(impulse * kick.pitch);
      root.rotateZ(rattle * 0.041 + (sidearm ? -0.084 * impulse : 0));
      if (!reducedShake && id !== 'pile_driver') {
        // The simulated bore still climbs through a rapid volley. The eye
        // doesn't follow the breech, so the player can read that motion.
        root.rotateY(w.recoil.yaw);
        root.rotateX(w.recoil.pitch);
        const slam = jamShock(w);
        root.position.x -= slam * 0.034;
        root.position.z += slam * 0.072;
        root.rotateZ(-slam * 0.132);
        root.rotateX(slam * 0.067);
      }
    }
    this.reload.update(kit,this.kits.rifle,s,reach,{
      clink:this.onBrassClink, latch:this.onHarpoonSeat, hip:1-aim, stowTool,
    });
    this.shots = s.range.totalShots;
    if (this.inspect) {
      if (sidearm) {
        this.eye.set(-0.024, 0.061, -0.677);
        this.inspectionRotation.set(-0.12, 1.124, -0.073);
      } else if (spear) {
        if (articulated) this.eye.set(0.036,-0.078,-1.13);
        else this.eye.set(0.128,-0.055,-1.31);
        this.inspectionRotation.set(-0.114, 1.22, articulated ? -0.63 : -0.08);
      } else {
        this.eye.set(0.12, -0.123, -1.05);
        this.inspectionRotation.set(-0.11, 0.99, -0.12);
      }
      root.position.lerp(this.eye, this.inspect);
      root.quaternion.slerp(this.orientation.setFromEuler(this.inspectionRotation), this.inspect);
    }
    this.camera.aspect = aspect;
    this.camera.fov = lerp(60, kit.sight?.adsFov ?? 42, aim ** 2);
    if (carryOffset) this.camera.setViewOffset(aspect,1,-carryOffset,-carryOffset,aspect,1);
    else if (this.camera.view?.enabled) this.camera.clearViewOffset();
    else this.camera.updateProjectionMatrix();
    if (clamp instanceof BarrierClamp && this.worldCamera) clamp.seat(s,this.worldCamera,this.camera);
    root.updateMatrixWorld();
    if (articulated) poseSpearArms(kit.frame,guard);
    else if (spear) this.idle.settleSleeves(kit, 1 / this.camera.projectionMatrix.elements[5]);
    this.muzzle.setFromMatrixPosition(kit.muzzleTip.matrixWorld).project(this.camera);
  }

  dispose() {
    this.reload.dispose();
    this.key.dispose();
    for (const kit of Object.values(this.kits)) kit.dispose();
    this.scene.clear();
  }
}
