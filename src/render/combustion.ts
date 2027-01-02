import * as T from 'three';
import type { Vec3 } from '../sim';
import { probe, type Launch } from './ballistics';
import { COLOR_ONLY } from './post/rangeComposer';

const up = new T.Vector3(0,1,0);
const turn = 2.39996323;
type BurstKind = 'jam' | 'slag' | 'flash' | 'flameCone' | 'gap';
type Burst = Launch & {
  kind: BurstKind; age: number; life: number; shotId: number;
  position: T.Vector3; velocity: T.Vector3; end: T.Vector3; spread: number;
};

// Fade across the actual curved surface of each puff. Warm edges let the
// irregular flame lobes read separately without outlines in the normal pass.
function volumes() {
  const geometry = new T.IcosahedronGeometry(1,1);
  const alpha = new T.InstancedBufferAttribute(new Float32Array(128*2),2);
  geometry.setAttribute('density',alpha);
  const material = new T.ShaderMaterial({
    transparent: true, depthWrite: false,
    vertexShader: `
      attribute vec2 density;
      varying vec3 facing, local;
      varying vec4 tint;
      varying float plume;
      void main() {
        vec4 p = modelViewMatrix * instanceMatrix * vec4(position, 1.0);
        facing = normalMatrix * normalize(mat3(instanceMatrix) * normal);
        local = position;
        tint = vec4(instanceColor, density.x);
        plume = density.y;
        gl_Position = projectionMatrix * p;
      }`,
    fragmentShader: `
      varying vec3 facing, local;
      varying vec4 tint;
      varying float plume;
      void main() {
        vec3 n = normalize(facing);
        float curl = sin(local.x*13.0+local.z*7.0) * sin(local.y*14.0-local.x*5.0);
        float center = smoothstep(0.2,1.0,n.z + 0.12*curl);
        vec3 ink = tint.rgb;
        if (plume > 0.) {
          // Break the skin of each fuel packet into a hot centre, a
          // scalloped orange lip and a few thin, cooling wisps.
          float fold = sin(9.*local.y + 3.*local.x - plume);
          float roll = sin(7.*local.x + 4.*local.z + 1.8*fold + plume);
          float heat = n.z + .16*roll - .12*fold + .17*curl;
          float bright = smoothstep(.48,.90,heat);
          ink.gb *= mix(vec2(.12,.03),vec2(1.),bright);
          float edge = smoothstep(.30,.66,heat);
          gl_FragColor = vec4(ink, tint.a * edge * (.43 + .57*bright));
          return;
        }
        if (ink.r > 0.5) ink.gb *= mix(vec2(0.08,0.04),vec2(1.0),center*center + 0.21*curl);
        else ink *= 0.91 + n.y*0.65;
        gl_FragColor = vec4(ink, tint.a * center);
      }`,
  });
  return new T.InstancedMesh(geometry,material,alpha.count);
}

export class Combustion {
  private readonly gas = volumes();
  private readonly chips = new T.InstancedMesh(new T.OctahedronGeometry(1),
    new T.MeshBasicMaterial({transparent:true, depthWrite:false}),200);
  private readonly sparks = Array.from({length:160},() => ({
    position: new T.Vector3(), velocity: new T.Vector3(), life: 0, age: 0,
    color: new T.Color(), radius: 0, gravity: 0,
  }));
  private readonly shape = new T.Object3D();
  private readonly tint = new T.Color();
  private readonly direction = new T.Vector3();
  private readonly bursts: Burst[] = [];
  private nextSpark = 0;
  private firstFrame = true;
  private live = 0;
  flameParticles = 0;
  reduced = false;

  constructor(scene: T.Scene) {
    this.gas.name = 'combustion-gas';
    this.chips.name = 'combustion-sparks';
    for (const batch of [this.gas,this.chips]) {
      batch.layers.set(COLOR_ONLY);
      batch.frustumCulled = false;
      batch.instanceMatrix.setUsage(T.DynamicDrawUsage);
      batch.setColorAt(0,this.tint);
      batch.visible = false;
      scene.add(batch);
    }
    this.chips.renderOrder = 2;
  }

  get active() { return !!(this.live || this.bursts.length); }

  reset() {
    this.bursts.length = this.live = 0;
    for (const p of this.sparks) p.life = 0;
    this.gas.visible = this.chips.visible = false;
  }

  spray(point: Vec3, count: number, force = 1, oil = false, drift?: T.Vector3) {
    if (this.reduced) count = Math.ceil(count*0.38);
    for (let i=0; i<count; i++) {
      const p = this.sparks[this.nextSpark++ % this.sparks.length];
      const angle = this.nextSpark * turn, r = 1.12 + (i*19 % 11)*0.23;
      p.age = 0;
      p.life = 0.16 + (i*17 % 19)*0.012;
      p.position.copy(point);
      p.velocity.set(r*Math.sin(angle),drift ? 0.8+(i*7%13)*0.23 : -0.6 + (i*7 % 13)*0.4, r*Math.cos(angle))
        .multiplyScalar(force * (this.reduced ? 0.63 : 1));
      if (drift) p.velocity.addScaledVector(drift,0.31 + i%4*0.09);
      if (oil) p.color.setRGB(4.3,0.15 + i%5*0.16,0.009);
      else p.color.setRGB(6,1.26+i%3,i%4 ? 0.03 : 0.56);
      p.radius = (oil && !drift ? 0.0035 : 0.009) * (0.77 + i%4*0.18);
      p.gravity = drift ? -1.3 : 12;
    }
  }

  burst(o: Launch, kind: BurstKind, shotId: number, end = o.start, spread = 0) {
    const life = { jam: 0.58, slag: 0.69, gap: 0.27, flash: 0.068, flameCone: 0.3 }[kind];
    const velocity = kind === 'flameCone' ? end.clone().sub(o.start).divideScalar(life)
      : new T.Vector3(-0.18,0.62,-0.12);
    this.bursts.push({ ...o, kind, shotId, position:o.start.clone(), end, velocity, life, spread, age:0 });
    if (kind === 'jam') this.spray(o.start,56,1.08,true);
    if (kind === 'gap' || kind === 'slag') this.spray(o.start,kind === 'gap' ? 19 : 26,0.98,true);
    if (kind === 'flameCone') this.spray(o.start,18,1.51,true,velocity);
  }

  private puff(radius: number, r: number, g: number, b: number, opacity: number, plume = 0) {
    const mesh = this.gas;
    const density = mesh.geometry.attributes.density;
    if (mesh.count >= density.count || opacity <= 0) return;
    this.shape.scale.setScalar(radius);
    this.shape.updateMatrix();
    mesh.setMatrixAt(mesh.count,this.shape.matrix);
    mesh.setColorAt(mesh.count,this.tint.setRGB(r,g,b));
    density.setXY(mesh.count++,opacity*(this.reduced ? 0.52 : 1),plume);
  }

  private flame(b: Burst) {
    const n = this.reduced ? 13 : 32;
    // Each pulse is fed for 100 ms, then advances freely downrange.
    // Three consecutive pulses overlap, leaving a narrow, hot throat
    // and a turbulent fringe of cooler fuel that curls upwards.
    const tail = Math.max(0,(b.age-0.1)*5);
    const front = Math.min(1,0.19+5*b.age);
    for (let i = n-1; i >= 0; i--) {
      const angle = i*turn + b.shotId*1.71 + b.age*7;
      const t = tail + (front-tail)*(i/n)**1.42;
      const edge = i%3 !== 0;
      const radius = t**1.34*b.spread*(0.85+0.24*Math.sin(2*angle+t*14));
      const p = this.shape.position.lerpVectors(b.start,b.end,t);
      this.direction.set(Math.sin(angle),Math.cos(angle),0).applyQuaternion(b.rotation);
      p.addScaledVector(this.direction, radius*(edge ? 0.64 : 0.13));
      p.y += b.age*t*(edge ? 3.5 : 2.2);
      const alpha = (1-t*0.3)*(1-b.age/b.life);
      this.puff(0.033+radius*(edge ? 0.294 : 0.36),
        edge ? 3.8 : 7.4, (edge ? 0.66 : 2.7)*(1-t*0.79),edge ? 0.012 : 0.22,alpha,
        2+i%9+b.age*14);
      this.flameParticles++;
    }
  }

  private exhaust(b: Burst) {
    const jam = b.kind === 'jam', gap = b.kind === 'gap', small = b.kind === 'flash';
    const size = small ? 0.071 : gap ? 0.062 : jam ? 0.112 : 0.128;
    const t = b.age/b.life;
    const flash = 1 - b.age/(small ? b.life : 0.079);
    if (!this.reduced && flash > 0) {
      // Tapered tongues radiate from a single incandescent throat.
      this.shape.position.copy(b.start);
      this.puff(size*1.58*flash,7.3,2.65,0.26,flash);
      for (let i=0; i<10; i++) {
        const angle = i*turn + b.shotId;
        const dir = this.direction.set(Math.sin(angle),Math.cos(angle),-0.54).applyQuaternion(b.rotation);
        const length = size*(0.55+i%3*0.28)*flash;
        const width = size*0.25*flash;
        this.shape.position.copy(b.start).addScaledVector(dir,length*0.66);
        this.shape.quaternion.setFromUnitVectors(up,dir.normalize());
        this.shape.scale.set(width,length,width);
        this.shape.updateMatrix();
        this.chips.setMatrixAt(this.chips.count,this.shape.matrix);
        this.chips.setColorAt(this.chips.count++,this.tint.setRGB(8,i%2 ? 1.46 : 0.79,0.028));
      }
    }
    if (small) return;
    for (let i=0; i<10; i++) {
      const a = i*turn+b.age*1.72;
      const p = this.shape.position.copy(b.position);
      const spread = size*(0.38+t*1.86);
      p.x += Math.sin(a)*spread;
      p.y += (Math.cos(a)+t)*spread;
      p.z += Math.sin(2*a)*spread;
      const color = i%2 ? 0.046 : 0.015;
      this.puff(size*(0.44+t*1.1)*(1+i%3*0.16),color,color*0.86,color*0.83,
        (1-t)*Math.min(1,b.age*12)*(jam ? 0.91 : 0.62));
    }
  }

  update(dt: number) {
    this.live = this.flameParticles = this.gas.count = this.chips.count = 0;
    this.shape.quaternion.identity();
    for (let i=this.bursts.length-1; i>=0; i--) {
      const b = this.bursts[i];
      b.age += dt;
      if (b.age >= b.life) {
        this.bursts.splice(i,1);
        continue;
      }
      b.position.addScaledVector(b.velocity,dt);
      if (b.kind === 'flameCone') this.flame(b);
      else this.exhaust(b);
    }
    const { shape, chips } = this;
    for (const p of this.sparks) {
      if (p.age >= p.life) continue;
      p.age += dt;
      if (p.age >= p.life) continue;
      this.live++;
      p.velocity.y -= p.gravity*dt;
      p.position.addScaledVector(p.velocity,dt);
      shape.position.copy(p.position);
      shape.quaternion.setFromUnitVectors(up,this.direction.copy(p.velocity).normalize());
      const r = p.radius * (1-(p.age/p.life)**2);
      const trail = p.gravity < 0 ? 0.46 : 1.68;
      shape.scale.set(r,r*(2+p.velocity.length()*trail),r);
      shape.updateMatrix();
      chips.setMatrixAt(chips.count,shape.matrix);
      chips.setColorAt(chips.count++,p.color);
    }
    for (const batch of [this.gas,chips]) {
      // Compile the otherwise hidden flame and spark materials while the
      // range loads. A batch with zero instances produces no fragments.
      batch.visible = this.firstFrame || batch.count > 0;
      if (!batch.count) continue;
      batch.instanceMatrix.needsUpdate = true;
      batch.instanceColor!.needsUpdate = true;
    }
    this.firstFrame = false;
    this.gas.geometry.attributes.density.needsUpdate = true;
  }

  snapshot(camera: T.Camera) {
    return this.bursts.map(b => ({
      ...probe(b,b.position,b.velocity,camera), kind: b.kind, age: b.age, shotId: b.shotId,
      end: b.end.toArray(), duration: b.life,
    }));
  }
}
