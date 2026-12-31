import { describe, expect, it } from 'vitest';
import { Camera2DController } from '@toolkit/camera/Camera2DController';
import { CameraShake } from '@toolkit/camera/CameraShake';

describe('Camera2DController', () => {
  it('keeps a deadzone around the follow target on each axis', () => {
    const camera = new Camera2DController({ x: 10, y: 20, deadzone: { x: 2, y: 4 } });
    camera.follow(12, 17);
    expect([camera.targetX, camera.targetY]).toEqual([10, 20]);
    camera.follow(16, 12);
    expect([camera.targetX, camera.targetY]).toEqual([14, 16]);
    camera.follow(15, 24);
    expect([camera.targetX, camera.targetY]).toEqual([14, 20]);
    expect([camera.x, camera.y]).toEqual([10, 20]);
  });

  it('smooths position and zoom independently and supports immediate snapping', () => {
    const camera = new Camera2DController({ followSpeed: Math.LN2, zoomSpeed: 2 * Math.LN2 });
    camera.follow(10, -4);
    camera.setZoom(3);
    const transform = camera.update(1);
    expect(transform.x).toBeCloseTo(5);
    expect(transform.y).toBeCloseTo(-2);
    expect(transform.zoom).toBeCloseTo(2.5);
    camera.snapTo(-2, 3);
    camera.setZoom(2, true);
    expect(camera.update(1)).toEqual({ x: -2, y: 3, zoom: 2, rotation: 0 });
  });

  it('clamps initial, immediate and accumulated target zoom', () => {
    const camera = new Camera2DController({ minZoom: 1, maxZoom: 3, zoom: 9 });
    expect(camera.zoom).toBe(3);
    camera.setZoom(-1, true);
    expect(camera.zoom).toBe(1);
    camera.zoomBy(1.5);
    camera.zoomBy(2);
    expect(camera.targetZoom).toBe(3);
    camera.zoomBy(2);
    expect(camera.targetZoom).toBe(3);
    expect(camera.zoom).toBe(1);
  });

  it('applies bounds both when snapping and following', () => {
    const camera = new Camera2DController({
      bounds: { minX: -5, maxX: 10, minY: -10, maxY: 5 },
    });
    camera.snapTo(-50, 50);
    expect([camera.x, camera.y]).toEqual([-5, 5]);
    camera.follow(50, -50);
    expect(camera.update(1)).toMatchObject({ x: 10, y: -10 });
  });

  it('maps the viewport center to the camera and inverts scaled coordinates', () => {
    const camera = new Camera2DController({ x: -8, y: 3, zoom: 2 });
    expect(camera.screenToWorld(400, 300, 800, 600)).toEqual({ x: -8, y: 3 });
    const screen = camera.worldToScreen(2, -7, 800, 600);
    expect(screen).toEqual({ x: 420, y: 280 });
    expect(camera.screenToWorld(screen.x, screen.y, 800, 600)).toEqual({ x: 2, y: -7 });
  });

  it('adds shake to the transform without moving the underlying camera', () => {
    const options = { seed: 'transform', decayRate: 0 };
    const shake = new CameraShake(options);
    const camera = new Camera2DController({ x: 2, y: 3, shake });
    const reference = new CameraShake(options);
    reference.addTrauma(1);
    const sample = reference.update(0.1);
    camera.addTrauma(1);
    expect(camera.update(0.1)).toEqual({
      x: 2 + sample.x, y: 3 + sample.y, zoom: 1, rotation: sample.roll,
    });
    expect([camera.x, camera.y]).toEqual([2, 3]);
    shake.reset();
    expect(camera.update(0)).toEqual({ x: 2, y: 3, zoom: 1, rotation: 0 });
  });
});
