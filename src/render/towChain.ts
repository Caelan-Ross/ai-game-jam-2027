import * as T from 'three';
import { FIXED_DT, GRAVITY } from '../sim';
import { COLOR_ONLY } from './post/rangeComposer';

const axis = new T.Vector3(0,1,0);
const pitch = 0.096;
const capacity = 384; // More than the diagonal of the yard, even at full extension.

function batch(scene: T.Scene, name: string, geometry: T.BufferGeometry, count: number,
  material: T.Material = new T.MeshStandardMaterial({metalness:0.57, roughness:0.34})) {
  const mesh = new T.InstancedMesh(geometry,material,count);
  mesh.name = name;
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
  mesh.visible = mesh.frustumCulled = false;
  mesh.count = 0;
  scene.add(mesh);
  return mesh;
}

// Move the two halves apart to leave straight sides between the rounded
// ends. The inner length is one pitch, so alternating links interlock.
function link() {
  const g = new T.TorusGeometry(0.026,0.009,6,12).rotateZ(Math.PI/12);
  const p = g.attributes.position;
  for (let i=0;i<p.count;i++) p.setY(i,p.getY(i)+Math.sign(p.getY(i))*0.031);
  return g;
}

export class TowChain {
  private readonly links;
  private readonly flakes;
  private readonly sparks;
  private readonly pose = new T.Object3D();
  private readonly origin = new T.Vector3();
  private readonly pull = new T.Vector3();
  private torn = -Infinity;

  constructor(scene: T.Scene) {
    this.links = batch(scene,'tow-links',link(),capacity);
    this.flakes = batch(scene,'tow-rust',new T.OctahedronGeometry(1),29);
    this.sparks = batch(scene,'tow-sparks',new T.OctahedronGeometry(1),34,new T.MeshBasicMaterial());
    this.sparks.layers.set(COLOR_ONLY);
    const color = new T.Color();
    for (let i=0;i<34;i++) this.sparks.setColorAt(i,color.setRGB(6,0.73+i%5*0.45,0.026));
    for (let i=0;i<capacity;i++) this.links.setColorAt(i,color.setHex(i%2 ? 0x939fa6 : 0xe1d5ba));
    for (let i=0;i<29;i++) this.flakes.setColorAt(i,color.setHex([0xa94319,0x6f301b,0xfc8f36][i%3]));
  }

  get count() { return this.links.count; }
  get rust() { return this.flakes.count; }

  clear() {
    this.links.count = 0;
    this.links.visible = false;
  }

  connect(eye: T.Vector3, guide: T.Vector3, wave: number, tick: number) {
    const { links, pose } = this;
    const line = pose.position.subVectors(guide,eye);
    const length = line.length();
    if (length < 0.008) return length;
    links.visible = true;
    links.position.copy(eye);
    links.quaternion.setFromUnitVectors(axis,line.normalize());
    links.count = Math.min(capacity,Math.ceil(length/pitch));
    // Count from the eye. Whole, rigid links travel into the hollow
    // fairlead instead of stretching or blinking along the entire span.
    const amplitude = wave*Math.min(0.055,length*0.036);
    const phase = Math.cos(tick*1.71);
    for (let i=0;i<links.count;i++) {
      const exposed = Math.min(pitch,length-i*pitch);
      const y = i*pitch+exposed*0.5;
      // Only the part of the last link outside the throat is visible.
      pose.scale.set(1,exposed/pitch,1);
      const a = Math.min(1,y/length)*Math.PI*2;
      pose.position.set(amplitude*phase*Math.sin(a),y,0);
      pose.rotation.set(0,0.51+(i%2)*Math.PI/2,-Math.atan(amplitude*phase*Math.cos(a)*Math.PI*2/length),'ZYX');
      pose.updateMatrix();
      links.setMatrixAt(i,pose.matrix);
    }
    links.instanceMatrix.needsUpdate = true;
    return length;
  }

  rip(tick: number, point: T.Vector3, guide: T.Vector3) {
    this.torn = tick;
    this.origin.copy(point);
    this.pull.subVectors(guide,point);
  }

  scatter(tick: number, reduced: boolean) {
    const { flakes, sparks, pose, origin, pull } = this;
    const t = (tick-this.torn)*FIXED_DT;
    sparks.count = flakes.count = 0;
    const distance = pull.length();
    const scale = T.MathUtils.clamp(distance*0.21,1,2.7);
    if (t >= 0 && t < 0.26) {
      for (let i=0;i<(reduced ? 10 : 34);i++) {
        const a = i*2.39996, speed = 2.1+i%7*0.82;
        const fade = 1-T.MathUtils.smoothstep(t,0.045,0.155+i%5*0.026);
        if (fade <= 0) continue;
        const v = pose.position.set(Math.cos(a)*speed,Math.sin(a)*speed+1.2,1.4*Math.sin(5*a));
        v.addScaledVector(pull,1.9/(distance || 1));
        pose.quaternion.setFromUnitVectors(axis,v.normalize());
        v.multiplyScalar(speed*t+0.06).add(origin);
        v.y -= GRAVITY*t*t/2;
        const r = scale*fade;
        pose.scale.set(0.009*r,(0.061+i%6*0.013)*r,0.009*r);
        pose.updateMatrix();
        sparks.setMatrixAt(sparks.count++,pose.matrix);
      }
      sparks.instanceMatrix.needsUpdate = true;
    }
    sparks.visible = sparks.count > 0;
    if (t >= 0 && t < 0.55) {
      for (let i=0;i<(reduced ? 9 : 29);i++) {
        const a = i*2.39996, speed = 0.62+(i*17%13)*0.17;
        const size = scale*(0.015+i%5*0.006)*(1-T.MathUtils.smoothstep(t,0.18+i%6*0.032,0.55));
        pose.position.set(Math.cos(a)*speed,0.7+Math.sin(a)*speed,Math.sin(a*3)*1.6)
          .addScaledVector(pull,(0.8+i%7*0.21)/(distance || 1)).multiplyScalar(t).add(origin);
        pose.position.y -= GRAVITY*t*t/2;
        pose.rotation.set(a+t*(i%5+15),t*21-a,a+t*11);
        pose.scale.set(size,size*0.29,size*1.32);
        pose.updateMatrix();
        flakes.setMatrixAt(flakes.count++,pose.matrix);
      }
      flakes.instanceMatrix.needsUpdate = true;
    }
    flakes.visible = flakes.count > 0;
  }

  reset() {
    this.torn = -Infinity;
    this.clear();
    this.sparks.count = this.flakes.count = 0;
    this.sparks.visible = this.flakes.visible = false;
  }
}
