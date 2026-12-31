import { clamp, damp } from '../math/Prng';
import { CameraShake, type CameraShakeSample } from './CameraShake';

export interface Camera2DBounds {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

export interface Camera2DOptions {
  x?: number;
  y?: number;
  zoom?: number;
  minZoom?: number;
  maxZoom?: number;
  /** Exponential follow smoothing speed. Higher = snappier. Defaults to 8. */
  followSpeed?: number;
  /** Exponential zoom smoothing speed. Defaults to 10. */
  zoomSpeed?: number;
  /** Half-width / half-height deadzone in world units where target can move without shifting camera. */
  deadzone?: { x: number; y: number };
  bounds?: Camera2DBounds;
  shake?: CameraShake;
}

export interface Camera2DTransform {
  x: number;
  y: number;
  zoom: number;
  /** Camera orientation in radians. In y-down coordinates, clockwise +θ turns the world by −θ on screen. */
  rotation: number;
}

/**
 * Renderer-agnostic 2D camera controller (works with PixiJS, Phaser, Canvas2D, or Three.js ortho).
 * Supports smooth follow, deadzone, world bounds clamping, damped zoom, trauma shake,
 * and screen <-> world coordinate conversions.
 */
export class Camera2DController {
  public x: number;
  public y: number;
  public zoom: number;
  public targetX: number;
  public targetY: number;
  public targetZoom: number;
  public minZoom: number;
  public maxZoom: number;
  public followSpeed: number;
  public zoomSpeed: number;
  public deadzone: { x: number; y: number };
  public bounds?: Camera2DBounds;
  public readonly shake: CameraShake;

  private lastShake: CameraShakeSample = {
    x: 0,
    y: 0,
    z: 0,
    roll: 0,
    pitch: 0,
    yaw: 0,
    trauma: 0,
  };

  constructor(options: Camera2DOptions = {}) {
    this.x = options.x ?? 0;
    this.y = options.y ?? 0;
    this.targetX = this.x;
    this.targetY = this.y;
    this.minZoom = options.minZoom ?? 0.25;
    this.maxZoom = options.maxZoom ?? 4;
    this.zoom = clamp(options.zoom ?? 1, this.minZoom, this.maxZoom);
    this.targetZoom = this.zoom;
    this.followSpeed = options.followSpeed ?? 8;
    this.zoomSpeed = options.zoomSpeed ?? 10;
    this.deadzone = options.deadzone ?? { x: 0, y: 0 };
    this.bounds = options.bounds;
    this.shake = options.shake ?? new CameraShake({ maxOffset: { x: 16, y: 16, z: 0 } });
  }

  /** Sets desired follow target respecting optional deadzone. */
  follow(worldX: number, worldY: number): void {
    const dx = worldX - this.targetX;
    const dy = worldY - this.targetY;
    if (Math.abs(dx) > this.deadzone.x) {
      this.targetX = worldX - Math.sign(dx) * this.deadzone.x;
    }
    if (Math.abs(dy) > this.deadzone.y) {
      this.targetY = worldY - Math.sign(dy) * this.deadzone.y;
    }
  }

  /** Immediately snaps camera to a world position. */
  snapTo(worldX: number, worldY: number): void {
    this.x = worldX;
    this.y = worldY;
    this.targetX = worldX;
    this.targetY = worldY;
    this.applyBounds();
  }

  setZoom(zoom: number, immediate = false): void {
    this.targetZoom = clamp(zoom, this.minZoom, this.maxZoom);
    if (immediate) this.zoom = this.targetZoom;
  }

  zoomBy(factor: number): void {
    this.setZoom(this.targetZoom * factor);
  }

  addTrauma(amount: number): void {
    this.shake.addTrauma(amount);
  }

  update(dt: number): Camera2DTransform {
    this.x = damp(this.x, this.targetX, this.followSpeed, dt);
    this.y = damp(this.y, this.targetY, this.followSpeed, dt);
    this.zoom = clamp(damp(this.zoom, this.targetZoom, this.zoomSpeed, dt), this.minZoom, this.maxZoom);
    this.applyBounds();
    this.lastShake = this.shake.update(dt);
    return this.getTransform();
  }

  getTransform(): Camera2DTransform {
    return {
      x: this.x + this.lastShake.x,
      y: this.y + this.lastShake.y,
      zoom: this.zoom,
      rotation: this.lastShake.roll,
    };
  }

  /** Undo viewport centering, zoom and view rotation, then restore the camera position. */
  screenToWorld(
    screenX: number,
    screenY: number,
    viewportWidth: number,
    viewportHeight: number,
  ): { x: number; y: number } {
    const t = this.getTransform();
    const dx = (screenX - viewportWidth * 0.5) / t.zoom;
    const dy = (screenY - viewportHeight * 0.5) / t.zoom;
    const cos = Math.cos(t.rotation);
    const sin = Math.sin(t.rotation);
    return {
      x: dx * cos - dy * sin + t.x,
      y: dx * sin + dy * cos + t.y,
    };
  }

  /** Apply S(zoom) * R(-rotation) * T(-x, -y), then center in the viewport. */
  worldToScreen(
    worldX: number,
    worldY: number,
    viewportWidth: number,
    viewportHeight: number,
  ): { x: number; y: number } {
    const t = this.getTransform();
    const dx = worldX - t.x;
    const dy = worldY - t.y;
    const cos = Math.cos(t.rotation);
    const sin = Math.sin(t.rotation);
    return {
      x: (dx * cos + dy * sin) * t.zoom + viewportWidth * 0.5,
      y: (dy * cos - dx * sin) * t.zoom + viewportHeight * 0.5,
    };
  }

  private applyBounds(): void {
    if (!this.bounds) return;
    this.x = clamp(this.x, this.bounds.minX, this.bounds.maxX);
    this.y = clamp(this.y, this.bounds.minY, this.bounds.maxY);
  }
}
