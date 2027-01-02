import * as T from 'three';
import type { EnemyFrame, EnemyPose } from '../../sim/enemies/types';
import { annexDistance } from '../../sim/range/annexGeometry';
import type { Vec3 } from '../../sim/types';
import { PALETTE as P } from '../lowPolyFactory';
import { COLOR_ONLY } from '../post/rangeComposer';
import { sides } from './forge';
import type { Motion } from './motion';

const up = new T.Vector3(0,1,0);
const ember = new T.Color(3.2,0.212,0.014), hot = new T.Color(4.2,1.8,0.31);
const cable = new T.Color(P.steel), danger = new T.Color(P.danger).multiplyScalar(2.4);
const tongs = new T.Color(P.wornEdge), copper = new T.Color(1.73,0.066,0.009);
const across = new T.Vector3();
const tip = new T.Vector3(), tail = new T.Vector3(), axis = new T.Vector3();
const p = new T.Vector3(), q = new T.Vector3(), vec = new T.Vector3();

function shadow() {
  const g = new T.CircleGeometry(1,14).rotateX(-Math.PI/2);
  const colors = new Float32Array(g.attributes.position.count*4);
  colors.set([0.026,0.014,0.009,0.85]);
  g.setAttribute('color',new T.BufferAttribute(colors,4));
  return new T.InstancedMesh(g,new T.MeshBasicMaterial({
    vertexColors: true, transparent: true, depthWrite: false,
  }),32);
}

/** All footprints and combat wakes share two submissions. They never enter
 * the normal/depth prepass, write Z against glass or invalidate sun shadows. */
export class EnemyEffects {
  private readonly shade = shadow();
  private readonly lines = new T.InstancedMesh(new T.CylinderGeometry(0.41,1,1,5),
    new T.MeshBasicMaterial({ transparent: true, opacity: 0.92, depthWrite: false }),384);
  private readonly dummy = new T.Object3D();
  private readonly bursts: { start: number; at: Vec3; color: T.Color }[] = [];
  private last = -1;
  private readonly airborne = new Set<number>();
  private readonly sweeps = new Map<number,Vec3>();

  constructor(parent: T.Object3D) {
    this.shade.name = 'enemy-contacts';
    this.lines.name = 'enemy-streaks';
    for (const mesh of [this.shade,this.lines]) {
      mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
      mesh.count = 0;
      mesh.frustumCulled = false;
      mesh.layers.set(COLOR_ONLY);
      parent.add(mesh);
    }
  }

  private line(a: Vec3, b: Vec3, r: number, color: T.Color) {
    const { dummy, lines } = this;
    if (lines.count >= lines.instanceMatrix.count || r <= 0) return;
    vec.subVectors(b,a);
    const len = vec.length();
    if (len < 0.001) return;
    dummy.position.lerpVectors(a,b,0.5);
    dummy.quaternion.setFromUnitVectors(up,vec.multiplyScalar(1/len));
    dummy.scale.set(r,len,r);
    dummy.updateMatrix();
    lines.setMatrixAt(lines.count,dummy.matrix);
    lines.setColorAt(lines.count++,color);
  }

  begin(frame: EnemyFrame, alpha: number, find: (id: number) => Motion | undefined) {
    this.shade.count = this.lines.count = 0;
    this.airborne.clear();
    this.sweeps.clear();
    for (const cue of frame.cues) {
      if (cue.kind === 'attack' && cue.strike === 'lance') this.sweeps.set(cue.actor,cue.point);
    }
    if (frame.tick < this.last || !frame.enemies.length) this.bursts.length = 0;
    if (frame.tick !== this.last) {
      this.last = frame.tick;
      for (const cue of frame.cues) {
        if (cue.kind !== 'impact' && cue.kind !== 'break' && cue.kind !== 'pull' && cue.kind !== 'block') continue;
        this.bursts.push({start:cue.tick,at:{...cue.point},color:cue.kind === 'impact' ? hot : tongs});
      }
    }
    for (const shot of frame.projectiles) {
      tip.lerpVectors(shot.previousPosition,shot.position,alpha);
      axis.subVectors(shot.position,shot.previousPosition);
      const speed = axis.length();
      axis.normalize();
      const travel = tip.distanceTo(shot.origin);
      tail.copy(tip).addScaledVector(axis,-Math.min(travel,speed*1.4,1.7));
      if (shot.strike === 'hook' || shot.strike === 'barb') {
        this.airborne.add(shot.actor);
        const caster = find(shot.actor);
        this.line(caster?.tip ?? shot.origin,tip,0.018,cable);
        this.line(tip,tail,0.048,tongs);
        for (const s of sides) {
          p.copy(tip).addScaledVector(axis,-0.14);
          p.y += s*0.125;
          this.line(tip,p,0.034,hot);
        }
      } else if (shot.strike === 'lance') {
        this.fire(tail,tip,frame.tick+alpha);
      } else {
        // The rules ray leaves the centreline below the eyes. Bend only the
        // near end of the wake to the actual barrel, never the live point or
        // the remote split of a Choke Cone.
        const shooter = find(shot.actor);
        if (shooter && travel < 3 && shooter.tip.distanceToSquared(shot.origin) < 4) {
          tail.lerp(shooter.tip,1-T.MathUtils.smoothstep(travel,1.75,3));
        }
        const r = shot.strike === 'hammer' ? 0.055 : 0.033;
        this.line(tip,tail,r,ember);
        this.line(tip,p.copy(tip).lerp(tail,0.53),r*1.19,hot);
        this.line(tip,q.copy(tip).addScaledVector(axis,0.091),r*1.53,danger);
      }
    }
    for (let i = this.bursts.length-1; i >= 0; i--) {
      const {start,at,color} = this.bursts[i], f = (frame.tick+alpha-start)/11;
      if (f >= 1) { this.bursts.splice(i,1); continue; }
      for (let j = 0; j < 5; j++) {
        const a = j*2.4+start;
        axis.set(Math.cos(a),0.36+j%3*0.43,Math.sin(a));
        p.copy(at).addScaledVector(axis,0.39*f);
        p.y -= 0.27*f*f;
        this.line(p,q.copy(p).addScaledVector(axis,0.08+0.124*(1-f)),0.021*(1-f),color);
      }
    }
  }

  private contact(at: T.Vector3, y: number, w: number, d: number, yaw: number) {
    if (this.shade.count >= this.shade.instanceMatrix.count) return;
    this.dummy.position.set(at.x,y+0.009,at.z);
    this.dummy.scale.set(w,1,d);
    this.dummy.rotation.set(0,yaw,0);
    this.dummy.updateMatrix();
    this.shade.setMatrixAt(this.shade.count++,this.dummy.matrix);
  }

  private fire(a: T.Vector3, b: T.Vector3, time: number) {
    const length = Math.min(6,a.distanceTo(b));
    across.set(a.z-b.z,0,b.x-a.x).normalize();
    // Keep the heart short and white. Copper tongues grow upwards as
    // they separate from the jet, with clear air between the tips.
    for (let i = 0; i < 19; i++) {
      const f = (i/19+time/17)%1, angle = i*13.7+time*0.09;
      const reach = 0.018+f*length*0.081;
      p.lerpVectors(a,b,f).addScaledVector(across,Math.sin(angle)*reach);
      p.y += (0.53+Math.cos(angle*0.61))*reach;
      q.lerpVectors(a,b,Math.min(1,f+0.163)).addScaledVector(across,Math.sin(angle+0.54)*reach);
      q.y += reach*(1.31+Math.cos(angle*0.61));
      const radius = 0.051+reach*0.34;
      this.line(p,q,radius*1.29,i%2 ? ember : copper);
      if (i%3) {
        q.lerp(p,0.25);
        this.line(p,q,radius*0.83,f < 0.58 ? hot : ember);
      } else {
        q.y += 0.18;
        p.copy(q).addScaledVector(up,0.105);
        this.line(q,p,0.019,hot);
      }
    }
    this.line(a,p.copy(a).lerp(b,0.31),0.083,hot);
  }

  actor(e: EnemyPose, m: Motion, time: number) {
    const at = m.root.position;
    this.contact(at,at.y,m.size.heavy ? 0.86 : 0.66,0.54,e.yaw);
    for (const b of [m.bones.bootL,m.bones.bootR]) {
      p.setFromMatrixPosition(b.matrixWorld);
      if (p.y-at.y < 0.16) this.contact(p,at.y,0.198,0.283,e.yaw);
    }
    if (e.state === 'dead') return;
    if (this.airborne.has(e.id)) m.bones.barb.scale.setScalar(0.001);
    tip.copy(m.tip);
    axis.set(0,0,1).transformDirection(m.bones.weapon.matrixWorld);
    if (e.state === 'telegraph') {
      // Paired inward cuts converge on the line of fire. Preserve clear
      // glass between them at full compression.
      const span = 0.14+0.24*(1-m.wind);
      for (const s of sides) {
        p.copy(tip).addScaledVector(axis,0.066);
        p.x += s*span*Math.cos(e.yaw);
        p.z -= s*span*Math.sin(e.yaw);
        for (const n of sides) {
          q.copy(p);
          q.x += s*0.089*Math.cos(e.yaw);
          q.y += 0.085*n;
          q.z -= s*0.089*Math.sin(e.yaw);
          this.line(p,q,0.027,danger);
        }
      }
      if (e.strike === 'lance') {
        p.copy(tip).addScaledVector(axis,0.13+m.wind*0.34);
        p.y += 0.107;
        this.line(tip,p,0.081,hot);
      } else if (e.strike === 'hook') {
        p.copy(tip).addScaledVector(axis,-0.36);
        q.copy(tip).lerp(p,0.5);
        q.y -= 0.21*(1-m.wind);
        this.line(tip,q,0.018,tongs);
        this.line(q,p,0.018,cable);
      }
    }
    if (e.state !== 'attack') return;
    if (e.strike === 'lance') {
      // Use the clipped attack endpoint on each damage tick. In between,
      // follow the same 1.5°/tick sweep from the rules muzzle, respecting cover.
      const endpoint = this.sweeps.get(e.id);
      if (endpoint) tail.copy(endpoint);
      else {
        tail.copy(e.head);
        tail.y -= 0.15;
        if (e.aim) axis.subVectors(e.aim,tail).normalize().applyAxisAngle(up,m.sweep);
        tail.addScaledVector(axis,Math.min(6,annexDistance(tail,axis)));
      }
      this.fire(tip,tail,time);
    } else if (e.strike === 'hook') {
      // The flying hook owns its cable. No line beyond the actual projectile.
      return;
    } else if (e.strike === 'pole' || e.strike === 'barb') {
      this.line(tip,p.copy(tip).addScaledVector(axis,-0.53),m.kick*0.066,tongs);
    } else {
      for (let i = 0; i < 5; i++) {
        p.copy(tip).addScaledVector(axis,0.27+0.141*(i%2));
        p.x += Math.cos(i*2.4)*0.132;
        p.y += Math.sin(i*2.4)*0.132;
        this.line(tip,p,0.071*m.kick,i%2 ? ember : hot);
      }
    }
  }

  submit() {
    for (const mesh of [this.lines,this.shade]) {
      mesh.visible = mesh.count > 0;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
  }

  reset() {
    this.bursts.length = 0;
    this.last = -1;
    this.lines.visible = this.shade.visible = false;
  }

  dispose() {
    for (const mesh of [this.lines,this.shade]) {
      mesh.removeFromParent();
      mesh.dispose();
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
  }
}
