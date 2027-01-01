import * as T from 'three';
import { DEG, direction, solidDistance, type SimEvent, type Vec3 } from '../sim';

const up = new T.Vector3(0, 1, 0);

function pool(scene: T.Scene, count: number, geometry: T.BufferGeometry) {
  return Array.from({ length: count }, () => {
    const mesh = new T.Mesh(geometry, new T.MeshBasicMaterial({ transparent: true, depthWrite: false }));
    mesh.visible = false;
    scene.add(mesh);
    return { mesh, velocity: new T.Vector3(), remaining: 0, life: 0 };
  });
}

type Particle = ReturnType<typeof pool>[number];

export class FxRenderer {
  private beams: Particle[];
  private chips: Particle[];
  private flash: Particle[];
  private beam = 0;
  private chip = 0;
  private origin = new T.Vector3();
  private end = new T.Vector3();
  private delta = new T.Vector3();
  private lastFlash = -Infinity;

  constructor(scene: T.Scene) {
    this.beams = pool(scene, 20, new T.CylinderGeometry(0.004, 0.009, 1, 5));
    this.chips = pool(scene, 90, new T.BoxGeometry(0.015, 0.045, 0.014));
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
      if (e.type === 'canHit') this.sparks(e.point, 8);
      if (e.type !== 'shot' && e.type !== 'altFire') continue;
      if (e.type === 'altFire' && e.action === 'shove') continue;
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
      for (const lane of e.type === 'shot' ? e.lanesDeg : [0]) {
        const dir = direction(e.yaw - lane * DEG, e.pitch);
        const wall = solidDistance(eye, dir);
        this.end.copy(eye).addScaledVector(dir, Math.min(e.range, wall));
        let hit = false;
        for (const event of events) {
          if (event.type !== 'canHit' || event.shotId !== e.shotId) continue;
          const yaw = Math.atan2(eye.x - event.point.x, eye.z - event.point.z);
          if (Math.cos(yaw - e.yaw + lane * DEG) > Math.cos(3 * DEG)) {
            this.end.copy(event.point);
            hit = true;
            break;
          }
        }
        if (!hit && wall <= e.range) this.sparks(this.end, 4);
        const p = this.beams[this.beam++ % this.beams.length];
        this.light(p, pull ? 0.32 : e.type === 'shot' ? 0.093 : 0.18,
          pull ? 0xd8a53b : e.type === 'shot' ? 0xffedab : 0xff8048);
        p.mesh.position.lerpVectors(this.origin, this.end, 0.5);
        this.delta.subVectors(this.end, this.origin);
        const radius = e.type === 'shot' ? 1 : 2.5;
        p.mesh.scale.set(radius, this.delta.length(), radius);
        p.mesh.quaternion.setFromUnitVectors(up, this.delta.normalize());
      }
    }
  }

  update(dt: number) {
    for (const entries of [this.beams, this.chips, this.flash]) {
      for (const p of entries) {
        if (!p.mesh.visible) continue;
        p.remaining -= dt;
        p.mesh.visible = p.remaining > 0;
        p.mesh.material.opacity = Math.max(0, p.remaining / p.life);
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
