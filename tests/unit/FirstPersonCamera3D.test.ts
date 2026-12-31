import { describe, expect, it } from 'vitest';
import { Euler, PerspectiveCamera, Quaternion, Vector3 } from 'three';
import { CameraShake } from '@toolkit/camera/CameraShake';
import { FirstPersonCamera3D } from '@toolkit/camera/FirstPersonCamera3D';

describe('FirstPersonCamera3D', () => {
  it('scales mouse look and clamps initial and accumulated pitch', () => {
    const view = new FirstPersonCamera3D(new PerspectiveCamera(), {
      yaw: 0.5, pitch: 2, minPitch: -0.5, maxPitch: 0.75, sensitivity: 0.01,
    });
    expect(view.pitch).toBe(0.75);
    view.applyLookDelta(20, 30);
    expect(view.yaw).toBeCloseTo(0.3);
    expect(view.pitch).toBeCloseTo(0.45);
    view.applyLookDelta(-10, 500);
    expect(view.pitch).toBe(-0.5);
    view.applyLookDelta(0, -500);
    expect(view.pitch).toBe(0.75);
  });

  it('provides orthogonal planar movement vectors independent of pitch', () => {
    const view = new FirstPersonCamera3D(new PerspectiveCamera(), { pitch: 0.8 });
    expect(view.getForwardXZ().distanceTo(new Vector3(0, 0, -1))).toBe(0);
    expect(view.getRightXZ().distanceTo(new Vector3(1, 0, 0))).toBe(0);
    view.yaw = Math.PI / 2;
    const forward = new Vector3();
    const right = new Vector3();
    expect(view.getForwardXZ(forward)).toBe(forward);
    expect(view.getRightXZ(right)).toBe(right);
    expect(forward.distanceTo(new Vector3(-1, 0, 0))).toBeLessThan(1e-10);
    expect(right.distanceTo(new Vector3(0, 0, -1))).toBeLessThan(1e-10);
    expect(forward.dot(right)).toBeCloseTo(0);
  });

  it('syncs the eye anchor and Three.js view direction without compounding transforms', () => {
    const camera = new PerspectiveCamera();
    const view = new FirstPersonCamera3D(camera, { yaw: Math.PI / 2, pitch: Math.PI / 6 });
    const eye = new Vector3(4, 1.7, -3);
    view.update(0.1, eye);
    expect(camera.position.toArray()).toEqual([4, 1.7, -3]);
    const direction = new Vector3(-Math.sqrt(3) / 2, 0.5, 0);
    expect(camera.getWorldDirection(new Vector3()).distanceTo(direction)).toBeLessThan(1e-10);
    eye.y = 2.1;
    view.update(0.1, eye);
    expect(camera.position.toArray()).toEqual([4, 2.1, -3]);
  });

  it('layers seeded shake over the eye and look angles without changing the movement basis', () => {
    const camera = new PerspectiveCamera();
    const options = { seed: 'eye', decayRate: 1 };
    const reference = new CameraShake(options);
    const view = new FirstPersonCamera3D(camera, {
      shake: new CameraShake(options), pitch: 0.4, yaw: -0.7,
    });
    const eye = new Vector3(1, 2, 3);
    const forward = view.getForwardXZ();
    reference.addTrauma(1);
    view.addTrauma(1);
    const s = reference.update(0.1);
    view.update(0.1, eye);
    expect(camera.position.toArray()).toEqual([1 + s.x, 2 + s.y, 3 + s.z]);
    const expected = new Quaternion().setFromEuler(new Euler(0.4 + s.pitch, -0.7 + s.yaw, s.roll, 'YXZ'));
    expect(camera.quaternion.angleTo(expected)).toBeCloseTo(0, 6);
    expect(view.getForwardXZ()).toEqual(forward);
    expect([view.pitch, view.yaw]).toEqual([0.4, -0.7]);
    view.update(1, eye);
    expect(camera.position.toArray()).toEqual([1, 2, 3]);
  });
});
