import * as THREE from 'three';
import { clamp, damp } from '../math/Prng';
import { CameraShake } from './CameraShake';

export interface OrbitCamera3DOptions {
  target?: THREE.Vector3;
  yaw?: number;
  pitch?: number;
  distance?: number;
  minDistance?: number;
  maxDistance?: number;
  minPitch?: number;
  maxPitch?: number;
  damping?: number;
  shake?: CameraShake;
}

/**
 * Reusable damped spherical orbit / third-person camera controller for Three.js.
 */
export class OrbitCamera3D {
  public readonly camera: THREE.PerspectiveCamera;
  public readonly target: THREE.Vector3;
  public readonly desiredTarget: THREE.Vector3;
  public readonly shake: CameraShake;

  public yaw: number;
  public pitch: number;
  public distance: number;
  public desiredYaw: number;
  public desiredPitch: number;
  public desiredDistance: number;

  public minDistance: number;
  public maxDistance: number;
  public minPitch: number;
  public maxPitch: number;
  public damping: number;

  private readonly offset = new THREE.Vector3();

  constructor(camera: THREE.PerspectiveCamera, options: OrbitCamera3DOptions = {}) {
    this.camera = camera;
    this.target = options.target?.clone() ?? new THREE.Vector3();
    this.desiredTarget = this.target.clone();
    this.minDistance = options.minDistance ?? 2;
    this.maxDistance = options.maxDistance ?? 40;
    this.minPitch = options.minPitch ?? -Math.PI * 0.45;
    this.maxPitch = options.maxPitch ?? Math.PI * 0.45;
    this.damping = options.damping ?? 12;

    this.yaw = options.yaw ?? 0;
    this.pitch = clamp(options.pitch ?? 0.35, this.minPitch, this.maxPitch);
    this.distance = clamp(options.distance ?? 10, this.minDistance, this.maxDistance);

    this.desiredYaw = this.yaw;
    this.desiredPitch = this.pitch;
    this.desiredDistance = this.distance;
    this.shake = options.shake ?? new CameraShake({ maxOffset: { x: 0.25, y: 0.25, z: 0.15 } });
  }

  rotate(deltaYaw: number, deltaPitch: number): void {
    this.desiredYaw += deltaYaw;
    this.desiredPitch = clamp(this.desiredPitch + deltaPitch, this.minPitch, this.maxPitch);
  }

  zoom(deltaDistance: number): void {
    this.desiredDistance = clamp(
      this.desiredDistance + deltaDistance,
      this.minDistance,
      this.maxDistance,
    );
  }

  setTarget(x: number, y: number, z: number, immediate = false): void {
    this.desiredTarget.set(x, y, z);
    if (immediate) this.target.copy(this.desiredTarget);
  }

  addTrauma(amount: number): void {
    this.shake.addTrauma(amount);
  }

  update(dt: number): void {
    this.yaw = damp(this.yaw, this.desiredYaw, this.damping, dt);
    this.pitch = clamp(damp(this.pitch, this.desiredPitch, this.damping, dt), this.minPitch, this.maxPitch);
    this.distance = clamp(
      damp(this.distance, this.desiredDistance, this.damping, dt),
      this.minDistance,
      this.maxDistance,
    );

    this.target.set(
      damp(this.target.x, this.desiredTarget.x, this.damping, dt),
      damp(this.target.y, this.desiredTarget.y, this.damping, dt),
      damp(this.target.z, this.desiredTarget.z, this.damping, dt),
    );

    const cosPitch = Math.cos(this.pitch);
    this.offset.set(
      Math.sin(this.yaw) * cosPitch * this.distance,
      Math.sin(this.pitch) * this.distance,
      Math.cos(this.yaw) * cosPitch * this.distance,
    );

    const s = this.shake.update(dt);
    this.camera.position.copy(this.target).add(this.offset);
    this.camera.position.x += s.x;
    this.camera.position.y += s.y;
    this.camera.position.z += s.z;
    this.camera.lookAt(this.target);
    this.camera.rotateZ(s.roll);
  }
}
