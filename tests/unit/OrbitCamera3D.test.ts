import { describe, expect, it } from 'vitest';
import { PerspectiveCamera, Vector3 } from 'three';
import { OrbitCamera3D } from '@toolkit/camera/OrbitCamera3D';

describe('OrbitCamera3D', () => {
  it('orbits a translated target with positive yaw toward +X and pitch above the horizon', () => {
    const camera = new PerspectiveCamera();
    const target = new Vector3(3, 2, -5);
    const orbit = new OrbitCamera3D(camera, { target, distance: 8, pitch: 0 });
    orbit.update(0);
    expect(camera.position.toArray()).toEqual([3, 2, 3]);
    orbit.rotate(Math.PI / 2, Math.PI / 6);
    orbit.update(3);
    const expected = new Vector3(3 + 4 * Math.sqrt(3), 6, -5);
    expect(camera.position.distanceTo(expected)).toBeLessThan(1e-10);
    const direction = target.clone().sub(expected).normalize();
    expect(camera.getWorldDirection(new Vector3()).distanceTo(direction)).toBeLessThan(1e-10);
    expect(camera.position.distanceTo(target)).toBeCloseTo(8);
  });

  it('clamps initial and requested elevation and zoom at both limits', () => {
    const orbit = new OrbitCamera3D(new PerspectiveCamera(), {
      pitch: 5, minPitch: -0.4, maxPitch: 0.6, distance: -1, minDistance: 3, maxDistance: 12,
    });
    expect([orbit.pitch, orbit.distance]).toEqual([0.6, 3]);
    orbit.rotate(0, -10);
    orbit.zoom(50);
    expect([orbit.desiredPitch, orbit.desiredDistance]).toEqual([-0.4, 12]);
    orbit.update(4);
    expect(orbit.pitch).toBeCloseTo(-0.4);
    expect(orbit.distance).toBeCloseTo(12);
    orbit.rotate(0, 10);
    orbit.zoom(-50);
    expect([orbit.desiredPitch, orbit.desiredDistance]).toEqual([0.6, 3]);
  });

  it('damps angle, distance and target toward their goals and supports immediate panning', () => {
    const camera = new PerspectiveCamera();
    const target = new Vector3(2, 4, 6);
    const orbit = new OrbitCamera3D(camera, { target, damping: Math.LN2, pitch: 0, distance: 6 });
    orbit.setTarget(4, 0, -2);
    orbit.rotate(1, -0.6);
    orbit.zoom(4);
    expect(orbit.target.toArray()).toEqual([2, 4, 6]);
    orbit.update(1);
    expect(orbit.target.toArray()).toEqual([3, 2, 2]);
    expect(orbit.yaw).toBeCloseTo(0.5);
    expect(orbit.pitch).toBeCloseTo(-0.3);
    expect(orbit.distance).toBeCloseTo(8);
    for (let i = 0; i < 30; i++) orbit.update(1);
    expect(orbit.target.distanceTo(orbit.desiredTarget)).toBeLessThan(1e-7);
    expect(orbit.yaw).toBeCloseTo(1, 7);
    expect(orbit.pitch).toBeCloseTo(-0.6, 7);
    expect(orbit.distance).toBeCloseTo(10, 7);
    orbit.setTarget(0, 5, 1, true);
    expect(orbit.target.toArray()).toEqual([0, 5, 1]);
    expect(target.toArray()).toEqual([2, 4, 6]);
    orbit.update(0);
    expect(camera.position.distanceTo(orbit.target)).toBeCloseTo(10, 7);
  });
});
