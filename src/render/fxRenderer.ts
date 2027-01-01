import * as T from 'three';
import { COLOR_ONLY } from './post/rangeComposer';
import { DEG, direction, solidDistance, type SimEvent, type Vec3 } from '../sim';

const up = new T.Vector3(0, 1, 0);

function pool(scene: T.Scene, count: number, geometry: T.BufferGeometry) {
  return Array.from({ length: count }, () => {
    const mesh = new T.Mesh(geometry, new T.MeshBasicMaterial({ transparent: true, depthWrite: false }));
    mesh.visible = false;
    mesh.layers.set(COLOR_ONLY);
    scene.add(mesh);
    return { mesh, velocity: new T.Vector3(), remaining: 0, life: 0 };
  });
}

type Particle = ReturnType<typeof pool>[number];

export class FxRenderer {
  private beams: Particle[];
  private chips: Particle[];
  private flash: Particle[];
  private flame: Particle[];
  private brass: Particle[];
  private puff = 0;
  get flameParticles() { return this.flame.filter(p => p.mesh.visible).length; }
  private beam = 0;
  private chip = 0;
  private origin = new T.Vector3();
  private end = new T.Vector3();
  private delta = new T.Vector3();
  private lastFlash = -Infinity;

  constructor(scene: T.Scene) {
    this.beams = pool(scene, 20, new T.CylinderGeometry(0.004, 0.009, 1, 5));
    this.chips = pool(scene, 90, new T.BoxGeometry(0.015, 0.045, 0.014));
    this.brass = pool(scene, 6, new T.CylinderGeometry(0.017, 0.025, 0.13, 6));
    this.flame = pool(scene, 36, new T.IcosahedronGeometry(1));
    this.flash = pool(scene, 3, new T.OctahedronGeometry(1));
  }

  private light(p: Particle, time: number, color: number) {
    p.life = p.remaining = time;
    p.mesh.visible = true;
    p.mesh.material.opacity = 1;
    p.mesh.material.color.setHex(color);
  }

  private sparks(point: Vec3, count: number) {
    for (let i = 0; i < count; i++) {
      const p = this.chips[this.chip++ % this.chips.length];
      this.light(p, 0.16 + i * 0.019, i % 2 ? 0xffc556 : 0xfff9cf);
      p.mesh.position.copy(point);
      p.velocity.set(2.4 * Math.sin(i * 2.4), 1 + (i % 4) * 0.86, 1.6 * Math.cos(i * 2.4));
    }
  }

  emit(events: SimEvent[], eye: Vec3, camera: T.PerspectiveCamera, muzzle: T.Vector3, reduced: boolean) {
    camera.updateMatrixWorld();
    this.origin.set(muzzle.x, muzzle.y, 0).unproject(camera).sub(camera.position)
      .normalize().multiplyScalar(0.9).add(camera.position);
    for (const e of events) {
      if (e.type === 'ammoPickup' && e.magnet && !reduced) {
        const feed = new T.Vector3(0.28, -0.34, -0.65).applyQuaternion(camera.quaternion).add(camera.position);
        for (const point of e.points) {
          const p = this.brass.find(b => !b.mesh.visible);
          if (!p) break;
          this.light(p, 0.22, 0xffca49);
          p.mesh.position.copy(point);
          p.velocity.subVectors(feed, point).divideScalar(p.life);
          p.mesh.quaternion.setFromUnitVectors(up, this.delta.copy(p.velocity).normalize());
        }
      }
      if (e.type === 'canHit') this.sparks(e.point, 8);
      if (e.type !== 'shot' && e.type !== 'altFire') continue;
      if (e.type === 'altFire' && e.action === 'shove') continue;
      if (e.type === 'altFire' && e.action === 'flameCone') {
        const forward = direction(e.yaw, e.pitch);
        const length = Math.min(e.range, solidDistance(eye, forward));
        const base = new T.Vector3(-0.035, -0.18, -0.9).applyQuaternion(camera.quaternion).add(camera.position);
        for (let i = 0; i < (reduced ? 4 : 12); i++) {
          const p = this.flame[this.puff++ % this.flame.length];
          const t = ((i + 1) / (reduced ? 5 : 13)) ** 1.6;
          const angle = i * 2.4 + e.shotId;
          const spread = t * length * Math.tan(e.coneDeg * DEG / 2);
          const radius = e.coneDeg * DEG / 4;
          const dir = direction(e.yaw + Math.sin(angle) * radius, e.pitch + Math.cos(angle) * radius);
          this.light(p, 0.21, i % 3 ? 0xff580a : 0xffbe37);
          p.mesh.position.copy(base).lerp(this.end.copy(eye).addScaledVector(dir, length), t);
          p.mesh.scale.setScalar(0.045 + spread * 0.32);
          p.mesh.material.opacity = reduced ? 0.25 : 0.52;
          p.velocity.copy(dir).multiplyScalar(reduced ? 0 : (1 - t) * length * 3);
          p.velocity.y += reduced ? 0 : 0.6;
        }
        continue;
      }
      const pull = e.type === 'altFire' && e.action === 'pull';
      if (e.type === 'shot' && !reduced && e.tick - this.lastFlash >= 20) {
        this.lastFlash = e.tick;
        this.flash.forEach((p, i) => {
          this.light(p, 0.064, i ? 0xffd475 : 0xfff5cb);
          p.mesh.position.copy(this.origin);
          p.mesh.scale.set(0.013, 0.073, 0.013);
          p.mesh.quaternion.copy(camera.quaternion);
          p.mesh.rotateZ(i * Math.PI / 3);
        });
      }
      const traces = e.type === 'shot' ? e.traces : undefined;
      const dir = direction(e.yaw, e.pitch);
      const wall = solidDistance(eye, dir);
      const target = events.find(event => event.type === 'canHit' && event.shotId === e.shotId);
      const end = target?.type === 'canHit' ? target.point : this.end.copy(eye).addScaledVector(dir, Math.min(wall, e.range));
      for (const trace of traces ?? [{ end, wall: !target && wall <= e.range }]) {
        const start = trace.start ?? this.origin;
        this.end.copy(trace.end);
        if (trace.wall) this.sparks(this.end, 4);
        const p = this.beams[this.beam++ % this.beams.length];
        this.light(p, pull ? 0.32 : e.type === 'shot' ? 0.093 : 0.18,
          pull ? 0xd8a53b : e.type === 'shot' ? 0xffedab : 0xff8048);
        p.mesh.position.lerpVectors(start, this.end, 0.5);
        this.delta.subVectors(this.end, start);
        const radius = e.type === 'shot' ? 1 : 2.5;
        p.mesh.scale.set(radius, this.delta.length(), radius);
        p.mesh.quaternion.setFromUnitVectors(up, this.delta.normalize());
      }
    }
  }

  update(dt: number) {
    for (const entries of [this.beams, this.chips, this.flash, this.flame, this.brass]) {
      for (const p of entries) {
        if (!p.mesh.visible) continue;
        p.remaining -= dt;
        p.mesh.visible = p.remaining > 0;
        p.mesh.material.opacity = Math.max(0, p.remaining / p.life);
        if (entries === this.brass) p.mesh.position.addScaledVector(p.velocity, dt);
        if (entries === this.flame) {
          p.mesh.position.addScaledVector(p.velocity, dt);
          p.mesh.material.opacity *= p.velocity.lengthSq() ? 0.52 : 0.25;
        }
        if (entries === this.chips) {
          p.velocity.y -= 14 * dt;
          p.mesh.position.addScaledVector(p.velocity, dt);
          p.mesh.rotation.x += dt * 12;
          p.mesh.rotation.z += dt * 17;
        }
      }
    }
  }
}
