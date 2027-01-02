import * as T from 'three';
import { DEG, TABLE, VISE, direction, solidDistance, type SimEvent, type Vec3 } from '../sim';
import { BOLT_CYCLE } from '../sim/weapons/boltCycle';
import { Ballistics, launch } from './ballistics';
import { Combustion } from './combustion';
import { LauncherFx, type HookCue } from './launcherFx';
import { annexDistance, PIT } from '../sim/range/annexGeometry';
import { COLOR_ONLY } from './post/rangeComposer';
import type { RangeScene } from './rangeScene';
import type { ViewmodelRenderer } from './viewmodelRenderer';

const up = new T.Vector3(0,1,0);
type Impact = { kind:string; shotId:number; position:number[]; canId:number | null; age:number };

export class FxRenderer {
  private readonly rounds;
  private readonly tools;
  private readonly fire;
  private readonly impacts: Impact[] = [];
  private readonly contacts: Extract<SimEvent,{type:'canHit'}>[] = [];
  private readonly pickups;
  private readonly delta = new T.Vector3();
  private lastFlash = -Infinity;
  private boltCase?: { at: number; shotId: number };

  constructor(world: RangeScene, private weapon: ViewmodelRenderer, private camera: T.PerspectiveCamera,
    private play: (cue: 'canHit' | 'brassClink' | 'metalHit' | HookCue) => void) {
    this.rounds = new Ballistics(world.scene);
    this.tools = new LauncherFx(world,weapon,camera);
    this.fire = new Combustion(world.scene);
    const geometry = new T.CylinderGeometry(0.017,0.025,0.13,6);
    this.pickups = Array.from({length:6},() => {
      const mesh = new T.Mesh(geometry,new T.MeshBasicMaterial({color:0xffca49,transparent:true,depthWrite:false}));
      mesh.visible = false;
      mesh.layers.set(COLOR_ONLY);
      world.scene.add(mesh);
      return { mesh, velocity:new T.Vector3(), remaining:0 };
    });
  }

  get active() {
    return !!this.boltCase || this.rounds.active || this.tools.active || this.fire.active || this.pickups.some(p => p.mesh.visible);
  }
  get flameParticles() { return this.fire.flameParticles; }

  reset() {
    this.tools.reset();
    this.rounds.reset();
    this.fire.reset();
    for (const p of this.pickups) p.mesh.visible = false;
    this.contacts.length = this.impacts.length = 0;
    this.lastFlash = -Infinity;
    this.boltCase = undefined;
  }

  snapshot() {
    return { active:this.active, ...this.rounds.snapshot(this.camera), ...this.tools.snapshot(),
      impacts:this.impacts, bursts:this.fire.snapshot(this.camera) };
  }

  private impact(kind: string, shotId: number, point: Vec3, canId: number | null = null) {
    this.impacts.push({kind,shotId,position:[point.x,point.y,point.z],canId,age:0});
    if (this.impacts.length > 24) this.impacts.shift();
    this.fire.spray(point,canId === null ? 5 : 10);
  }

  private emit(events: SimEvent[], eye: T.Vector3) {
    const { camera, weapon, fire } = this;
    const { assembly: kit, camera: gun } = weapon;
    const receiver = kit.parts.get(1)?.root;
    const launcher = events.find(e => e.type === 'altFire' && (e.action === 'impale' || e.action === 'pull'));
    for (const e of events) {
      if (e.type === 'pitReset') this.reset();
      if (e.type === 'combat') {
        const c = e.cue;
        if (c.kind === 'impact' || c.kind === 'break' || c.kind === 'block') {
          fire.spray(c.point, c.critMultiplier || c.kind === 'break' ? 21 : 7, 0.68);
        } else if (c.kind === 'status') {
          fire.spray(c.point,c.status === 'shear' ? 14 : 5,0.51,true,
            c.status === 'scorch' ? this.delta.set(0,1.8,0) : undefined);
        }
      }
      if (e.type === 'cansReset') {
        this.tools.reset();
        this.rounds.clearFlight();
        this.impacts.length = 0;
        this.contacts.length = 0;
      }
      if (e.type === 'ammoPickup' && e.magnet && !fire.reduced) {
        if (eye.x >= PIT.left && e.points.length) {
          this.rounds.attract(e.points,e.rounds);
          continue;
        }
        const feed = new T.Vector3(0.28,-0.34,-0.65).applyQuaternion(camera.quaternion).add(camera.position);
        for (const point of e.points) {
          const p = this.pickups.find(b => !b.mesh.visible);
          if (!p) break;
          p.mesh.visible = true;
          p.mesh.material.opacity = 1;
          p.remaining = 0.22;
          p.mesh.position.copy(point);
          p.velocity.subVectors(feed,point).divideScalar(p.remaining);
          p.mesh.quaternion.setFromUnitVectors(up,this.delta.copy(p.velocity).normalize());
        }
      }
      if (e.type === 'guardHit') fire.spray(e.point,16);
      if (e.type === 'canHit' && !launcher) {
        if ((e.contactTick ?? e.tick) > e.tick) this.contacts.push(e);
        else this.impact('can',e.shotId,e.point,e.canId);
      }
      if (e.type === 'ratchetJam') {
        const vent = receiver?.getObjectByName('ratchet-vent');
        if (vent) fire.burst(launch(vent,gun,camera),'jam',events.find(a => a.type === 'shot')?.shotId ?? 0);
      }
      if (e.type === 'shot') {
        const port = e.weapon === 'rifle' && receiver?.getObjectByName('ejection-port');
        if (e.partIds[0] === 'bolt') this.boltCase = { at: e.tick+BOLT_CYCLE.ejected, shotId: e.shotId };
        else if (port) this.rounds.eject(launch(port,gun,camera), e.shotId,fire.reduced);
        let clearance = Infinity;
        for (const trace of e.traces ?? []) {
          if (!trace.start) clearance = Math.min(clearance, this.delta.copy(trace.end).distanceTo(camera.position));
        }
        const muzzle = launch(kit.muzzleTip,gun,camera,clearance*0.82);
        this.rounds.shoot(muzzle,e,camera);
        if (e.audioCue === 'slag_three') {
          fire.burst(muzzle,'slag',e.shotId);
          const gap = kit.frame.sockets.get(2);
          if (gap) fire.burst(launch(gap,gun,camera),'gap',e.shotId);
        } else if (!fire.reduced && e.tick - this.lastFlash >= 20) {
          this.lastFlash = e.tick;
          fire.burst(muzzle,'flash',e.shotId);
        }
      }
      if (e.type !== 'altFire' || e.action === 'shove') continue;
      if (e.action === 'flameCone') {
        const tip = kit.parts.get(7)?.root.getObjectByName('launch-tip');
        if (!tip) continue;
        const dir = direction(e.yaw,e.pitch);
        const length = Math.min(e.range,eye.x >= PIT.left ? annexDistance(eye,dir) : solidDistance(eye,dir));
        const end = eye.clone().addScaledVector(dir,length);
        fire.burst(launch(tip,gun,camera,length*0.84),'flameCone',e.shotId,end,
          length*Math.tan(e.coneDeg*DEG/2));
      } else {
        const hit = events.find(h => (h.type === 'canHit' || h.type === 'trayHooked') && h.shotId === e.shotId);
        const target = events.find(h => h.type === 'combat' && h.cue.actor === 0 && h.cue.shotId === e.shotId &&
          (h.cue.kind === e.action || h.cue.kind === 'block'));
        if (target?.type === 'combat') {
          const { victim, point, zone, flightTicks } = target.cue;
          this.tools.fire(e,eye,{ type: 'enemy', enemyId: victim, point, zone, flightTicks });
        } else this.tools.fire(e,eye,hit?.type === 'canHit' || hit?.type === 'trayHooked' ? hit : undefined);
      }
    }
  }

  update(dt: number, tick: number, reduced: boolean, effects: { events:SimEvent[]; eye:T.Vector3 }[]) {
    this.camera.updateMatrixWorld();
    this.fire.reduced = reduced;
    for (const hit of this.impacts) hit.age += dt;
    for (const p of this.pickups) {
      if (!p.mesh.visible) continue;
      p.remaining -= dt;
      p.mesh.visible = p.remaining > 0;
      p.mesh.position.addScaledVector(p.velocity,dt);
      p.mesh.material.opacity = Math.max(0,p.remaining/0.22);
    }
    // Existing brass advances continuously. Age every shot, including new
    // ones, against its firing tick before submitting any visible jackets.
    // A close shot can have landed within a single long browser frame.
    this.rounds.advanceCases(dt, () => this.play('brassClink'));
    for (const {events,eye} of effects) this.emit(events,eye);
    // One case per Bolt cycle. Sample the live port at full rear travel
    // so turning while the bolt lifts cannot leave brass at the firing pose.
    if (this.boltCase) {
      const receiver = this.weapon.assembly.parts.get(1);
      if (receiver?.id !== 'bolt') this.boltCase = undefined;
      else if (tick >= this.boltCase.at) {
        const port = receiver.root.getObjectByName('ejection-port');
        if (port) this.rounds.eject(launch(port,this.weapon.camera,this.camera),this.boltCase.shotId,reduced);
        this.boltCase = undefined;
      }
    }
    this.rounds.advanceMagnet(dt,this.weapon.assembly.parts.get(3)?.root,this.weapon.camera,this.camera);
    this.rounds.advanceFlight(tick, b => {
      if (!b.wall) return;
      // Ring once per volley. Sand and the two wooden worktops stay dry.
      const { x,y,z } = b.end;
      const steel = y > 0.001 && ![TABLE, VISE].some(({ min,max }) =>
        x >= min.x && x <= max.x && z >= min.z && z <= max.z && y >= max.y-0.05);
      if (steel && !this.impacts.some(i => i.kind === 'wall' && i.shotId === b.shotId)) this.play('metalHit');
      this.impact('wall',b.shotId,b.end);
    });
    for (let i=this.contacts.length-1; i>=0; i--) {
      const hit = this.contacts[i];
      if (tick < hit.contactTick!) continue;
      this.contacts.splice(i,1);
      this.impact('can',hit.shotId,hit.point,hit.canId);
      this.play('canHit');
    }
    this.tools.update(tick,dt,reduced,d => {
      this.impact(d.kind,d.shotId,d.end,d.canId);
      if (d.canId !== null) this.play('canHit');
      else if (d.trayId !== null) this.play('metalHit');
    }, (cue,d) => {
      this.play(cue);
      if (cue === 'hookRip') this.impact(cue,d.shotId,d.body.position,d.canId);
    });
    this.rounds.submit();
    this.fire.update(dt);
  }
}
