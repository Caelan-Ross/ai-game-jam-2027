import * as T from 'three';
import { FIXED_DT, GRAVITY, direction, launcherFlightTicks, type SimEvent, type Vec3 } from '../sim';
import { forward, launch, mapSocket, ndc, probe, type Launch } from './ballistics';
import { weatheredMaterial } from './lowPolyFactory';
import { Steelwork } from './yard/steelwork';
import type { RangeScene } from './rangeScene';
import type { ViewmodelRenderer } from './viewmodelRenderer';
import type { Zone } from '../sim/enemies/types';

type Alt = Extract<SimEvent, { type: 'altFire' }>;
type Hit = Extract<SimEvent, { type: 'canHit' | 'canKnocked' | 'trayHooked' }>
  | { type: 'enemy'; enemyId: number; point: Vec3; zone?: Zone; flightTicks?: number };
type Dart = Launch & {
  kind: 'impale' | 'pull'; shotId: number; body: T.Object3D; eye?: T.Object3D;
  canId: number | null; trayId: number | null; contact: boolean; end: T.Vector3; velocity: T.Vector3;
  tick: number; age: number; duration: number; phase: 'flight' | 'latched' | 'reeling';
  local: T.Vector3; attitude: T.Quaternion;
  enemyId: number | null; zone: Zone;
};
const axis = new T.Vector3(0,1,0);

// One mesh, three twisted bundles with different specular values. The reel
// pays out from the fairlead to the moving eye, never the point of the hook.
function braid(scene: T.Scene) {
  const wire = new Steelwork();
  for (let strand=0;strand<3;strand++) {
    const path = Array.from({length: 145},(_,i) => {
      const a = Math.PI * (strand * 2/3 + i/4);
      return new T.Vector3(Math.cos(a)*0.009,i/144,Math.sin(a)*0.009);
    });
    wire.add(new T.TubeGeometry(new T.CatmullRomCurve3(path), 144, 0.0095, 5),
      [0xd7b48c,0x3f4448,0xb4c7cf][strand]);
  }
  const mesh = wire.build(scene,false,'tow-cable');
  mesh.visible = false;
  return mesh;
}

export class LauncherFx {
  private darts: Dart[] = [];
  private readonly prototypes = new Map<string,T.Object3D>();
  private readonly cable;
  private readonly guide = new T.Vector3();
  private readonly eye = new T.Vector3();
  private readonly delta = new T.Vector3();
  private readonly pose = new T.Quaternion();

  constructor(private world: RangeScene, private weapon: ViewmodelRenderer, private camera: T.Camera) {
    this.cable = braid(world.scene);
  }

  get active() { return this.darts.some(d => d.phase !== 'latched' || d.kind === 'pull'); }

  private model(source: T.Object3D, kind: Dart['kind']) {
    // The player can replace a fitting in flight. Own one independent copy
    // of its baked buffers per projectile type and share it across launches.
    let template = this.prototypes.get(kind);
    if (!template) {
      template = source.clone();
      const paint = weatheredMaterial();
      // Preserve the glint on the ground edges after leaving the rig lights.
      paint.color.setScalar(1.56);
      paint.emissive.setRGB(0.025,0.016,0.007);
      template.traverse(node => {
        if (!(node instanceof T.Mesh)) return;
        node.geometry = node.geometry.clone();
        node.material = paint;
        node.castShadow = false;
      });
      template.visible = true;
      template.name = kind;
      this.prototypes.set(kind,template);
      // Keep even an unused prototype in the scene's disposal traversal.
      const storage = new T.Group();
      storage.visible = false;
      storage.add(template);
      this.world.scene.add(storage);
    }
    return template.clone();
  }

  fire(e: Alt, origin: Vec3, hit?: Hit) {
    if (e.action !== 'pull' && e.action !== 'impale') return;
    const tool = this.weapon.assembly.parts.get(7)?.root;
    const loaded = tool?.getObjectByName('loaded-projectile');
    const tip = tool?.getObjectByName('launch-tip');
    if (!loaded || !tip) return;
    const eye = new T.Vector3().copy(origin);
    const dir = new T.Vector3().copy(direction(e.yaw,e.pitch));
    const wall = !hit && this.world.launcherContact(eye,dir,e.range);
    const end = hit ? new T.Vector3().copy(hit.point) : wall || eye.clone().addScaledVector(dir,e.range);
    const distance = eye.distanceTo(end);
    const o = launch(tip,this.weapon.camera,this.camera, distance*0.82);
    const body = this.model(loaded,e.action);
    const d: Dart = {
      ...o, body, kind: e.action, shotId: e.shotId, tick: e.tick, eye: body.getObjectByName('tow-eye'),
      end, velocity: new T.Vector3(), canId: hit && 'canId' in hit ? hit.canId : null,
      trayId: hit?.type === 'trayHooked' ? hit.trayId : null, contact: !!(wall || hit),
      enemyId: hit?.type === 'enemy' ? hit.enemyId : null,
      zone: hit?.type === 'enemy' && hit.zone || 'body',
      age: 0, duration: (hit?.type === 'enemy' && hit.flightTicks || launcherFlightTicks(e.action,distance)) * FIXED_DT, phase: 'flight',
      local: new T.Vector3(), attitude: new T.Quaternion(),
    };
    if (d.enemyId !== null) this.world.enemyAnchor(d.enemyId,d.zone)?.worldToLocal(d.local.copy(end));
    // Keep a bounded quiver of embedded shafts. A reset clears every tether.
    if (this.darts.length >= 12) this.darts.shift()!.body.removeFromParent();
    this.darts.push(d);
    this.world.scene.add(body);
  }

  private fly(d: Dart) {
    const t = Math.min(1,d.age / d.duration);
    const { body, duration, velocity } = d;
    body.position.lerpVectors(d.start,d.end,t);
    body.position.y += GRAVITY*duration*duration*t*(1-t)*0.5;
    velocity.subVectors(d.end,d.start).divideScalar(duration);
    velocity.y += GRAVITY*duration*(0.5-t);
    this.pose.setFromUnitVectors(forward,this.delta.copy(velocity).normalize());
    const release = T.MathUtils.smoothstep(t,0,0.32);
    body.quaternion.slerpQuaternions(d.rotation,this.pose,release);
    const lens = this.camera.projectionMatrix.elements[5] / this.weapon.camera.projectionMatrix.elements[5];
    body.scale.z = T.MathUtils.lerp(lens,1,release);
  }

  private latch(d: Dart) {
    const { body, canId } = d;
    d.phase = 'latched';
    if (canId !== null) {
      const can = this.world.canAnchors[canId];
      // The simulation cylinder has a little aim forgiveness. Sink the
      // actual point inside the enamel before fixing it in the can's frame.
      body.position.lerp(can.position, d.kind === 'pull' ? 0.45 : 0.88);
      d.local.copy(body.position).sub(can.position).applyQuaternion(this.pose.copy(can.quaternion).invert());
      d.attitude.multiplyQuaternions(this.pose,body.quaternion);
    } else if (d.enemyId !== null) {
      const target = this.world.enemyAnchor(d.enemyId,d.zone);
      if (target) {
        const depth = d.zone === 'guard' ? 0.018 : d.kind === 'pull' ? 0.109 : 0.166;
        body.position.addScaledVector(this.delta.copy(d.velocity).normalize(),depth);
        target.worldToLocal(d.local.copy(body.position));
        d.attitude.multiplyQuaternions(target.getWorldQuaternion(this.pose).invert(),body.quaternion);
      }
    } else if (d.trayId !== null) {
      const tray = this.world.trayAnchors[d.trayId];
      body.position.lerp(tray,0.52);
      d.local.subVectors(body.position,tray);
    } else if (d.contact) {
      body.position.addScaledVector(this.delta.copy(d.velocity).normalize(), d.kind === 'pull' ? 0.025 : 0.076);
    }
    d.velocity.setScalar(0);
  }

  private connect(eye: T.Object3D) {
    const guide = this.weapon.assembly.parts.get(7)?.root.getObjectByName('cable-guide');
    if (!guide) return false;
    mapSocket(guide,this.weapon.camera,this.camera,this.guide);
    eye.getWorldPosition(this.eye);
    const line = this.delta.subVectors(this.eye,this.guide);
    this.cable.visible = line.lengthSq() > 0.0002;
    this.cable.position.copy(this.guide);
    this.cable.scale.y = line.length();
    this.cable.quaternion.setFromUnitVectors(axis,line.normalize());
    return true;
  }

  private reel(d: Dart, dt: number) {
    const tool = this.weapon.assembly.parts.get(7)?.root;
    const tip = tool?.getObjectByName('launch-tip');
    if (!tip || !tool) return false;
    const { body } = d;
    // Pick up the hook at the winch in the live pose, including look,
    // strafe, recoil and lens changes during the return stroke.
    mapSocket(tip,this.weapon.camera,this.camera,this.delta);
    this.delta.sub(body.position);
    const distance = this.delta.length();
    const t = Math.min(1, dt*25/Math.max(0.001,distance));
    d.velocity.copy(this.delta).multiplyScalar(t/Math.max(dt,0.001));
    body.position.addScaledVector(this.delta,t);
    const pose = tip.getWorldQuaternion(this.pose).premultiply(this.camera.quaternion);
    body.quaternion.slerp(pose,t);
    const lens = this.camera.projectionMatrix.elements[5] / this.weapon.camera.projectionMatrix.elements[5];
    body.scale.z = T.MathUtils.lerp(body.scale.z,lens,t);
    return distance > 0.012 && !tool.getObjectByName('loaded-projectile')?.visible;
  }

  update(tick: number, dt: number, impact: (d: Dart) => void) {
    this.cable.visible = false;
    for (let i=this.darts.length-1;i>=0;i--) {
      const d = this.darts[i];
      d.age = (tick-d.tick)*FIXED_DT;
      const { body, canId } = d;
      let keep = true;
      const anchor = d.enemyId === null ? undefined : this.world.enemyAnchor(d.enemyId,d.zone);
      if (d.enemyId !== null && !anchor) keep = false;
      if (d.phase === 'flight') {
        if (anchor) anchor.localToWorld(d.end.copy(d.local));
        this.fly(d);
        if (d.age >= d.duration) {
          if (d.contact) impact(d);
          this.latch(d);
          if ((!d.contact || d.zone === 'guard') && d.kind === 'impale') keep = false;
        }
      }
      if (d.phase === 'latched') {
        if (canId !== null) {
          const can = this.world.canAnchors[canId];
          const p = this.delta.copy(d.local).applyQuaternion(can.quaternion).add(can.position);
          d.velocity.subVectors(p,body.position).divideScalar(Math.max(0.001,dt));
          body.position.copy(p);
          body.quaternion.multiplyQuaternions(can.quaternion,d.attitude);
        } else if (anchor) {
          const p = anchor.localToWorld(this.delta.copy(d.local));
          d.velocity.subVectors(p,body.position).divideScalar(Math.max(0.001,dt));
          body.position.copy(p);
          body.quaternion.multiplyQuaternions(anchor.getWorldQuaternion(this.pose),d.attitude);
        } else if (d.trayId !== null) {
          const p = this.delta.copy(this.world.trayAnchors[d.trayId]).add(d.local);
          d.velocity.subVectors(p,body.position).divideScalar(Math.max(0.001,dt));
          body.position.copy(p);
        }
        const hold = canId !== null || d.trayId !== null || anchor && d.zone !== 'guard' ? 0.49 : d.contact ? 0.21 : 0;
        if (d.kind === 'pull' && d.age >= d.duration + hold) d.phase = 'reeling';
      }
      if (d.phase === 'reeling') keep = this.reel(d,dt);
      // Holstering hides the line. Finish the throw and its contact
      // even if the player already put the winch away.
      if (keep && d.eye && !this.connect(d.eye)) keep = d.phase === 'flight';
      if (!keep) {
        body.removeFromParent();
        this.darts.splice(i,1);
      }
    }
  }

  reset() {
    for (const d of this.darts) d.body.removeFromParent();
    this.darts.length = 0;
    this.cable.visible = false;
  }

  snapshot() {
    return {
      tools: this.darts.map(d => ({
        ...probe(d,d.body.position,d.velocity,this.camera), kind: d.kind, shotId: d.shotId, age: d.age,
        end: d.end.toArray(), duration: d.duration, phase: d.phase, latched: d.phase === 'latched', canId: d.canId,
        trayId: d.trayId, enemyId: d.enemyId, rotation: d.body.quaternion.toArray(),
      })),
      cable: this.cable.visible ? { start: this.guide.toArray(), end: this.eye.toArray(), length: this.cable.scale.y,
        guideNdc: ndc(this.guide, this.camera), eyeNdc: ndc(this.eye, this.camera) } : null,
    };
  }
}
