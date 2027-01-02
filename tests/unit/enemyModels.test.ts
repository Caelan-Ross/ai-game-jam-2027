import * as T from 'three';
import { describe, expect, it, vi } from 'vitest';
import { enemyAnatomy } from '../../src/sim/enemies/anatomy';
import { EnemySim } from '../../src/sim/enemies/enemySim';
import { poseColliders } from '../../src/sim/enemies/targeting';
import { ROLES, type Behavior, type EnemyFrame, type EnemyPose, type Role, type Strike } from '../../src/sim/enemies/types';
import { COVER } from '../../src/sim/range/annexGeometry';
import { EnemyRenderer } from '../../src/render/enemies';
import { axle } from '../../src/render/enemies/hardware';
import { Motion } from '../../src/render/enemies/motion';
import { buildFreightCover } from '../../src/render/yard/combatAnnex';
import { Steelwork } from '../../src/render/yard/steelwork';

const attacks: Record<Role,Strike> = {
  reel_hand:'hook', bell_runner:'bell', pipe_captain:'pole', sweeper:'lance', fan_gunner:'fan',
  flame_captain:'lance', brakeman:'punch', surveyor:'survey', rail_captain:'hammer',
};
const forward = new T.Vector3(0,0,1), y = new T.Vector3(0,1,0);

function pose(role: Role, yaw = 0, crouch = 0): EnemyPose {
  const i = ROLES.indexOf(role), a = enemyAnatomy(role);
  const position = new T.Vector3(i*3,2.35,0);
  const world = (point: typeof a.head) => new T.Vector3().copy(point).applyAxisAngle(y,yaw)
    .add(position).addScaledVector(y,-crouch);
  return {
    id:i+1, role, rig:a.rig, faction:i < 3 ? 'Pipe' : i < 6 ? 'Flame' : 'Rail', parts:[],
    yaw, position, previousPosition:position.clone(), crouch, head:world(a.head), weak:world(a.weak),
    weakRadius:a.weakRadius, state:'idle', stateSince:0, stateUntil:60, guard:false, guardBroken:false,
    targetId:0, lastSeen:null, memoryUntil:0, coverId:null, hp:10, maxHp:10, aim:world({x:0,y:1.5,z:8}),
    strike:attacks[role], cycle:0, markedUntil:0, flashUntil:0, statuses:{},
  };
}

function fixture(roles: readonly Role[]) {
  const group = new T.Group(), crew = new EnemyRenderer(group);
  const camera = new T.PerspectiveCamera(82,16/9);
  camera.position.set(12,3,1);
  const frame: EnemyFrame = { tick:31, enemies:roles.map(r => pose(r)), projectiles:[], guides:[], cues:[], mirror:null };
  const body = (e: EnemyPose) => crew.anchor(e.id)!.getObjectByName('armour') as T.SkinnedMesh;
  const update = (alpha = 1) => crew.update(frame,alpha,camera);
  update();
  return {group,crew,camera,frame,body,update};
}

function headExtent(mesh: T.SkinnedMesh) {
  const {position,skinIndex} = mesh.geometry.attributes;
  const head = mesh.skeleton.bones.findIndex(b => b.name === 'head');
  const box = new T.Box3(), p = new T.Vector3();
  for (let i = 0; i < position.count; i++) {
    if (skinIndex.getX(i) === head) box.expandByPoint(p.fromBufferAttribute(position,i));
  }
  return [...box.min.toArray(),...box.max.toArray()].map(n => Math.round(n*1000));
}

it('keeps the six freight lids at the collision height without overlapping coplanar plates', () => {
  for (const [index,box] of COVER.entries()) {
    const yard = new Steelwork();
    buildFreightCover(yard,{ contact: () => {} },box,index);
    const geometry = yard.finishGeometry(), { position,normal } = geometry.attributes;
    const faces: T.Triangle[] = [], point = new T.Vector3();
    for (let i = 0; i < position.count; i += 3) {
      if (normal.getY(i) < 0.9999 || position.getY(i) < box.max.y-0.06) continue;
      faces.push(new T.Triangle().setFromAttributeAndIndices(position,i,i+1,i+2));
    }
    expect(Math.max(...faces.map(t => t.a.y)),box.id).toBeCloseTo(box.max.y,5);
    for (const face of faces) {
      face.getMidpoint(point);
      const layers = faces.filter(t => Math.abs(t.a.y-point.y)<1e-5 && t.containsPoint(point));
      expect(layers.length,box.id+' lid at '+point.toArray().join(',')).toBe(1);
    }
    geometry.dispose();
  }
});

describe('enemy hardware and poses', () => {
  const ballast = COVER.find(box => box.id === 'ballast')!;
  const solid = new T.Box3(new T.Vector3().copy(ballast.min),new T.Vector3().copy(ballast.max));

  it('keeps the barrel and gun-mounted weak point seated when the muzzle folds along cover', () => {
    const {crew,frame,body,update} = fixture(['reel_hand','fan_gunner','bell_runner','surveyor']);
    const point = new T.Vector3();
    for (const e of frame.enemies) {
      e.position = {x:26.6,y:0,z:ballast.min.z-0.49};
      e.previousPosition = {...e.position};
      poseColliders(e,frame.tick);
    }
    update();
    for (const e of frame.enemies) {
      const mesh = body(e), { position,skinIndex } = mesh.geometry.attributes;
      const gun = mesh.skeleton.bones.findIndex(b => b.name === 'weapon');
      const pin = new T.Vector3(...axle[e.role]!).applyMatrix4(mesh.skeleton.bones[gun].matrixWorld);
      expect(pin.distanceTo(e.weak),e.role).toBeLessThan(1e-6);
      let clearance = Infinity;
      for (let i = 0; i < position.count; i++) {
        if (skinIndex.getX(i) !== gun) continue;
        point.fromBufferAttribute(position,i).applyMatrix4(mesh.skeleton.bones[gun].matrixWorld);
        clearance = Math.min(clearance,solid.distanceToPoint(point));
      }
      expect(clearance,e.role).toBeGreaterThan(0.02);
      expect(clearance,e.role).toBeLessThan(0.5);
    }
    crew.dispose();
  });

  it('clears the crate through a live Brakeman peek, shot, crouch and full reload', () => {
    const sim = new EnemySim(), motion = new Motion('brakeman');
    const at = (x: number,z: number) => ({x,y:0,z});
    sim.spawn('brakeman',at(27.5,-6.3));
    let position = at(32,3.6), clearance = Infinity, error = 0, reloadTicks = 0;
    const seen = new Set<Behavior>();
    const palm = new T.Vector3(), grip = new T.Vector3(), batch = new T.Vector3();
    // Same walk around ballast as the inspection camera. No forced AI states.
    for (let tick = 1; tick <= 214; tick++) {
      if (tick === 56) position = at(23.35,-5.54);
      if (tick === 61) position = at(25.96,-2.16);
      if (tick === 152) position = at(23.63,-5.479);
      const [e] = sim.step({tick,mode:'hostile',position,eye:{...position,y:1.65},yaw:0,pitch:0,
        guarding:false,settledTicks:0,ads:null}).enemies;
      if (e.coverId !== 'ballast') continue;
      if (e.state === 'reload' && e.crouch > 0) reloadTicks++;
      seen.add(e.state);
      for (const alpha of [0,0.5,1]) {
        motion.update(e,tick,alpha);
        clearance = Math.min(clearance,solid.distanceToPoint(motion.tip));
        const { handL,handR,weapon,feed } = motion.bones;
        grip.set(0,-0.147,-0.089).applyMatrix4(weapon.matrixWorld);
        error = Math.max(error,handL.getWorldPosition(palm).distanceTo(grip));
        grip.set(0.083,-0.108,-0.024);
        if (e.state === 'reload') {
          const t = (tick+alpha-e.stateSince)/(e.stateUntil-e.stateSince);
          grip.lerp(batch.set(0.089,-0.108,0).add(feed.position),Math.sin(Math.PI*t));
        }
        error = Math.max(error,handR.getWorldPosition(palm).distanceTo(grip.applyMatrix4(weapon.matrixWorld)));
      }
    }
    expect([...seen]).toEqual(['advance','take_cover','telegraph','attack','recover','reload']);
    expect(reloadTicks).toBe(64);
    expect(clearance).toBeGreaterThan(0.1);
    expect(error).toBeLessThan(1e-6);
    motion.skeleton.dispose();
  });

  it('keeps harpoon attachments on the joint that was struck through a cover crouch', () => {
    const { crew,frame,update } = fixture(['sweeper']);
    const actor = frame.enemies[0];
    const chest = crew.attachment(actor.id,'body')!;
    const point = new T.Vector3(0,0.05,0.16);
    const before = chest.localToWorld(point.clone());
    frame.tick += 12;
    frame.enemies[0] = { ...pose('sweeper',0,0.86), state:'take_cover' };
    update();
    expect(crew.attachment(actor.id,'body')).toBe(chest);
    expect(chest.localToWorld(point.clone()).y).toBeLessThan(before.y-0.6);
    for (const zone of ['weak','head','guard'] as const) expect(crew.attachment(actor.id,zone)?.name).toBe(zone);
    crew.dispose();
  });

  it('submits one skin per actor and preserves all nine helmet profiles across the distance switch', () => {
    const {group,crew,camera,frame,body,update} = fixture(ROLES);
    const heads = new Map<Role,number[]>();
    expect(frame.enemies.filter(e => body(e).geometry.name.endsWith('-close'))).toHaveLength(3);
    for (const e of frame.enemies) {
      camera.position.x = e.position.x;
      update();
      const mesh = body(e);
      expect(mesh.geometry.name).toBe(e.role+'-close');
      expect(mesh.geometry.attributes.position.count/3).toBeLessThan(36000);
      expect(mesh.castShadow).toBe(false);
      expect(mesh.receiveShadow).toBe(true);
      expect(mesh.material).toBe(body(frame.enemies[0]).material);
      heads.set(e.role,headExtent(mesh));

      // A bright rendered hex, not just its pivot, must be the first surface
      // at the exposed hit point when viewed straight down the firing lane.
      const eye = new T.Vector3().copy(e.weak).addScaledVector(forward,5);
      const ray = new T.Raycaster(eye,forward.clone().negate());
      const front = ray.intersectObject(mesh,false)[0];
      const joint = mesh.geometry.attributes.skinIndex.getX(front.face!.a);
      expect.soft(['pin','weak'],e.role).toContain(mesh.skeleton.bones[joint].name);
      expect(front.point.distanceTo(e.weak)).toBeLessThan(e.weakRadius);
    }
    expect(new Set([...heads.values()].map(h => h.join(','))).size).toBe(9);
    camera.position.z = 27;
    update();
    for (const e of frame.enemies) {
      expect(body(e).geometry.name).toBe(e.role+'-distant');
      const near = heads.get(e.role)!;
      const delta = headExtent(body(e)).map((v,i) => Math.abs(v-near[i]));
      expect.soft(Math.max(...delta),e.role).toBeLessThan(15);
    }
    const skin = body(frame.enemies[0]);
    const release = vi.spyOn(skin.skeleton,'dispose');
    const free = vi.spyOn(skin.geometry,'dispose');
    frame.enemies = [];
    update();
    expect(release).toHaveBeenCalledTimes(1);
    expect(crew.anchor(1)).toBeUndefined();
    crew.dispose();
    expect(free).toHaveBeenCalledTimes(1);
    expect(group.children).toHaveLength(0);
  });

  it.each(ROLES)('%s keeps the animated targets registered through every live state', role => {
    const e = pose(role,-1.13,role.endsWith('_captain') ? 1.1 : 0.86), m = new Motion(role), b = m.bones;
    if (role === 'brakeman') e.weak.y += e.crouch;
    e.previousPosition.z -= 0.04;
    const states: Behavior[] = ['idle','patrol','investigate','alert','advance','take_cover','flank',
      'telegraph','attack','recover','reload','stagger','pinned','reeled','shoved'];
    for (const state of states) {
      e.state = state;
      m.update(e,31,0.5);
      expect(m.root.position.z).toBeCloseTo(-0.02);
      expect(m.root.rotation.y).toBe(e.yaw);
      for (const joint of [b.head,b.weak]) {
        const expected = new T.Vector3().copy(joint === b.head ? e.head : e.weak);
        expected.z -= 0.02;
        expect(joint.getWorldPosition(new T.Vector3()).distanceTo(expected)).toBeLessThan(1e-6);
      }
      expect(m.skeleton.bones.every(j => j.matrixWorld.elements.every(Number.isFinite))).toBe(true);
      expect(b.weapon.position.x).toBeLessThan(0);
      expect(b.pelvis.position.y).toBeGreaterThan(0.21);
      expect(Math.max(b.cuffL.scale.y,b.cuffR.scale.y)*0.4).toBeLessThan(m.size.forearm+0.002);
      if (state === 'reload') expect(b.weapon.rotation.z).toBeLessThan(-0.3);
    }
    e.state = 'dead';
    m.update(e,40,0);
    expect(b.head.getWorldPosition(new T.Vector3()).y-e.position.y).toBeLessThan(0.53);
    expect(b.weapon.scale.x).toBeLessThan(0.01);
    m.skeleton.dispose();
  });

  it('fits the moving captain hardware to the wind-up and release clocks', () => {
    const pipe = new Motion('pipe_captain'), flame = new Motion('flame_captain'), rail = new Motion('rail_captain');
    for (const m of [pipe,flame,rail]) {
      const e = pose(m.role);
      e.state = 'telegraph';
      e.guard = true;
      m.update(e,56,0);
      const high = m.bones.guard.position.y;
      const travel = m.bones.action.position.z, bell = m.bones.weapon.position.y;
      e.guardBroken = true;
      e.cycle = 2;
      if (m === rail) e.coverId = 'ballast';
      if (m === pipe) e.strike = 'barb';
      if (m === flame) e.strike = 'choke';
      m.update(e,57,0);
      expect(m.bones.guard.position.y).toBeLessThan(high-0.2);
      if (m === pipe) expect(m.bones.action.position.z).toBeLessThan(travel-0.5);
      if (m === flame) expect(m.bones.weapon.position.y).toBeGreaterThan(bell+0.2);
      if (m === rail) {
        expect(m.bones.lever.rotation.z).toBeGreaterThan(1.5);
        expect(m.bones.spade.rotation.x).toBeGreaterThan(1);
      }
      m.skeleton.dispose();
    }
  });

  it('drives all three ram strokes, with the kick absorbed only when anchored', () => {
    const m = new Motion('rail_captain'), e = pose(m.role);
    e.state = 'attack';
    e.stateUntil = 88;
    for (const tick of [0,40,80]) {
      m.update(e,tick,0);
      expect(m.bones.action.position.z).toBeLessThan(-0.13);
      expect(m.bones.weapon.rotation.x).toBeLessThan(-0.35);
      if (tick < 80) {
        m.update(e,tick+13,0);
        expect(m.bones.action.position.z).toBeCloseTo(0);
      }
    }
    e.cycle = 2;
    e.coverId = 'ballast';
    m.update(e,40,0);
    expect(Math.abs(m.bones.weapon.rotation.x)).toBeLessThan(0.1);
    expect(m.bones.action.position.z).toBeLessThan(-0.13);
    m.skeleton.dispose();
  });

  it.each(['bell_runner','rail_captain'] as const)('plants the %s boots across walk and run loops', role => {
    for (const speed of [1.5,4.2]) {
      const e = pose(role), m = new Motion(role);
      const boots = [m.bones.bootL,m.bones.bootR];
      const prior = boots.map(() => new T.Vector3());
      const last = m.skeleton.bones.map(() => new T.Quaternion());
      let maxSlip = 0, maxTurn = 0, samples = 0;
      e.state = 'advance';
      for (let tick = 0; tick < 150; tick++) {
        e.previousPosition.z = (tick-1)*speed/60;
        e.position.z = tick*speed/60;
        const a = enemyAnatomy(role);
        e.weak.z = e.position.z+a.weak.z;
        e.head.z = e.position.z+a.head.z;
        m.update(e,tick,1);
        boots.forEach((boot,i) => {
          const at = boot.getWorldPosition(new T.Vector3());
          if (tick && at.y < 2.45001 && prior[i].y < 2.45001) {
            maxSlip = Math.max(maxSlip,at.distanceTo(prior[i]));
            samples++;
          }
          prior[i].copy(at);
        });
        m.skeleton.bones.forEach((bone,i) => {
          if (tick) maxTurn = Math.max(maxTurn,bone.quaternion.angleTo(last[i]));
          last[i].copy(bone.quaternion);
        });
      }
      expect(samples).toBeGreaterThan(100);
      expect(maxSlip).toBeLessThan(0.001);
      expect(maxTurn).toBeLessThan(0.36);
      m.skeleton.dispose();
    }
  });

  it('shares geometry and expires hit, mark and projectile feedback independently', () => {
    const {group,crew,frame,body,update} = fixture(['sweeper']);
    const e = frame.enemies[0], mesh = body(e);
    const mark = crew.anchor(e.id)!.getObjectByName('wire-cage') as T.SkinnedMesh<T.BufferGeometry,T.MeshBasicMaterial>;
    const normal = mesh.material;
    frame.enemies.push({...e,id:87});
    e.flashUntil = 33;
    e.markedUntil = 48;
    frame.projectiles.push({id:1,actor:e.id,strike:'survey',origin:e.head,
      position:{x:0,y:4,z:4},previousPosition:{x:0,y:4,z:2}});
    update(0.5);
    expect(body(frame.enemies[1]).geometry).toBe(mesh.geometry);
    expect(mark.visible).toBe(true);
    expect(mark.material.depthTest).toBe(false);
    expect(mesh.material).not.toBe(normal);
    const streaks = group.getObjectByName('enemy-streaks') as T.InstancedMesh;
    const matrix = new T.Matrix4();
    streaks.getMatrixAt(0,matrix);
    expect(matrix.elements[14]).toBeCloseTo(3-1.7/2);
    frame.tick = 33;
    frame.projectiles = [];
    update();
    expect(mesh.material).toBe(normal);
    expect(mark.visible).toBe(true);
    expect(streaks.count).toEqual(0);
    frame.tick = 48;
    update();
    expect(mark.visible).toBe(false);
    crew.dispose();
  });
});
