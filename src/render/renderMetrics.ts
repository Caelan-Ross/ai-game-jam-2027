import type * as T from 'three';
import type { DetailTier } from './weapons';

export function visibleTriangles(root: T.Object3D) {
  let triangles = 0;
  root.traverseVisible(node => {
    const mesh = node as T.Mesh;
    if (!mesh.isMesh) return;
    const { geometry } = mesh;
    const count = geometry.index?.count ?? geometry.getAttribute('position').count;
    const instances = (mesh as T.InstancedMesh).isInstancedMesh ? (mesh as T.InstancedMesh).count : 1;
    triangles += instances * count / 3;
  });
  return triangles;
}

/** A rolling sample of delivered frames, independent of the clamped simulation delta. */
export class RenderMetrics {
  private readonly intervals = new Float64Array(180);
  private previous = 0;
  private cursor = 0;

  reset() { this.cursor = this.previous = 0; }
  pause() { this.previous = 0; }

  record(timestamp: number) {
    if (this.previous > 0 && timestamp > this.previous) {
      this.intervals[this.cursor++ % this.intervals.length] = timestamp - this.previous;
    }
    this.previous = timestamp;
  }

  snapshot(detailTier: DetailTier, renderer: T.WebGLRenderer, world: T.Scene, gun: T.Scene) {
    const times = this.intervals.slice(0, this.cursor).sort();
    const activeWeaponTriangles = visibleTriangles(gun);
    const info = renderer.info.render;
    return {
      detailTier, activeWeaponTriangles, sceneTriangles: visibleTriangles(world) + activeWeaponTriangles,
      submittedTriangles: info.triangles, drawCalls: info.calls, sampleCount: times.length,
      fps: times.length ? 1000 * times.length / times.reduce((a, b) => a + b) : 0,
      p95Ms: times[Math.ceil(times.length * 0.95) - 1] ?? 0,
    };
  }
}
