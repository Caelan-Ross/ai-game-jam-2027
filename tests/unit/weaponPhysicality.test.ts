import * as T from 'three';
import { describe, expect, it, vi } from 'vitest';
import { RearMirror } from '../../src/render/rearMirror';
import { ViewmodelRenderer } from '../../src/render/viewmodelRenderer';
import { instrumentSnapshot } from '../../src/render/weapons/instrumentSnapshot';
import { firingTrauma, jamShock } from '../../src/render/weapons/recoil';
import { SightBlend, WeaponStride } from '../../src/render/weapons/stride';
import { DEG, FIXED_DT, GameSim, type Firearm, type SimInput } from '../../src/sim';

function weapon(arm: Firearm, action: string) {
  const sim = new GameSim(), view = new ViewmodelRenderer('10x');
  sim.jumpToState('at-vise');
  expect(sim.dockVise()).toBe(true);
  if (action !== sim.getSnapshot().weapon.plans[arm].partIds[0]) {
    expect(sim.equipBenchPart(arm,1,action).ok).toBe(true);
  }
  sim.undockVise();
  sim.jumpToState('firing-line');
  const tick = (input: SimInput = {}) => {
    const { events } = sim.step(input);
    const state = sim.getSnapshot();
    view.update(state,16/9,FIXED_DT);
    return { events, w: state.weapon, pose: view.getPose() };
  };
  tick({ switchTo: arm });
  for (let i=0; i<20; i++) tick();
  if (!sim.getSnapshot().weapon.ammo[arm].loaded) {
    const plan = sim.getSnapshot().weapon.plans[arm];
    tick({ reloadPressed:true });
    for (let i=0; i<plan.reloadTicks*plan.capacity/plan.roundsPerSeat+31; i++) tick();
  }
  return { sim, view, tick };
}

describe('10× carry and kick', () => {
  it.each(['rifle','revolver','spear'] as const)('separates %s walk, sprint and rest and respects reduced motion', arm => {
    const sim = new GameSim(), state = sim.getSnapshot();
    state.weapon.active = arm;
    const sway = new WeaponStride();
    const pose = (dt = 1) => {
      const root = new T.Group();
      sway.apply(root,state,dt);
      return root;
    };
    const still = pose();
    state.player.walkPhase = 1.23;
    state.player.velocity.z = -4.1;
    const walk = pose();
    expect(walk.position.distanceTo(still.position)).toBeGreaterThan(0.01);
    state.player.sprinting = true;
    const first = pose(FIXED_DT);
    const run = pose();
    expect(first.quaternion.angleTo(walk.quaternion)).toBeLessThan(0.16);
    expect(run.quaternion.angleTo(walk.quaternion)).toBeGreaterThan(0.25);
    expect(run.position.y).toBeLessThan(walk.position.y-0.045);
    expect(run.rotation.y * (arm === 'spear' ? -1 : 1)).toBeGreaterThan(0.24);
    if (arm === 'revolver') {
      state.weapon.cycleTicks = 5;
      expect(pose(0.1).rotation.y).toBeLessThan(0.05);
    }
    state.reducedShake = true;
    expect(pose().position.length()).toBe(0);
    expect(pose().quaternion.angleTo(still.quaternion)).toBe(0);
  });

  it('reverses a half-raised sight smoothly and completes a full stroke in 150 ms', () => {
    const aim = new SightBlend();
    expect(aim.update(true,0.075)).toBeCloseTo(0.5);
    const towardHip = aim.update(false,0.04);
    expect(towardHip).toBeGreaterThan(0);
    expect(towardHip).toBeLessThan(0.5);
    expect(aim.update(true,0.04)).toBeCloseTo(0.5);
    expect(aim.update(true,0.075)).toBe(1);
    expect(aim.update(false,0.15)).toBe(0);
  });

  it.each([
    ['rifle','bolt'], ['rifle','pile_driver'], ['rifle','ratchet'],
    ['revolver','gate_six'], ['revolver','fan_wheel'], ['revolver','slag_three'], ['revolver','flash_drum'],
  ] as const)('lets only the hydraulic press move the camera on a live %s %s shot', (arm,id) => {
    const { tick, view } = weapon(arm,id);
    const base = view.getPose();
    expect(base.yaw/DEG).toBeGreaterThan(4);
    expect(base.yaw/DEG).toBeLessThan(9);
    const { events, pose } = tick({primaryPressed:true});
    const shot = events.find(event => event.type === 'shot')!;
    expect(shot.partIds[0]).toBe(id);
    expect(pose.pitch-base.pitch).toBeGreaterThan(0.03);
    expect(pose.z-base.z).toBeGreaterThan(0.035);
    expect(firingTrauma(shot,false,false)).toBe(id === 'pile_driver' ? 0.74 : 0);
    expect(firingTrauma(shot,false,true)).toBe(id === 'pile_driver' ? 0.15 : 0);
    expect(firingTrauma(shot,true,false)).toBe(0);
    view.dispose();
  });

  it('arrests the ratchet on its last tooth while the housing oscillates and settles', () => {
    const { view, tick } = weapon('rifle','ratchet');
    const wheel = view.assembly.parts.get(1)!.root.getObjectByName('ratchet-wheel')!;
    const start = wheel.rotation.z;
    let frame = tick({ primaryPressed:true, primaryHeld:true });
    for (let i=0; !frame.w.jamTicks && i<45; i++) frame = tick({ primaryHeld:true });
    expect(frame.events.some(e => e.type === 'ratchetJam')).toBe(true);
    expect(jamShock(frame.w)).toBe(1);
    const stop = wheel.rotation.z;
    expect(stop-start).toBeGreaterThan(Math.PI);
    const shake = [wheel.rotation.y];
    for (let i=0; i<32; i++) {
      tick();
      expect(wheel.rotation.z).toBe(stop);
      shake.push(wheel.rotation.y);
    }
    expect(shake[0]-shake[2]).toBeGreaterThan(0.21);
    expect(shake[3]).toBeGreaterThan(shake[2]);
    expect(shake.at(-1)).toBeCloseTo(0.116,3);
    view.dispose();
  });

  it.each([1,4,13])('seats the brake between teeth even with %i ticks per frame', ticks => {
    const { sim,view } = weapon('rifle','ratchet');
    const frame = () => {
      view.update(sim.getSnapshot(),16/9,ticks*FIXED_DT);
      return instrumentSnapshot(view.assembly,view.camera)!;
    };
    const radius = (tooth: number[]) => Math.hypot(tooth[0],tooth[1]);
    const spring = view.assembly.parts.get(1)!.root.getObjectByName('brake-spring')!;
    const rest = frame();
    const length = spring.scale.z;
    expect(radius(rest.tooth!)).toBeGreaterThan(0.11);
    let moving = rest;
    for (let i=0; i<34; i++) {
      sim.step({ primaryHeld:true });
      if ((i+1)%ticks === 0 && i<33) {
        moving = frame();
        expect(radius(moving.tooth!)).toBeGreaterThan(0.11);
      }
    }
    const jam = frame();
    expect(jam.wheel).toBeGreaterThan(moving.wheel!);
    expect(jam.pawl).toBe(0);
    expect(spring.scale.z).toBeLessThan(length);
    for (let t=0; t<48; t++) {
      const { wheel, tooth } = frame();
      expect(wheel).toBe(jam.wheel);
      expect(radius(tooth!)).toBeGreaterThan(0.087);
      expect(radius(tooth!)).toBeLessThan(0.108);
      expect(Math.abs(tooth![2])).toBeLessThan(0.025);
      // Ten teeth at 36° intervals. A full seat lies at a half pitch.
      const pitch = Math.atan2(tooth![0],tooth![1])/(Math.PI/5);
      expect(Math.abs(pitch-Math.round(pitch))).toBeCloseTo(0.5,1);
      sim.step();
    }
    expect(frame().pawl).toBe(rest.pawl);
    expect(spring.scale.z).toBeCloseTo(length);
    view.dispose();
  });

  it('keeps the actual 45 mm ram inside the 46 mm bore throughout the full firing cycle', () => {
    const { view, tick } = weapon('rifle','pile_driver');
    const receiver = view.assembly.parts.get(1)!.root;
    const ram = receiver.getObjectByName('cheek-piston')!;
    const gland = receiver.getObjectByName('ram-gland')!.position;
    const rodMesh = ram.children.find(node => node instanceof T.Mesh) as T.Mesh;
    const vertices = rodMesh.geometry.attributes.position;
    let heel = Infinity, radius = 0;
    for (let i=0; i<vertices.count; i++) {
      const z = vertices.getZ(i);
      if (z > -0.24) continue;
      heel = Math.min(heel,z);
      radius = Math.max(radius,Math.hypot(vertices.getX(i),vertices.getY(i)));
    }
    expect(radius).toBeCloseTo(0.045,6);
    expect(heel).toBeCloseTo(-0.251,6);
    // Probe the actual inner wall by casting outwards from inside the open gland.
    const fixed = receiver.children.find(node => node instanceof T.Mesh) as T.Mesh;
    const bore = new T.Mesh(fixed.geometry,new T.MeshBasicMaterial({side:T.DoubleSide}));
    const ray = new T.Raycaster(new T.Vector3(gland.x,gland.y,gland.z-0.024),new T.Vector3(-1,0,0));
    expect(ray.intersectObject(bore,false)[0].distance).toBeCloseTo(0.046,5);
    bore.material.dispose();
    const home = ram.position.z;
    const stroke = tick({primaryPressed:true}).w.cycleTicks;
    let least = Infinity;
    for (let i=0; i<=stroke; i++) {
      const overlap = gland.z - ram.position.z - heel;
      least = Math.min(least,overlap);
      expect(overlap).toBeCloseTo(instrumentSnapshot(view.assembly,view.camera)!.engagement!,6);
      expect(ram.position.x).toBe(gland.x);
      expect(ram.position.y).toBe(gland.y);
      tick();
    }
    expect(least).toBeCloseTo(0.071,5);
    expect(ram.position.z).toBeCloseTo(home);
    view.dispose();
  });

  it('gives Slag Three a heavier impulse and slower return than the gate and fan cylinders', () => {
    const profile = (id: string) => {
      const { view, tick } = weapon('revolver',id);
      const initial = view.getPose();
      const peak = tick({primaryPressed:true}).pose;
      for (let i=0; i<4; i++) tick();
      const lifting = tick().pose.pitch-initial.pitch;
      view.dispose();
      return { lifting, back: peak.z-initial.z, rise: peak.pitch-initial.pitch };
    };
    const slug = profile('slag_three');
    for (const light of [profile('gate_six'), profile('fan_wheel')]) {
      expect(slug.back).toBeGreaterThan(light.back*1.75);
      expect(slug.rise).toBeGreaterThan(light.rise*1.75);
      expect(slug.lifting).toBeGreaterThan(light.lifting+0.16);
    }
  });
});

it('tracks the reflected eye at 30 Hz, keeps the bust out of the forward view and frees its glass', () => {
  const { view, sim, tick } = weapon('rifle','bolt');
  expect(sim.equipFieldPart('rifle',5,'widows_mirror').ok).toBe(true);
  for (let i=0;i<22;i++) tick();
  const eye = new T.PerspectiveCamera(82,16/9,0.025,80);
  eye.position.copy(sim.getSnapshot().player.eye);
  const scene = new T.Scene(), original = new T.WebGLRenderTarget();
  const mirror = new RearMirror(view.assembly.sight!.rearMirror!,scene,view.scene);
  const renderer = {
    getRenderTarget: () => original, setRenderTarget: vi.fn(), clear: vi.fn(), render: vi.fn(),
  };
  const render = () => mirror.render(renderer as unknown as T.WebGLRenderer,scene,eye,view.camera,FIXED_DT);
  for (let i=0; i<60; i++) render();
  expect(renderer.render).toHaveBeenCalledTimes(30);
  expect(renderer.setRenderTarget).toHaveBeenLastCalledWith(original);
  const hip = mirror.snapshot();
  expect(hip.direction[2]).toBeGreaterThan(0.4);
  mirror.bust.traverse(node => {
    if (node instanceof T.Mesh) {
      expect(eye.layers.test(node.layers)).toBe(false);
      expect(mirror.camera.layers.test(node.layers)).toBe(true);
    }
  });
  eye.rotation.y = 1.4;
  for (let i=0; i<12; i++) tick({ ads:true });
  render();
  const { incident, normal, direction, center } = mirror.snapshot();
  expect(new T.Vector3(...incident).reflect(new T.Vector3(...normal)).toArray()).toEqual(direction);
  expect(new T.Vector3(...direction).angleTo(new T.Vector3(...hip.direction))).toBeGreaterThan(0.7);
  const socket = view.assembly.sight!.rearMirror!.face.getWorldPosition(new T.Vector3()).project(view.camera);
  expect(center).toEqual(socket.toArray());
  expect(mirror.snapshot().radius).toBeGreaterThan(hip.radius*1.4);
  const retired = vi.fn();
  mirror.target.addEventListener('dispose',retired);
  mirror.dispose();
  expect(retired).toHaveBeenCalledOnce();
  expect(mirror.bust.parent).toBeNull();
  expect(mirror.glass.parent).toBeNull();
  original.dispose();
  view.dispose();
});
