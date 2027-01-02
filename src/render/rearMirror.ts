import * as T from 'three';
import type { Vec3 } from '../sim';
import { atlasRect, atlasSize, surface } from './materials/textures';
import { makeMirrorBust, REFLECTION_ONLY } from './mirrorBust';
import { COLOR_ONLY } from './post/rangeComposer';
import { disposeHardware } from './weapons/frames';
import type { PartMounts } from './weapons/types';
import fragmentShader from './post/mirror.frag?raw';

type MirrorMount = NonNullable<PartMounts['rearMirror']>;
const resolution = 320;
const radius = 0.0645;
const faceNormal = new T.Vector3(0,0,1);

/** A convex spoon has a wider field than its tiny angular size. Centre it
 * on the true reflected eye ray and let the hinge determine what it sees. */
export class RearMirror {
  readonly camera = new T.PerspectiveCamera(23,1,0.013,80);
  readonly target = new T.WebGLRenderTarget(resolution,resolution);
  readonly bust = makeMirrorBust();
  readonly glass: T.Mesh<T.CircleGeometry,T.ShaderMaterial>;
  private normal = new T.Vector3();
  private incident = new T.Vector3();
  private rear = new T.Vector3();
  private center = new T.Vector3();
  private offset = new T.Vector3();
  private elapsed = Infinity;
  private updates = 0;
  private trackedPoint = new T.Vector3();
  private bisector = new T.Vector3();
  private inverse = new T.Quaternion();
  private base = new T.Quaternion();
  private pose = new T.Quaternion();
  private tracking = 0;

  constructor(readonly mount: MirrorMount, world: T.Scene, gun: T.Scene) {
    this.camera.layers.enable(REFLECTION_ONLY);
    this.camera.layers.enable(COLOR_ONLY);
    const { x,y,width,height } = atlasRect(surface.kin);
    this.glass = new T.Mesh(new T.CircleGeometry(radius,64), new T.ShaderMaterial({
      uniforms: {
        rear: { value: this.target.texture },
        paint: { value: mount.atlas },
        lettering: { value: new T.Vector4(x,atlasSize-y-height,width,height).divideScalar(atlasSize) },
      },
      vertexShader: `
        varying vec2 coord;
        void main() {
          coord = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
        }`,
      fragmentShader,
    }));
    this.glass.name = 'etched-rear-glass';
    this.glass.matrixAutoUpdate = false;
    // A sibling in weapon space allows assembly refits to dispose their
    // hardware independently of this pass and its render target.
    gun.add(this.glass);
    world.add(this.bust);
  }

  align(eye: T.Camera, gunCamera: T.Camera) {
    const { glass, camera, mount, bust, normal, incident, rear } = this;
    mount.face.updateWorldMatrix(true,false);
    glass.matrix.copy(mount.face.matrixWorld);
    glass.matrixWorldNeedsUpdate = true;
    this.center.setFromMatrixPosition(glass.matrix);
    this.offset.set(radius,0,0).applyMatrix4(glass.matrix).project(gunCamera);
    incident.copy(this.center).applyQuaternion(eye.quaternion);
    camera.position.copy(eye.position).add(incident);
    incident.normalize();
    normal.set(0,0,1).transformDirection(glass.matrix).applyQuaternion(eye.quaternion);
    rear.copy(incident).reflect(normal);
    camera.up.set(0,1,0).transformDirection(glass.matrix).applyQuaternion(eye.quaternion);
    camera.lookAt(this.center.copy(camera.position).add(rear));
    camera.updateMatrixWorld();
    this.center.setFromMatrixPosition(glass.matrix).project(gunCamera);
    bust.position.copy(eye.position);
    bust.quaternion.copy(eye.quaternion);
  }

  // A slight hinge nudge signals the side. To actually reflect a flanker
  // outside the spoon's narrow FOV, bisect the two rays at the moving glass.
  // A second pass accounts for the offset between the pivot and the glass.
  private track(eye: T.Camera, dt: number, target?: Vec3) {
    const { hinge,face } = this.mount;
    if (target) this.trackedPoint.copy(target);
    this.tracking = T.MathUtils.damp(this.tracking,Number(!!target),25,dt);
    if (this.tracking < 0.001) return;
    this.base.copy(hinge.quaternion);
    this.inverse.copy(eye.quaternion).invert();
    for (let i=0; i<2; i++) {
      face.getWorldPosition(this.center);
      const outgoing = this.bisector.copy(this.trackedPoint).sub(eye.position).applyQuaternion(this.inverse)
        .sub(this.center).normalize();
      const normal = outgoing.sub(this.center.normalize()).normalize();
      hinge.parent!.getWorldQuaternion(this.pose).invert();
      normal.applyQuaternion(this.pose);
      hinge.quaternion.setFromUnitVectors(faceNormal,normal).slerp(this.base,1-this.tracking);
    }
  }

  render(renderer: T.WebGLRenderer, scene: T.Scene, eye: T.Camera, gunCamera: T.Camera, dt: number, target?: Vec3) {
    this.track(eye,dt,target);
    this.bust.visible = !target;
    this.align(eye,gunCamera);
    this.elapsed += dt;
    // The metal stays locked to its socket every frame, even on a display
    // faster than the 30 Hz reflection budget.
    if (this.elapsed < 1/30 - 0.0001) return;
    this.elapsed = Number.isFinite(this.elapsed) ? Math.max(0,this.elapsed-1/30)% (1/30) : 0;
    const previous = renderer.getRenderTarget();
    try {
      renderer.setRenderTarget(this.target);
      renderer.clear();
      renderer.render(scene,this.camera);
      this.updates++;
    } finally {
      renderer.setRenderTarget(previous);
    }
  }

  snapshot() {
    const { camera, center, offset, normal, rear, incident } = this;
    return {
      updates: this.updates, resolution, center: center.toArray(), radius: Math.abs(offset.x-center.x),
      normal: normal.toArray(), incident: incident.toArray(), direction: rear.toArray(),
      position: camera.position.toArray(), face: this.bust.position.clone().project(camera).toArray(),
    };
  }

  dispose() {
    this.glass.removeFromParent();
    this.glass.material.dispose();
    this.glass.geometry.dispose();
    this.target.dispose();
    disposeHardware(this.bust);
  }
}
