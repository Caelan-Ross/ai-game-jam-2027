import { Bone, BufferAttribute, MathUtils, Mesh, Object3D, Quaternion, Skeleton, SkinnedMesh, Vector3 } from 'three';

const { smoothstep } = MathUtils;

/** Reloads borrow the actual support hand. The fingers follow the
 * working surface while the forearm pivots about the wrist wrap. */
export class ReloadHand {
  private readonly home: Object3D;
  private readonly rest: Vector3;
  private readonly mesh: SkinnedMesh;
  private readonly forearm = new Bone();
  private readonly axis = new Vector3(-0.643,-0.77,0.72);
  private readonly direction = new Vector3();
  private readonly inverse = new Quaternion();
  readonly target = new Vector3();
  readonly turn = new Quaternion();

  constructor(readonly hand: Object3D) {
    this.home = hand.parent!;
    this.rest = hand.position.clone();
    const glove = hand.children.find(node => node instanceof Mesh) as Mesh;
    const geometry = glove.geometry;
    const positions = geometry.getAttribute('position');
    const wrist = this.forearm.position.set(-0.104,-0.104,0.045);
    this.axis.sub(wrist).normalize();
    const indices = new BufferAttribute(new Uint16Array(positions.count*4),4);
    const weights = new BufferAttribute(new Float32Array(positions.count*4),4);
    const spread = new BufferAttribute(new Float32Array(positions.count*3),3);
    const pinch = new BufferAttribute(new Float32Array(positions.count*3),3);
    const shaft = new BufferAttribute(new Float32Array(positions.count*3),3);
    for (let i=0; i<positions.count; i++) {
      const point = this.direction.fromBufferAttribute(positions,i);
      // Loosen between contacts or curl tighter on a single cartridge.
      // Apply the same smooth fields to fingertips, nails and seams.
      const finger = smoothstep(point.x,0,0.058)*smoothstep(point.y,-0.078,0.03);
      const thumb = smoothstep(-point.x,0.045,0.08)*smoothstep(point.y,-0.028,0.046);
      spread.setXYZ(i,0.082*finger-0.034*thumb,0.038*thumb-0.04*finger,0);
      const curl = 0.43*smoothstep(-point.z,0.01,0.074);
      pinch.setXYZ(i,-point.x*curl,-point.y*curl,0);
      // Wrap the whole palm and all four fingers around the narrow leather
      // grip. Preserve the wrist and the thickness of the outside knuckles.
      const radius = Math.hypot(point.x,point.y);
      // Flat faces span a chord inside the vertex radius. Allow extra
      // room on the broad thumb web so its edges just graze the 30 mm wrap.
      const inner = 0.0302 + 0.0021*smoothstep(-point.x,-0.005,0.02);
      const tighten = Math.min(0.028,Math.max(0,radius-inner)) * (1-smoothstep(radius,0.095,0.17));
      const scale = -tighten/Math.max(radius,0.001);
      shaft.setXYZ(i,point.x*scale,point.y*scale,0);
      const flex = smoothstep(point.sub(wrist).dot(this.axis),0.008,0.16);
      indices.setY(i,1);
      weights.setXY(i,1-flex,flex);
    }
    geometry.morphTargetsRelative = true;
    geometry.morphAttributes.position = [spread,pinch,shaft];
    geometry.setAttribute('skinIndex',indices);
    geometry.setAttribute('skinWeight',weights);
    this.mesh = new SkinnedMesh(geometry,glove.material);
    this.mesh.frustumCulled = false;
    const palm = new Bone();
    palm.add(this.forearm);
    this.mesh.add(palm);
    this.mesh.bind(new Skeleton([palm,this.forearm]));
    hand.remove(glove).add(this.mesh);
  }

  set(parent: Object3D, open: number, reach = 1, pinch = 0, shaft = 0) {
    const { hand } = this;
    if (hand.parent !== parent) parent.add(hand);
    hand.position.copy(this.rest).lerp(this.target,reach);
    hand.quaternion.identity().slerp(this.turn,reach);
    // Roll the gun and hand independently of the elbow. The distal sleeve
    // points down and out of frame even at maximum bolt lift and pull.
    this.inverse.multiplyQuaternions(parent.quaternion,hand.quaternion).invert();
    this.direction.set(-0.75,-0.78,0.42).normalize().applyQuaternion(this.inverse);
    this.forearm.quaternion.setFromUnitVectors(this.axis,this.direction);
    this.forearm.quaternion.slerp(this.inverse.identity(),1-reach);
    this.mesh.morphTargetInfluences![0] = open;
    this.mesh.morphTargetInfluences![1] = pinch;
    this.mesh.morphTargetInfluences![2] = shaft;
  }

  reset() {
    if (this.hand.parent !== this.home) this.home.add(this.hand);
    this.hand.position.copy(this.rest);
    this.hand.quaternion.identity();
    this.forearm.quaternion.identity();
    this.mesh.morphTargetInfluences!.fill(0);
  }

  dispose() {
    this.reset();
    this.mesh.skeleton.dispose();
  }
}
