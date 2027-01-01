import * as T from 'three';
import { describe, expect, it } from 'vitest';
import { GameSim, resolveWeapon, type SimSnapshot, type WeaponId } from '../../src/sim';
import { ViewmodelRenderer } from '../../src/render/viewmodelRenderer';

const aspect = 16/9;

function equipped(weapon: WeaponId) {
  const state = new GameSim().getSnapshot();
  state.weapon.active = weapon;
  state.weapon.plan = state.weapon.plans[weapon];
  return state;
}

function pose(view: ViewmodelRenderer, node: T.Object3D, point = new T.Vector3()) {
  const { breathX, breathY } = view.getIdleSnapshot();
  return point.applyMatrix4(node.matrixWorld).sub(new T.Vector3(breathX,breathY,0));
}

describe('idle presentation', () => {
  it.each(['rifle','revolver','spear'] as const)('%s breathes a 4 s figure eight and returns to the same carry', weapon => {
    const view = new ViewmodelRenderer();
    const s = equipped(weapon);
    view.update(s,aspect,0);
    const root = view.assembly.frame.root;
    const origin = root.position.clone();
    for (let frame=1; frame<=240; frame++) {
      view.update(s,aspect,1/60);
      const a = Math.PI*frame/120;
      expect(root.position.x-origin.x).toBeCloseTo(0.003*Math.sin(2*a),8);
      expect(root.position.y-origin.y).toBeCloseTo(0.004*Math.sin(a),8);
      expect(root.position.z).toBe(origin.z);
    }
    expect(view.getIdleSnapshot().phase).toBe('waiting');
    for (const dt of [3.3,0.7,1,7.8]) {
      view.update(s,aspect,dt);
      expect(view.getIdleSnapshot().weight).toBeCloseTo(dt === 0.7 || dt === 7.8 ? 1 : 0,6);
    }
    s.reducedShake = true;
    view.triggerIdleFlourish();
    view.update(s,aspect,0.6);
    expect(view.getIdleSnapshot()).toMatchObject({ phase: 'blocked', weight: 0, breathX: 0, breathY: 0 });
    expect(root.position).toEqual(origin);
    view.dispose();
  });

  it('cants the rifle around the seated hand and lets the bolt cycle immediately', () => {
    const view = new ViewmodelRenderer('3x');
    const s = equipped('rifle');
    view.update(s,aspect,0);
    const root = view.assembly.frame.root, grip = root.getObjectByName('hand-right')!;
    const elbow = root.getObjectByName('elbow')!;
    const rest = pose(view,grip);
    view.triggerIdleFlourish();
    view.update(s,aspect,0.6);
    expect(pose(view,grip).distanceTo(rest)).toBeLessThan(1e-7);
    expect(root.rotation.z).toBeLessThan(-0.35);
    expect(elbow.rotation.z).toBeCloseTo(0,8);
    s.range.totalShots++;
    s.weapon.cycleTicks = 44;
    view.update(s,aspect,1/60);
    expect(elbow.rotation.z).toBeLessThan(-0.8);
    expect(view.getIdleSnapshot().phase).toBe('cancelling');
    s.weapon.ads = true;
    s.weapon.cycleTicks = 0;
    view.update(s,aspect,1); // let the ordinary recoil spring settle
    const eye = view.assembly.adsEyeAnchor.getWorldPosition(new T.Vector3()).project(view.camera);
    expect(Math.hypot(eye.x,eye.y)).toBeLessThan(1e-6);
    view.dispose();
  });

  it.each([0,4,6])('returns the cylinder to the exact angle for %i rounds after completed and interrupted rolls', loaded => {
    const view = new ViewmodelRenderer();
    const s = equipped('revolver');
    s.weapon.ammo.revolver.loaded = loaded;
    view.update(s,aspect,0);
    const drum = view.assembly.parts.get(1)!.root;
    const rest = drum.rotation.z;
    for (const interrupted of [false,true]) {
      view.triggerIdleFlourish();
      for (let i=0; i<36; i++) view.update(s,aspect,1/60);
      expect(drum.rotation.z-rest).toBeCloseTo(1.54,7);
      view.update(s,aspect,interrupted ? 0.12 : 0.81,interrupted);
      expect(drum.rotation.z).toBe(rest);
      expect(s.weapon.ammo.revolver.loaded).toBe(loaded);
    }
    view.dispose();
  });

  const interruptions: [string,(s: SimSnapshot) => void][] = [
    ['fire', s => s.range.totalShots++],
    ['aim', s => s.weapon.ads = true],
    ['reload', s => s.weapon.reloadTicks = 10],
    ['sprint', s => s.player.sprinting = true],
    ['walk', s => s.player.velocity.z = -2],
    ['jump', s => s.player.grounded = false],
    ['draw', s => s.weapon.drawTicks = 3],
    ['vise', s => s.docked = true],
    ['field', s => s.weapon.fit = { weapon: 'rifle', socket: 6, partId: 'scrap_brake', ticks: 12, ends: 18 }],
    ['raw input', () => {}],
  ];
  it.each(interruptions)('blends away on %s even when it lasts only a frame', (name,act) => {
    const view = new ViewmodelRenderer();
    const s = equipped('rifle');
    view.triggerIdleFlourish();
    view.update(s,aspect,0.6);
    expect(view.getIdleSnapshot().weight).toBe(1);
    act(s);
    view.update(s,aspect,0.06,name === 'raw input');
    expect(view.getIdleSnapshot()).toMatchObject({ phase: 'cancelling', weight: 0.5 });
    view.update(equipped('rifle'),aspect,0.06);
    expect(view.getIdleSnapshot().weight).toBe(0);
    view.update(equipped('rifle'),aspect,1);
    expect(view.getIdleSnapshot().phase).toBe('waiting');
    view.dispose();
  });

  it('never applies an outgoing gesture to the newly drawn weapon', () => {
    const view = new ViewmodelRenderer();
    view.triggerIdleFlourish();
    view.update(equipped('rifle'),aspect,0.6);
    view.update(equipped('revolver'),aspect,0.01);
    expect(view.getIdleSnapshot()).toMatchObject({ weapon: 'revolver', weight: 0, cylinderRoll: 0 });
    view.dispose();
  });
});

describe('spear carry', () => {
  it.each([false,true])('uses the fitted fork pitch and clears the target row, solo %s', solo => {
    const view = new ViewmodelRenderer('3x');
    view.setDualWield(solo);
    const s = equipped('spear');
    view.update(s,aspect,0);
    const root = view.assembly.frame.root, hand = root.getObjectByName('hand-right')!;
    expect(root.position.toArray()).toEqual(solo ? [0.255,-0.266,-1.15] : [0.2,-0.275,-1.1]);
    expect(root.rotation.x).toBeCloseTo(solo ? 0.081 : 0.06);
    expect(root.rotation.y).toBeCloseTo(solo ? 0.53 : 0.71);
    expect(hand.rotation.z).toBeCloseTo(T.MathUtils.degToRad(solo ? -60 : -55));
    const fork = resolveWeapon('spear',['track_haft','stove_fork']);
    if (!fork.ok) throw new Error(fork.error);
    s.weapon.plan = s.weapon.plans.spear = fork.value;
    view.update(s,aspect,0);
    expect(root.rotation.x).toBeCloseTo(solo ? -0.025 : 0);
    const tip = view.assembly.parts.get(2)!.root;
    for (const dt of [0,0.3,0.3]) {
      if (!dt) view.triggerIdleFlourish();
      view.update(s,aspect,dt);
      let top = -Infinity;
      tip.traverse(node => {
        if (!(node instanceof T.Mesh)) return;
        const p = node.geometry.attributes.position, v = new T.Vector3();
        for (let i=0; i<p.count; i++) {
          top = Math.max(top,v.fromBufferAttribute(p,i).applyMatrix4(node.matrixWorld).project(view.camera).y);
        }
      });
      expect(top).toBeLessThan(-0.025);
    }
    view.dispose();
  });

  it('slides only the support hand, keeps both sleeve ends planted and leaves the carrier to the thrust', () => {
    const view = new ViewmodelRenderer('3x');
    const s = equipped('spear');
    const plan = resolveWeapon('spear',['slide_pole','rusted_spike']);
    if (!plan.ok) throw new Error(plan.error);
    s.weapon.plan = s.weapon.plans.spear = plan.value;
    s.weapon.effectiveRange = plan.value.heavyRange!;
    view.update(s,aspect,0);
    const root = view.assembly.frame.root, carrier = view.assembly.parts.get(1)!.tipCarrier!;
    const rear = root.getObjectByName('hand-right')!, support = root.getObjectByName('hand-left')!;
    const grip = pose(view,rear), start = support.position.z;
    const elbows = [rear,support].map(hand => {
      const mesh = hand.children.find(node => node instanceof T.Mesh) as T.Mesh;
      const end = hand.getObjectByName('elbow')!.position;
      const point = new T.Vector3();
      const size = mesh.geometry.attributes.position.count;
      let index = 0;
      while (index < size && mesh.getVertexPosition(index,point).distanceTo(end)>1e-6) index++;
      expect(index).toBeLessThan(size);
      return () => pose(view,mesh,mesh.getVertexPosition(index,new T.Vector3()));
    });
    const rest = elbows.map(sample => sample());
    view.triggerIdleFlourish();
    for (let i=0; i<36; i++) {
      view.update(s,aspect,1/60);
      for (const [j,sample] of elbows.entries()) expect(sample().distanceTo(rest[j])).toBeLessThan(1e-6);
      expect(pose(view,rear).distanceTo(grip)).toBeLessThan(1e-6);
      expect(Math.abs(carrier.position.z)).toBe(0);
    }
    expect(support.position.z-start).toBeCloseTo(-0.014,6);
    s.weapon.thrust = { heavy: true, contact: 0, progress: 1 };
    view.update(s,aspect,1/60);
    expect(carrier.position.z).toBeCloseTo(-0.7,6);
    expect(Math.hypot(view.muzzle.x,view.muzzle.y)).toBeLessThan(1e-6);
    view.update(s,aspect,0.12);
    expect(support.position.z).toBe(start);
    view.dispose();
  });
});
