import * as T from 'three';
import { CAN_RADIUS, FIXED_DT, GRAVITY, direction, launcherFlightTicks, type SimEvent, type Vec3 } from '../sim';
import { forward, launch, mapSocket, ndc, probe, type Launch } from './ballistics';
import { weatheredMaterial } from './lowPolyFactory';
import { TowChain } from './towChain';
import { TowWinch, winch } from './weapons/parts/launchers';
import type { RangeScene } from './rangeScene';
import type { ViewmodelRenderer } from './viewmodelRenderer';
import type { Zone } from '../sim/enemies/types';

type Alt = Extract<SimEvent, { type: 'altFire' }>;
type Hit = Extract<SimEvent, { type: 'canHit' | 'canKnocked' | 'trayHooked' }>
  | { type: 'enemy'; enemyId: number; point: Vec3; zone?: Zone; flightTicks?: number };
export type HookCue = 'hookTug' | 'hookRip';
type Dart = Launch & {
  kind: 'impale' | 'pull'; shotId: number; body: T.Object3D; eye?: T.Object3D;
  canId: number | null; trayId: number | null; contact: boolean; end: T.Vector3; velocity: T.Vector3;
  tick: number; age: number; duration: number; phase: 'flight' | 'latched' | 'tug' | 'reeling';
  local: T.Vector3; attitude: T.Quaternion;
  enemyId: number | null; zone: Zone;
};
const { smoothstep, lerp } = T.MathUtils;

export class LauncherFx {
  private darts: Dart[] = [];
  private readonly prototypes = new Map<string,T.Object3D>();
  private readonly chain;
  private readonly lens = new T.Matrix4();
  private readonly guide = new T.Vector3();
  private readonly eye = new T.Vector3();
  private readonly delta = new T.Vector3();
  private readonly pose = new T.Quaternion();

  constructor(private world: RangeScene, private weapon: ViewmodelRenderer, private camera: T.Camera) {
    this.chain = new TowChain(world.scene);
  }

  get active() { return !!this.chain.rust || this.darts.some(d => d.phase !== 'latched' || d.kind === 'pull'); }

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
    // A buffered trigger can send the same hook out on the docking tick.
    if (e.action === 'pull') {
      const prior = this.darts.findIndex(d => d.kind === 'pull');
      if (prior >= 0) this.darts.splice(prior,1)[0].body.removeFromParent();
    }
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
      // A slow frame can present a can several ticks into the haul. The
      // old impact point may already be well outside the moving cylinder.
      if (d.kind === 'pull') d.local.clampLength(0,CAN_RADIUS*0.64);
      else d.attitude.multiplyQuaternions(this.pose,body.quaternion);
    } else if (d.enemyId !== null) {
      const target = this.world.enemyAnchor(d.enemyId,d.zone);
      if (target) {
        const depth = d.zone === 'guard' ? 0.018 : d.kind === 'pull' ? 0.109 : 0.166;
        body.position.addScaledVector(this.delta.copy(d.velocity).normalize(),depth);
        target.worldToLocal(d.local.copy(body.position));
        if (d.kind === 'impale') d.attitude.multiplyQuaternions(target.getWorldQuaternion(this.pose).invert(),body.quaternion);
      }
    } else if (d.trayId !== null) {
      const tray = this.world.trayAnchors[d.trayId];
      body.position.lerp(tray,0.52);
      d.local.subVectors(body.position,tray);
    } else if (d.contact) {
      body.position.addScaledVector(this.delta.copy(d.velocity).normalize(), d.kind === 'pull' ? 0.025 : 0.076);
    }
    if (d.kind === 'pull') {
      d.attitude.copy(body.quaternion);
      if (canId === null && d.trayId === null && d.enemyId === null) d.local.copy(body.position);
    }
    d.velocity.setScalar(0);
  }

  private reel(d: Dart, ticks: number, guide: T.Object3D, dt: number, reduced: boolean) {
    const { body, velocity } = d;
    const start = d.contact ? winch.rip : Math.round(d.duration/FIXED_DT);
    const t = (ticks-start)/(winch.dock-start);
    // A short breakaway impulse hands off to a smooth, braking drum.
    const jerk = d.contact ? 0.12*(1-(1-Math.min(1,(ticks-start+1)/6))**3) : 0;
    // Ease the last links fully into the socket before handing the
    // projectile to the gun lens. Even the final frame must not pop.
    const progress = 1-(1-jerk)*(1-t)*(1-0.54*t)*(1-smoothstep(t,0.76,1));
    this.eye.lerpVectors(d.local,this.guide,progress);
    const pose = guide.getWorldQuaternion(this.pose).premultiply(this.camera.quaternion);
    const align = smoothstep(progress,0,0.94);
    body.quaternion.slerpQuaternions(d.attitude,pose,align);
    if (d.contact && !reduced) body.rotateZ(Math.sin(t*12)*Math.exp(-t*6)*0.72*(1-t));

    // Solve from the returning eye, including the two cameras' different
    // axial scales. The entire projected hook coincides with its mounted
    // copy at the hand-off, even when the rifle rolls or goes into ADS.
    const lens = this.camera.projectionMatrix.elements[5] / this.weapon.camera.projectionMatrix.elements[5];
    this.lens.makeScale(1,1,lerp(1,lens,align));
    body.matrixAutoUpdate = false;
    body.matrix.makeRotationFromQuaternion(body.quaternion).premultiply(this.camera.matrixWorldInverse)
      .premultiply(this.lens).premultiply(this.camera.matrixWorld).setPosition(0,0,0);
    const offset = this.delta.copy(d.eye!.position).applyMatrix4(body.matrix);
    velocity.copy(body.position);
    body.position.subVectors(this.eye,offset);
    body.matrix.setPosition(body.position);
    body.matrixWorldNeedsUpdate = true;
    velocity.subVectors(body.position,velocity).divideScalar(Math.max(dt,0.001));
  }

  private tow(d: Dart, tick: number, dt: number, reduced: boolean, cue: (id: HookCue, dart: Dart) => void) {
    const part = this.weapon.assembly.parts.get(7);
    const guide = part?.root.getObjectByName('cable-guide');
    const drive = part?.hooks;
    const ticks = tick-d.tick;
    // Still deliver a hit if the player holsters the tool in flight.
    if (!guide || !(drive instanceof TowWinch)) return d.phase === 'flight';
    if (ticks >= winch.dock) return false;
    const { body, eye } = d;
    const since = ticks-winch.rip;
    const tug = d.contact ? smoothstep(ticks,winch.tug-1,winch.rip-3) : 0;
    const shake = reduced || since >= 0 ? 0 : Math.sqrt(tug);
    const strain = Math.sin(ticks*1.71)*shake;
    const snap = !reduced && d.contact && since >= 0 ? Math.cos(since*0.56)*Math.exp(-since*0.18) : 0;
    drive.kick(strain,snap);
    mapSocket(guide,this.weapon.camera,this.camera,this.guide);
    if (d.phase === 'latched' || d.phase === 'tug') {
      if (d.contact && d.phase === 'latched' && ticks >= winch.tug) {
        d.phase = 'tug';
        cue('hookTug',d);
      }
      // The buried point turns with its target, but the chain exerts a
      // restoring torque on the shank. Rock the flukes about that point.
      if (d.canId === null && d.trayId === null && d.enemyId === null) body.position.copy(d.local);
      if (d.canId !== null) {
        const can = this.world.canAnchors[d.canId];
        const lift = smoothstep(d.age-d.duration,0.22,0.44);
        this.delta.subVectors(this.guide,can.position).setLength(CAN_RADIUS*0.64).add(can.position);
        body.position.lerp(this.delta,lift);
      }
      const along = this.delta.subVectors(body.position,this.guide).normalize();
      this.pose.setFromUnitVectors(this.eye.copy(eye!.position).normalize().negate(),along);
      body.quaternion.slerpQuaternions(d.attitude,this.pose,smoothstep(d.age-d.duration,0,0.22));
      body.rotateZ(0.36*strain).rotateY(0.14*strain);
      body.position.addScaledVector(along,-0.013*Math.abs(strain));
      if (since >= 0 || !d.contact) {
        if (d.contact) {
          cue('hookRip',d);
          this.chain.rip(d.tick+winch.rip,body.position,this.guide);
        }
        d.phase = 'reeling';
        eye!.getWorldPosition(d.local);
        d.attitude.copy(body.quaternion);
      }
    }
    if (d.phase === 'reeling') this.reel(d,ticks,guide,dt,reduced);
    eye!.getWorldPosition(this.eye);
    drive.wind(this.chain.connect(this.eye,this.guide,shake,tick));
    return true;
  }

  update(tick: number, dt: number, reduced: boolean, impact: (d: Dart) => void, cue: (id: HookCue, d: Dart) => void) {
    this.chain.clear();
    for (let i=this.darts.length-1;i>=0;i--) {
      const d = this.darts[i];
      d.age = (tick-d.tick)*FIXED_DT;
      const { body, canId } = d;
      let keep = true;
      const anchor = d.enemyId === null ? undefined : this.world.enemyAnchor(d.enemyId,d.zone);
      if (d.enemyId !== null && !anchor && d.phase !== 'reeling') {
        // A defeated rig can despawn before breakaway. Leave its harpoon
        // behind, but finish the winch cycle from the last world contact.
        if (d.kind === 'impale') keep = false;
        else {
          d.enemyId = null;
          if (d.phase !== 'flight') d.local.copy(body.position);
        }
      }
      if (d.phase === 'flight') {
        if (anchor) anchor.localToWorld(d.end.copy(d.local));
        this.fly(d);
        if (d.age >= d.duration) {
          if (d.contact) impact(d);
          this.latch(d);
          if ((!d.contact || d.zone === 'guard') && d.kind === 'impale') keep = false;
        }
      }
      if (d.phase === 'latched' || d.phase === 'tug') {
        if (canId !== null) {
          const can = this.world.canAnchors[canId];
          const p = this.delta.copy(d.local).applyQuaternion(can.quaternion).add(can.position);
          d.velocity.subVectors(p,body.position).divideScalar(Math.max(0.001,dt));
          body.position.copy(p);
          if (d.kind === 'impale') body.quaternion.multiplyQuaternions(can.quaternion,d.attitude);
        } else if (anchor) {
          const p = anchor.localToWorld(this.delta.copy(d.local));
          d.velocity.subVectors(p,body.position).divideScalar(Math.max(0.001,dt));
          body.position.copy(p);
          if (d.kind === 'impale') body.quaternion.multiplyQuaternions(anchor.getWorldQuaternion(this.pose),d.attitude);
        } else if (d.trayId !== null) {
          const p = this.delta.copy(this.world.trayAnchors[d.trayId]).add(d.local);
          d.velocity.subVectors(p,body.position).divideScalar(Math.max(0.001,dt));
          body.position.copy(p);
        }
      }
      if (d.eye) keep = this.tow(d,tick,dt,reduced,cue);
      if (!keep) {
        body.removeFromParent();
        this.darts.splice(i,1);
      }
    }
    this.chain.scatter(tick,reduced);
  }

  reset() {
    for (const d of this.darts) d.body.removeFromParent();
    this.darts.length = 0;
    this.chain.reset();
    const drive = this.weapon.assembly.parts.get(7)?.hooks;
    if (drive instanceof TowWinch) {
      drive.kick(0,0);
      drive.wind(0);
    }
  }

  snapshot() {
    return {
      tools: this.darts.map(d => ({
        ...probe(d,d.body.position,d.velocity,this.camera), kind: d.kind, shotId: d.shotId, age: d.age,
        end: d.end.toArray(), duration: d.duration, phase: d.phase, latched: d.phase === 'latched' || d.phase === 'tug', canId: d.canId,
        trayId: d.trayId, enemyId: d.enemyId, rotation: d.body.quaternion.toArray(),
      })),
      rustFlakes: this.chain.rust,
      cable: this.chain.count ? { start: this.guide.toArray(), end: this.eye.toArray(), length: this.guide.distanceTo(this.eye),
        links: this.chain.count,
        guideNdc: ndc(this.guide, this.camera), eyeNdc: ndc(this.eye, this.camera) } : null,
    };
  }
}
