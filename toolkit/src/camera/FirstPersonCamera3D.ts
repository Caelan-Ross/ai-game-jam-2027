import * as THREE from 'three';
import { clamp } from '../math/Prng';
import { CameraShake } from './CameraShake';

export interface FirstPersonCamera3DOptions {
  yaw?: number;
  pitch?: number;
  minPitch?: number;
  maxPitch?: number;
  sensitivity?: number;
  shake?: CameraShake;
}

/**
 * Reusable yaw/pitch first-person camera controller for Three.js.
 * Provides planar forward/right movement basis vectors and trauma shake offsets.
 */
export class FirstPersonCamera3D {
  public readonly camera: THREE.PerspectiveCamera;
  public readonly shake: CameraShake;

  public yaw: number;
  public pitch: number;
  public minPitch: number;
  public maxPitch: number;
  public sensitivity: number;

  private readonly euler = new THREE.Euler(0, 0, 0, 'YXZ');

  constructor(camera: THREE.PerspectiveCamera, options: FirstPersonCamera3DOptions = {}) {
    this.camera = camera;
    this.yaw = options.yaw ?? 0;
    this.minPitch = options.minPitch ?? -Math.PI * 0.49;
    this.maxPitch = options.maxPitch ?? Math.PI * 0.49;
    this.pitch = clamp(options.pitch ?? 0, this.minPitch, this.maxPitch);
    this.sensitivity = options.sensitivity ?? 0.0022;
    this.shake = options.shake ?? new CameraShake({ maxOffset: { x: 0.08, y: 0.08, z: 0.04 } });
  }

  /** Applies relative pointer deltas (e.g. from `InputManager.getPointerState()`). */
  applyLookDelta(deltaX: number, deltaY: number): void {
    this.yaw -= deltaX * this.sensitivity;
    this.pitch = clamp(this.pitch - deltaY * this.sensitivity, this.minPitch, this.maxPitch);
  }

  /** Horizontal forward unit vector on the XZ plane. */
  getForwardXZ(out = new THREE.Vector3()): THREE.Vector3 {
    return out.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw)).normalize();
  }

  /** Horizontal right unit vector on the XZ plane. */
  getRightXZ(out = new THREE.Vector3()): THREE.Vector3 {
    return out.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw)).normalize();
  }

  addTrauma(amount: number): void {
    this.shake.addTrauma(amount);
  }

  /** Syncs camera transform to an eye anchor position plus current shake sample. */
  update(dt: number, eyePosition: THREE.Vector3): void {
    const s = this.shake.update(dt);
    this.camera.position.set(eyePosition.x + s.x, eyePosition.y + s.y, eyePosition.z + s.z);
    this.euler.set(this.pitch + s.pitch, this.yaw + s.yaw, s.roll, 'YXZ');
    this.camera.quaternion.setFromEuler(this.euler);
  }
}
