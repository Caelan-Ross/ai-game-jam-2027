import * as T from 'three';
import { describe, expect, it } from 'vitest';
import { EYE_HEIGHT, FIXED_DT, GameSim, type SimInput } from '../../src/sim';
import { launch } from '../../src/render/ballistics';
import { FxRenderer } from '../../src/render/fxRenderer';
import { RangeScene } from '../../src/render/rangeScene';
import { ViewmodelRenderer } from '../../src/render/viewmodelRenderer';

const pitch = Math.atan2(1.09-EYE_HEIGHT,8);

function fixture() {
  const sim = new GameSim({reducedShake:true});
  const world = new RangeScene('10x'), gun = new ViewmodelRenderer('10x');
  const camera = new T.PerspectiveCamera(82,16/9,0.025,80);
  const sounds: string[] = [];
  const fx = new FxRenderer(world,gun,camera,id => sounds.push(id));
  world.scene.updateMatrixWorld();
  const frame = (input: SimInput = {}, ticks = 1) => {
    const effects = Array.from({length:ticks}, (_,i) => {
      const { events } = sim.step(i ? {} : input);
      return { events, eye:new T.Vector3().copy(sim.getSnapshot().player.eye) };
    });
    const s = sim.getSnapshot();
    camera.position.copy(s.player.eye);
    camera.rotation.set(s.player.pitch,s.player.yaw,0,'YXZ');
    world.update(s.range,0,s.tick);
    gun.update(s,camera.aspect,FIXED_DT*ticks);
    fx.update(FIXED_DT*ticks,s.tick,s.reducedShake,effects);
    return fx.snapshot();
  };
  const run = (ticks: number) => {
    for (let i=1;i<ticks;i++) frame();
    return frame();
  };
  const dispose = () => { world.dispose(); gun.dispose(); };
  return { sim, world, gun, camera, frame, run, sounds, dispose };
}

describe('physical range projectiles', () => {
  it('prepares all five effect batches on load without drawing a round or retaining an idle submission', () => {
    const { world,frame,dispose } = fixture();
    const batches = ['bullet-jackets','bullet-wakes','spent-brass','combustion-gas','combustion-sparks']
      .map(name => world.scene.getObjectByName(name) as T.InstancedMesh);
    expect(frame().active).toBe(false);
    for (const batch of batches) expect(batch).toMatchObject({ visible:true, count:0 });
    frame();
    for (const batch of batches) expect(batch.visible).toBe(false);
    dispose();
  });

  it('feeds a growing cone and drifting embers from the mounted nozzle, then clears both batches', () => {
    const { sim,world,gun,frame,run,dispose } = fixture();
    sim.reducedShake = false;
    expect(sim.equipFieldPart('rifle',7,'flame_lance').ok).toBe(true);
    run(18);
    const pulse = frame({ altHeld:true, altPressed:true }).bursts.find(b => b.kind === 'flameCone')!;
    const tip = gun.assembly.parts.get(7)!.root.getObjectByName('launch-tip')!;
    const projected = tip.getWorldPosition(new T.Vector3()).project(gun.camera);
    expect(pulse.startNdc[0]).toBeCloseTo(projected.x,8);
    expect(pulse.startNdc[1]).toBeCloseTo(projected.y,8);
    const gas = world.scene.getObjectByName('combustion-gas') as T.InstancedMesh;
    const embers = world.scene.getObjectByName('combustion-sparks') as T.InstancedMesh;
    const locations = (mesh: T.InstancedMesh) => Array.from({ length:mesh.count }, (_,i) => {
      const matrix = new T.Matrix4();
      mesh.getMatrixAt(i,matrix);
      return new T.Vector3().setFromMatrixPosition(matrix);
    });
    const nozzle = new T.Vector3(...pulse.start);
    const cloud = locations(gas), sparks = locations(embers);
    expect(Math.min(...cloud.map(p => p.distanceTo(nozzle)))).toBeLessThan(1e-5);
    expect(sparks.length).toBeGreaterThan(5);
    expect(sparks.every(p => p.distanceTo(nozzle)<0.3)).toBe(true);
    const span = (points: T.Vector3[]) => new T.Box3().setFromPoints(points).getSize(new T.Vector3());
    run(5);
    const expanded = span(locations(gas));
    expect(expanded.x).toBeGreaterThan(span(cloud).x);
    expect(expanded.z).toBeGreaterThan(span(cloud).z);
    expect(locations(embers)[0].distanceTo(sparks[0])).toBeGreaterThan(0.15);
    run(26);
    expect(gas.visible || embers.visible).toBe(false);
    dispose();
  });

  it('holds the can, sparks and clank until the exact frame the flying jacket arrives', () => {
    const { sim,frame,sounds,dispose } = fixture();
    const start = frame({lookPitch:pitch,primaryPressed:true});
    const slug = start.bullets[0];
    const ticks = Math.round(slug.duration/FIXED_DT);
    const can = () => sim.getSnapshot().range.cans[2];
    const before = can().position;
    expect(can().contactTick).toBe(sim.ticks+ticks);
    expect(start.impacts).toHaveLength(0);
    for (let t=1;t<ticks;t++) {
      const next = frame();
      expect(next.bullets).toHaveLength(1);
      expect(next.impacts).toHaveLength(0);
      expect(can().position).toEqual(before);
      expect(sounds).toEqual([]);
    }
    const contact = frame();
    expect(contact.bullets).toHaveLength(0);
    expect(contact.impacts).toMatchObject([{kind:'can',position:slug.end,shotId:slug.shotId,canId:2}]);
    expect(can().position.y).toBeGreaterThan(before.y);
    expect(sounds).toEqual(['canHit']);
    dispose();
  });

  it('cancels delayed contact feedback if the lane is reset before the round arrives', () => {
    const { frame,run,sounds,dispose } = fixture();
    frame({lookPitch:pitch,primaryPressed:true});
    expect(frame({resetRange:true}).bullets).toHaveLength(0);
    expect(run(16).impacts).toHaveLength(0);
    expect(sounds).toEqual([]);
    dispose();
  });

  it('resolves a close shot once when six simulation ticks share one rendered frame', () => {
    const { sim,frame,sounds,dispose } = fixture();
    sim.jumpToState('spear-line');
    const contact = frame({ lookPitch:Math.atan2(1.09-EYE_HEIGHT,3.5), primaryPressed:true },6);
    expect(contact.impacts).toMatchObject([{kind:'can',canId:2}]);
    expect(contact.bullets).toHaveLength(0);
    expect(sounds).toEqual(['canHit']);
    expect(frame().impacts).toHaveLength(1);
    dispose();
  });

  it.each([[82,60],[82/3,42],[49,51]])('preserves the socket pixel through %d° and %d° lenses', (fov,view) => {
    const camera = new T.PerspectiveCamera(fov,16/9,0.025,80);
    camera.position.set(-2,1.7,-4);
    camera.rotation.set(-0.15,1.2,0.05,'YXZ');
    camera.updateMatrixWorld();
    const gun = new T.PerspectiveCamera(view,16/9,0.012,6);
    const node = new T.Object3D();
    node.position.set(-0.13,-0.3,-1.8);
    node.updateMatrixWorld();
    const shot = launch(node,gun,camera);
    expect(shot.startNdc[0]).toBeCloseTo(shot.originNdc[0],12);
    expect(shot.startNdc[1]).toBeCloseTo(shot.originNdc[1],12);
    expect(shot.start.applyMatrix4(camera.matrixWorldInverse).z).toBeCloseTo(
      node.position.z*camera.projectionMatrix.elements[5]/gun.projectionMatrix.elements[5],10);
  });

  it('splits the volley into five distinct jackets with just one rising, spinning, bouncing case', () => {
    const {sim,frame,run,sounds,dispose} = fixture();
    sim.jumpToState('at-vise');
    sim.dockVise();
    sim.equipBenchPart('rifle',2,'split_chute');
    sim.jumpToState('firing-line');
    const first = frame({lookPitch:pitch,primaryPressed:true});
    expect(first.bullets).toHaveLength(5);
    expect(new Set(first.bullets.map(b => b.end[0])).size).toBe(5);
    expect(first.cases).toHaveLength(0);
    expect(run(2).bullets.every(b => b.age > 0 && b.trail[1][2] < b.trail[0][2])).toBe(true);
    expect(run(19).cases).toHaveLength(0);
    const rear = frame();
    expect(rear.cases).toHaveLength(1);
    const next = run(2);
    expect(next.cases[0].rotation).not.toEqual(rear.cases[0].rotation);
    expect(next.cases[0].position[0]).toBeGreaterThan(rear.cases[0].start[0]);
    expect(next.cases[0].position[1]).toBeGreaterThan(rear.cases[0].start[1]);
    expect(run(44).cases[0].bounces).toBeGreaterThan(0);
    expect(run(55).active).toBe(false);
    expect(sounds).toEqual([...Array(5).fill('canHit'),'brassClink']);
    frame({switchTo:'revolver'});
    run(21);
    const sidearm = frame({primaryPressed:true});
    expect(sidearm.bullets).toHaveLength(1);
    expect(sidearm.cases).toHaveLength(0);
    expect(sidearm.ejected).toBe(1);
    dispose();
  });

  it('catches the rear stop once across skipped frames and never ejects through another gun', () => {
    const { frame,run,dispose } = fixture();
    frame({ primaryPressed:true });
    expect(run(19).ejected).toBe(0);
    expect(frame({ lookYaw:0.4 },6).ejected).toBe(1);
    expect(run(29).ejected).toBe(1);
    frame({ primaryPressed:true });
    frame({ switchTo:'revolver' });
    expect(run(24).ejected).toBe(1);
    frame({ switchTo:'rifle' });
    expect(run(30).ejected).toBe(1);
    dispose();
  });

  it('delays the impulse to contact, carries the shaft with the can across refits, and clears on reset', () => {
    const {sim,world,gun,frame,run,sounds,dispose} = fixture();
    const dart = frame({lookPitch:pitch,altPressed:true}).tools[0];
    expect(dart).toMatchObject({kind:'impale',phase:'flight',canId:2});
    expect(dart.position).toEqual(dart.start);
    const source = gun.assembly.parts.get(7)!.root.getObjectByName('loaded-projectile')!;
    const shaft = world.scene.children.find(child => child.name === 'impale')!;
    const mesh = (group: T.Object3D) => group.children.find(n => n instanceof T.Mesh) as T.Mesh;
    expect(mesh(shaft).geometry).not.toBe(mesh(source).geometry);
    expect(mesh(shaft).material).not.toBe(mesh(source).material);
    sim.equipFieldPart('rifle',7,'flame_lance');
    const flight = run(Math.round(dart.duration/FIXED_DT)-1);
    expect(flight.tools[0].latched).toBe(false);
    expect(sim.getSnapshot().range.cans[2].position.z).toBe(-8);
    expect(sounds).toEqual([]);
    const hit = frame().tools[0];
    expect(hit.latched).toBe(true);
    expect(sounds).toEqual(['canHit']);
    const anchor = world.canAnchors[2];
    const offset = anchor.worldToLocal(shaft.position.clone());
    const spinning = run(9).tools[0];
    expect(spinning.rotation).not.toEqual(hit.rotation);
    expect(anchor.worldToLocal(shaft.position.clone()).distanceTo(offset)).toBeLessThan(1e-8);
    run(70);
    expect(shaft.localToWorld(new T.Vector3(0,0,0.7)).y).toBeGreaterThan(0.4);
    expect(frame({resetRange:true}).tools).toEqual([]);
    dispose();
  });

  it('pays out a taut cable between real anchors and reels the hooked can exactly six metres', () => {
    const {sim,gun,frame,run,dispose} = fixture();
    sim.equipFieldPart('rifle',7,'tow_hook');
    run(18);
    frame({lookPitch:pitch,altPressed:true});
    const flying = run(6);
    const guide = gun.assembly.parts.get(7)!.root.getObjectByName('cable-guide')!;
    const point = guide.getWorldPosition(new T.Vector3()).project(gun.camera);
    expect(flying.cable!.guideNdc[0]).toBeCloseTo(point.x,10);
    expect(flying.cable!.guideNdc[1]).toBeCloseTo(point.y,10);
    expect(flying.cable!.length).toBeCloseTo(new T.Vector3(...flying.cable!.start)
      .distanceTo(new T.Vector3(...flying.cable!.end)),9);
    const contact = run(15);
    expect(contact.tools[0].latched).toBe(true);
    expect(contact.cable!.length).toBeGreaterThan(flying.cable!.length);
    expect(run(18).cable!.length).toBeLessThan(contact.cable!.length);
    const tug = run(31);
    expect(tug.tools[0]).toMatchObject({ phase:'tug', latched:true });
    expect(tug.cable!.links).toBeGreaterThan(1);
    expect(run(8).impacts.at(-1)).toMatchObject({kind:'hookRip',canId:2});
    expect(run(102)).toMatchObject({tools:[], cable:null, rustFlakes:0});
    expect(sim.getSnapshot().range.cans[2].position.z).toBeCloseTo(-2,8);
    dispose();
  });

  it('embeds in the backstop but leaves no shaft floating at maximum range in open air', () => {
    const {sim,frame,run,dispose} = fixture();
    frame({altPressed:true});
    const wall = run(40).tools[0];
    expect(wall).toMatchObject({latched:true,canId:null});
    expect(wall.end[2]).toBeCloseTo(-13.8645,3);
    sim.resetAll();
    frame({resetRange:true,altPressed:true,lookPitch:1.3});
    expect(run(40).tools).toEqual([]);
    dispose();
  });

  it('anchors the hook on fixed steel, then reels it free without dragging a nearby pickup or scoring', () => {
    const { sim, frame, run, dispose } = fixture();
    sim.equipFieldPart('rifle',7,'tow_hook');
    run(18);
    const { trays, pickups } = sim.getSnapshot().range;
    const shot = frame({ altPressed:true }).tools[0];
    expect(shot).toMatchObject({ kind:'pull', phase:'flight', canId:null, trayId:null });
    const strike = run(Math.round(shot.duration / FIXED_DT));
    expect(strike.tools[0].phase).toBe('latched');
    expect(strike.tools[0].end[2]).toBeCloseTo(-13.8645,3);
    expect(run(8).tools[0].position).toEqual(strike.tools[0].position);
    const returnStroke = run(78-8-Math.round(shot.duration/FIXED_DT));
    expect(returnStroke.tools[0].phase).toBe('reeling');
    expect(returnStroke.cable!.length).toBeLessThan(strike.cable!.length);
    expect(run(101).tools[0].phase).toBe('reeling');
    expect(frame()).toMatchObject({ tools:[], cable:null });
    expect(sim.getSnapshot().range).toMatchObject({ trays, pickups, totalHits:0, knockedCount:0 });
    dispose();
  });

  it('loads real interlocked links, tears once under tension and docks on the live guide after aiming', () => {
    const { sim,gun,frame,run,sounds,world,camera,dispose } = fixture();
    sim.reducedShake = false;
    sim.equipFieldPart('rifle',7,'tow_hook');
    run(18);
    const tool = gun.assembly.parts.get(7)!.root;
    const drum = tool.getObjectByName('cable-reel')!;
    const loaded = tool.getObjectByName('loaded-projectile')!;
    const links = world.scene.getObjectByName('tow-links') as T.InstancedMesh;
    const matrix = (i:number) => {
      const m = new T.Matrix4();
      links.getMatrixAt(i,m);
      return m;
    };
    frame({altPressed:true});
    const held = run(59);
    expect(sounds).toEqual([]);
    expect(held.cable!.links).toBe(links.count);
    expect(links.count).toBeGreaterThan(100);
    expect(new T.Vector3().setFromMatrixColumn(matrix(0),2)
      .dot(new T.Vector3().setFromMatrixColumn(matrix(1),2))).toBeCloseTo(0,6);
    expect(matrix(1).elements[13]-matrix(0).elements[13]).toBeCloseTo(0.096,5);
    const payout = drum.rotation.z;
    expect(payout).toBeGreaterThan(2*Math.PI);
    const loadedTurn = new T.Quaternion(...held.tools[0].rotation);
    let wave = 0, rocking = 0, rattle = 0;
    for (let tick=60;tick<78;tick++) {
      const t = frame();
      expect(t.tools[0].phase).toBe('tug');
      expect(t.rustFlakes).toBe(0);
      wave = Math.max(wave,Math.abs(matrix(Math.round(links.count/4)).elements[12]));
      rocking = Math.max(rocking,loadedTurn.angleTo(new T.Quaternion(...t.tools[0].rotation)));
      rattle = Math.max(rattle,Math.abs(tool.rotation.z));
    }
    expect(wave).toBeGreaterThan(0.035);
    expect(rocking).toBeGreaterThan(0.27);
    expect(rattle).toBeGreaterThan(0.04);
    expect(sounds).toEqual(['hookTug']);
    const rip = frame();
    expect(sounds).toEqual(['hookTug','hookRip']);
    expect(rip.impacts.at(-1)).toMatchObject({kind:'hookRip',shotId:held.tools[0].shotId});
    expect(rip.rustFlakes).toBeGreaterThan(20);
    expect((world.scene.getObjectByName('tow-sparks') as T.InstancedMesh).count).toBeGreaterThan(20);
    expect(tool.position.z).toBeGreaterThan(0.05);
    expect(sim.getSnapshot().weapon.recoil).toEqual({yaw:0,pitch:0});
    const spin = rip.tools[0].rotation;
    let length = rip.cable!.length;
    for (let tick=79;tick<=179;tick++) {
      const t = frame({ads:tick>=134,lookYaw:tick>=140 ? 0.005 : 0});
      expect(loaded.visible).toBe(false);
      if (t.cable) {
        expect(t.cable.length).toBeLessThan(length);
        length = t.cable.length;
      } else {
        expect(tick).toBeGreaterThan(174);
        expect(length).toBeLessThan(0.025);
      }
      expect(t.tools[0].rotation).not.toEqual(spin);
      if (tick === 133) expect(drum.rotation.z).toBeLessThan(payout*0.42);
    }
    expect(length).toBeLessThan(0.06);
    const anchor = tool.getObjectByName('launch-tip')!.getWorldPosition(new T.Vector3()).project(gun.camera);
    const hook = world.scene.children.find(obj => obj.name === 'pull')!;
    const landing = hook.position.clone().project(camera);
    expect(Math.hypot(landing.x-anchor.x,landing.y-anchor.y)).toBeLessThan(0.015);
    expect(frame({ads:true})).toMatchObject({tools:[], cable:null, rustFlakes:0});
    expect(loaded.visible).toBe(true);
    expect(drum.rotation.z).toBe(0);
    expect(sounds).toEqual(['hookTug','hookRip']);
    dispose();
  });

  it('does not tear out of open air or play a delayed rip after reset', () => {
    const {sim,frame,run,sounds,dispose} = fixture();
    sim.equipFieldPart('rifle',7,'tow_hook');
    run(18);
    frame({altPressed:true,lookPitch:1.3});
    expect(run(78).tools[0].phase).toBe('reeling');
    expect(run(102)).toMatchObject({tools:[], cable:null, rustFlakes:0});
    expect(sounds).toEqual([]);
    frame({altPressed:true,lookPitch:-1.3});
    frame({},62);
    expect(sounds).toEqual(['hookTug']);
    frame({resetRange:true});
    expect(run(34)).toMatchObject({tools:[],cable:null,rustFlakes:0});
    expect(sounds).toEqual(['hookTug']);
    dispose();
  });

  it('drags the hooked tray, each loose round and the pickup volume together without granting a hit', () => {
    const {sim,world,frame,run,sounds,dispose} = fixture();
    sim.equipFieldPart('rifle',7,'tow_hook');
    run(18);
    const original = sim.getSnapshot().range.trays;
    const tray = original[2];
    const matrix = new T.Matrix4();
    const position = (name: string, i: number) => {
      const batch = world.scene.getObjectByName(name) as T.InstancedMesh;
      batch.getMatrixAt(i,matrix);
      return new T.Vector3().setFromMatrixPosition(matrix);
    };
    const prop = () => position('pickup-carriers',2);
    const round = () => position('loose-cartridges',12);
    const start = prop(), offset = round().sub(start);
    const hook = frame({ altPressed:true, lookYaw:Math.atan2(-tray.x,-tray.z),
      lookPitch:Math.atan2(tray.y-EYE_HEIGHT,Math.hypot(tray.x,tray.z)) }).tools[0];
    expect(hook).toMatchObject({ kind:'pull', phase:'flight', canId:null, trayId:2 });
    const latched = run(Math.round(hook.duration/FIXED_DT));
    expect(prop()).toEqual(start);
    expect(latched.tools[0].latched).toBe(true);
    expect(sounds).toEqual(['metalHit']);
    const grip = new T.Vector3(...latched.tools[0].position).sub(start);
    const sliding = run(12);
    expect(prop().z).toBeGreaterThan(start.z+0.5);
    expect(sliding.cable!.length).toBeLessThan(latched.cable!.length);
    expect(new T.Vector3(...sliding.tools[0].position).sub(prop()).distanceTo(grip)).toBeLessThan(1e-5);
    expect(round().sub(prop()).distanceTo(offset)).toBeLessThan(1e-5);
    run(56);
    expect(prop().length()).toBeCloseTo(1.5,5);
    expect(sim.getSnapshot().range).toMatchObject({knockedCount:0, totalHits:0, pickups:[6,6,6,6,6,6]});
    expect(sim.getSnapshot().weapon.ammo.rifle.reserve).toBe(54);
    for (let i=0;i<22;i++) frame({moveZ:1});
    expect(sim.getSnapshot().range.pickups[2]).toBe(0);
    expect(sim.getSnapshot().weapon.ammo.rifle.reserve).toBe(60);
    frame({resetRange:true});
    expect(sim.getSnapshot().range.trays).toEqual(original);
    expect(prop()).toEqual(start);
    dispose();
  });
});
