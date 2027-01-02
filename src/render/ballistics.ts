import * as T from 'three';
import { FIXED_DT, bulletFlightTicks, type SimEvent, type Vec3 } from '../sim';
import { COLOR_ONLY } from './post/rangeComposer';

type Shot = Extract<SimEvent, { type: 'shot' }>;
export const forward = new T.Vector3(0, 0, -1);
const scratch = new T.Vector3();

export function ndc(point: T.Vector3, camera: T.Camera) {
  const { x, y } = scratch.copy(point).project(camera);
  return [x, y];
}

// Preserve transverse dimensions and solve for axial depth, so both lenses
// put the same point on the same pixel even partway through an ADS transition.
export function mapSocket(node: T.Object3D, gun: T.Camera, world: T.Camera, out: T.Vector3) {
  out.setFromMatrixPosition(node.matrixWorld).applyMatrix4(gun.matrixWorldInverse);
  out.z *= world.projectionMatrix.elements[5] / gun.projectionMatrix.elements[5];
  return out.applyMatrix4(world.matrixWorld);
}

export function launch(node: T.Object3D, gun: T.Camera, world: T.Camera, maxDepth = Infinity) {
  const start = mapSocket(node, gun, world, new T.Vector3());
  // At point blank range, shorten the throw along its screen ray so that
  // the viewmodel can't start a dart on the far side of a solid surface.
  if (start.distanceTo(world.position) > maxDepth) {
    start.sub(world.position).setLength(maxDepth).add(world.position);
  }
  const originNdc = ndc(new T.Vector3().setFromMatrixPosition(node.matrixWorld), gun);
  const rotation = node.getWorldQuaternion(new T.Quaternion()).premultiply(gun.quaternion.clone().invert())
    .premultiply(world.quaternion);
  return { start, originNdc, startNdc: ndc(start, world), rotation };
}

export type Launch = ReturnType<typeof launch>;

export function probe(o: Launch, position: T.Vector3, velocity: T.Vector3, camera: T.Camera) {
  return { start: o.start.toArray(), originNdc: o.originNdc, startNdc: o.startNdc,
    position: position.toArray(), ndc: ndc(position, camera), velocity: velocity.toArray() };
}

// Turn the primer, rim, extractor groove and open mouth in one draw. Each
// profile runs rear-to-front in millimetres, with a dark return inside the case.
function turned(rings: [number, number, number][]) {
  const g = new T.LatheGeometry(rings.map(([r,y]) => new T.Vector2(r,y)), 24);
  const rgb: number[] = [];
  for (let i = 0; i < g.attributes.position.count; i++) {
    const color = new T.Color(rings[i % rings.length][2]);
    rgb.push(color.r, color.g, color.b);
  }
  g.setAttribute('color', new T.Float32BufferAttribute(rgb, 3));
  return g.scale(0.001,0.001,0.001).rotateX(-Math.PI / 2);
}

const gold = 0xffbd43, edge = 0xffea97, copper = 0xf7762e, groove = 0x6c3115;
function shell() {
  return turned([
    [0,-61,groove],[3,-63,groove],[6,-63,0xc7b295],[8,-62,groove],[9,-62,groove],
    [10,-63,edge],[22,-63,gold],[25,-61,edge],[25,-55,gold],[20,-53,groove],
    [19,-49,groove],[24,-47,gold],[24,-42,edge],[23,29,gold],[22,33,gold],
    [17,42,edge],[17,60,gold],[18,61,edge],[18,63,edge],[14,63,gold],[14,59,groove],
    [14,36,0x321808],[0,32,0x180d06],
  ]);
}

function round() {
  return turned([
    [0,-147,copper],[8,-147,copper],[12,-149,0xffdb85],[16,-149,0x47220b],[22,-149,groove],
    [25,-150,copper],[33,-150,copper],[38,-149,gold],[40,-147,edge],[40,-139,gold],[35,-137,groove],
    [35,-130,groove],[40,-128,gold],[40,-113,edge],[38,-110,copper],[38,-80,copper],
    [37,-78,groove],[37,-74,groove],[39,-72,gold],[39,-65,gold],[38,-63,copper],
    [36,-45,copper],[31,-30,copper],[23,-17,0xffae57],[12,-6,copper],[0,0,0xffd887],
  ]);
}

// Compact the live transforms for a single submission per metal or wake,
// including when several Ratchet volleys are in flight at the same time.
function rack(scene: T.Scene, name: string, geometry: T.BufferGeometry, count: number, wake = false) {
  const material = wake ? new T.MeshBasicMaterial({color:new T.Color(5,1.55,0.19),transparent:true,
    opacity:0.79, depthWrite:false}) : new T.MeshStandardMaterial({vertexColors:true,metalness:0.72,
    roughness:0.26, emissive:0x4f2607, emissiveIntensity:0.46});
  const mesh = new T.InstancedMesh(geometry,material,count);
  mesh.name = name;
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
  mesh.visible = mesh.frustumCulled = false;
  if (wake) mesh.layers.set(COLOR_ONLY);
  scene.add(mesh);
  const poses = Array.from({length:count},() => {
    const pose = new T.Object3D();
    pose.visible = false;
    return pose;
  });
  let firstFrame = true;
  return {
    poses,
    submit() {
      mesh.count = 0;
      for (const pose of poses) {
        if (!pose.visible) continue;
        pose.updateMatrix();
        mesh.setMatrixAt(mesh.count++,pose.matrix);
      }
      // Submit zero instances on the loading frame. Three prepares both
      // ink and lit programs and uploads the rack before the first shot.
      mesh.visible = firstFrame || mesh.count > 0;
      firstFrame = false;
      if (mesh.count) mesh.instanceMatrix.needsUpdate = true;
    },
  };
}

type Bullet = Launch & {
  mesh: T.Object3D; wake: T.Object3D; end: T.Vector3; velocity: T.Vector3; tail: T.Vector3;
  shotId: number; age: number; duration: number; heavy: boolean; wall: boolean; startTick: number;
};
type Casing = Launch & {
  mesh: T.Object3D; shotId: number; velocity: T.Vector3; spin: T.Vector3;
  age: number; bounces: number;
};

export class Ballistics {
  private readonly slugs;
  private readonly wakes;
  private readonly shells;
  private readonly bullets: Bullet[] = [];
  private readonly cases: Casing[] = [];
  private nextRound = 0;
  private nextShell = 0;
  private clinkDelay = 0;
  private clinks = 0;
  private vacuum?: ReturnType<typeof rack>;
  private readonly attracted: { start: T.Vector3; age: number; index: number }[] = [];
  private readonly mouth = new T.Vector3();
  private readonly bend = new T.Vector3();
  private readonly track = new T.Vector3();

  constructor(private readonly scene: T.Scene) {
    // A Ratchet with both split fittings can have the trunk and five
    // delayed branches outstanding across nine consecutive volleys.
    this.slugs = rack(scene, 'bullet-jackets', round(), 64);
    const cone = new T.ConeGeometry(1,1,10).translate(0,0.5,0).rotateX(Math.PI/2);
    this.wakes = rack(scene,'bullet-wakes',cone,this.slugs.poses.length,true);
    this.shells = rack(scene,'spent-brass',shell(),24);
  }

  get active() { return this.cases.length > 0 || this.bullets.length > 0 || this.attracted.length > 0; }

  // Only the Annex produces loose six-packs. Keep the original range tray
  // motion separate. Feed the individual jackets into the projected ring.
  attract(points: Vec3[], rounds: number) {
    this.vacuum ??= rack(this.scene,'magnet-jackets',round(),18);
    for (let i=0; i<rounds && this.attracted.length<18; i++) {
      const start = new T.Vector3().copy(points[i%points.length]);
      this.attracted.push({ start, age: -0.021*i, index: i });
    }
  }

  advanceMagnet(dt: number, magazine: T.Object3D | undefined, gun: T.Camera, world: T.Camera) {
    if (!this.attracted.length || !this.vacuum) return;
    if (!magazine || magazine.name !== 'magnet_mag') {
      this.attracted.length = 0;
      for (const pose of this.vacuum.poses) pose.visible = false;
      return;
    }
    this.mouth.set(0,-0.21,0).applyMatrix4(magazine.matrixWorld).applyMatrix4(gun.matrixWorldInverse);
    this.mouth.z *= world.projectionMatrix.elements[5]/gun.projectionMatrix.elements[5];
    this.mouth.applyMatrix4(world.matrixWorld);
    const poses = this.vacuum.poses;
    for (let i=this.attracted.length-1; i>=0; i--) {
      const part = this.attracted[i];
      const t = (part.age+=dt)/0.27;
      if (t>=1) { this.attracted.splice(i,1); continue; }
    }
    for (let i=0; i<poses.length; i++) {
      const part = this.attracted[i], pose = poses[i];
      pose.visible = !!part;
      if (!part) continue;
      const t = Math.max(0,part.age/0.27);
      this.bend.set((part.index%3-1)*0.22,0.36+0.114*(part.index%2),0).applyQuaternion(world.quaternion);
      pose.position.lerpVectors(part.start,this.mouth,t).addScaledVector(this.bend,4*t*(1-t));
      this.track.subVectors(this.mouth,part.start).addScaledVector(this.bend,4-8*t).normalize();
      pose.quaternion.setFromUnitVectors(forward,this.track);
      pose.scale.setScalar(0.64+0.27*(1-t));
    }
  }

  eject(o: Launch, shotId: number, reduced: boolean) {
    const mesh = this.shells.poses[this.nextShell++ % this.shells.poses.length];
    mesh.visible = true;
    mesh.position.copy(o.start);
    mesh.quaternion.copy(o.rotation);
    const variation = Math.sin(shotId * 13.79);
    const velocity = new T.Vector3(1.78 + variation*0.22, 2.8 + variation*0.44, -0.4 + variation*0.3)
      .applyQuaternion(o.rotation).multiplyScalar(reduced ? 0.73 : 1);
    const spin = new T.Vector3(16+variation*5, 13, -8).multiplyScalar(reduced ? 0.55 : 1);
    this.cases.push({ ...o, shotId, mesh, velocity, spin, age: 0, bounces: 0 });
  }

  clearFlight() {
    for (const b of this.bullets) b.mesh.visible = b.wake.visible = false;
    this.bullets.length = 0;
  }

  reset() {
    this.clearFlight();
    for (const c of this.cases) c.mesh.visible = false;
    this.attracted.length = 0;
    if (this.vacuum) for (const pose of this.vacuum.poses) pose.visible = false;
    this.cases.length = this.nextRound = this.nextShell = this.clinks = this.clinkDelay = 0;
  }

  shoot(o: Launch, e: Shot, camera: T.Camera) {
    const heavy = e.audioCue === 'slag_three';
    let splitAt = 0;
    for (const trace of e.traces ?? []) {
      const index = this.nextRound++ % this.slugs.poses.length;
      const mesh = this.slugs.poses[index], wake = this.wakes.poses[index];
      const start = trace.start ? new T.Vector3().copy(trace.start) : o.start;
      const end = new T.Vector3().copy(trace.end);
      const startTick = e.tick + (trace.start ? splitAt : 0);
      const velocity = end.clone().sub(start);
      const ticks = trace.flightTicks ?? bulletFlightTicks(velocity.length(),heavy);
      const duration = ticks*FIXED_DT;
      if (!trace.start) splitAt = ticks;
      const originNdc = trace.start ? ndc(start, camera) : o.originNdc;
      const bullet = { ...o, originNdc, startNdc: ndc(start, camera), start, end, mesh, wake,
        shotId: e.shotId, age: 0, duration, heavy, wall: trace.wall, startTick, velocity: velocity.divideScalar(duration),
        tail: start.clone() };
      this.bullets.push(bullet);
    }
  }

  private moveRound(b: Bullet) {
    const { mesh, wake, age, velocity, start, tail } = b;
    mesh.visible = age >= 0;
    wake.visible = age > 0;
    if (!mesh.visible) return;
    mesh.position.copy(start).addScaledVector(velocity,age);
    const direction = scratch.copy(velocity).normalize();
    mesh.quaternion.setFromUnitVectors(forward, direction);
    // The jacket clears the bore in its actual orientation before settling
    // onto the simulated lane. Limit the visible tail to the exposed length.
    const angle = mesh.quaternion.angleTo(b.rotation);
    mesh.quaternion.slerp(b.rotation,Math.min(1,0.22/angle)*(1-T.MathUtils.smoothstep(age,0.014,0.065)));
    const scale = (b.heavy ? 1.64 : 1.12) * (1 + 0.39 * age / b.duration);
    const exposed = mesh.position.distanceTo(start);
    mesh.scale.set(scale,scale,Math.min(scale*1.3,exposed/0.15));
    mesh.visible = age > 0;
    const length = Math.min(0.69 * scale,exposed);
    tail.copy(mesh.position).addScaledVector(direction,-length);
    wake.position.copy(forward).applyQuaternion(mesh.quaternion)
      .multiplyScalar(-0.149*mesh.scale.z).add(mesh.position);
    const span = scratch.subVectors(wake.position,tail);
    wake.scale.set(0.016*scale,0.016*scale,span.length());
    wake.quaternion.setFromUnitVectors(forward,span.normalize());
  }

  advanceFlight(tick: number, impact: (b: Bullet) => void) {
    for (let i = this.bullets.length - 1; i >= 0; i--) {
      const b = this.bullets[i];
      b.age = (tick-b.startTick)*FIXED_DT;
      if (b.age < b.duration) this.moveRound(b);
      else {
        b.mesh.visible = b.wake.visible = false;
        this.bullets.splice(i,1);
        impact(b);
      }
    }
  }

  advanceCases(dt: number, clink: () => void) {
    this.clinkDelay -= dt;
    for (let i = this.cases.length - 1; i >= 0; i--) {
      const c = this.cases[i];
      const { mesh, velocity, spin } = c;
      c.age += dt;
      const p = mesh.position;
      p.addScaledVector(velocity,dt);
      p.y -= 0.5 * 12 * dt * dt;
      velocity.y -= 12 * dt;
      mesh.rotateX(spin.x * dt).rotateY(spin.y * dt).rotateZ(spin.z * dt);
      if (p.y < 0.028 && velocity.y < 0) {
        p.y = 0.028;
        velocity.y *= -0.36;
        velocity.x *= 0.66;
        velocity.z *= 0.66;
        spin.multiplyScalar(0.54);
        if (++c.bounces === 1 && this.clinkDelay <= 0) {
          this.clinkDelay = 0.12;
          this.clinks++;
          clink();
        }
        if (c.bounces >= 3) {
          mesh.visible = false;
          this.cases.splice(i,1);
        }
      }
    }
  }

  submit() {
    this.slugs.submit();
    this.shells.submit();
    this.wakes.submit();
    this.vacuum?.submit();
  }

  snapshot(camera: T.Camera) {
    return {
      ejected: this.nextShell, clinks: this.clinks,
      vacuum: this.attracted.map((item,i) => ({
        position:this.vacuum!.poses[i].position.toArray(), age:item.age, destination:this.mouth.toArray(),
      })),
      bullets: this.bullets.filter(b => b.age >= 0).map(b => ({
        ...probe(b,b.mesh.position,b.velocity,camera), kind: 'bullet', shotId: b.shotId, age: b.age,
        end: b.end.toArray(), duration: b.duration, heavy: b.heavy,
        trail: [b.tail.toArray(),b.mesh.position.toArray()],
      })),
      cases: this.cases.map(c => ({
        ...probe(c,c.mesh.position,c.velocity,camera), kind: 'case', shotId: c.shotId, age: c.age,
        bounces: c.bounces, rotation: c.mesh.quaternion.toArray(),
      })),
    };
  }
}
