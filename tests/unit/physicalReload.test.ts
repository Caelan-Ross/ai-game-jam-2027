import { Quaternion, Vector3 } from 'three';
import { describe, expect, it, vi } from 'vitest';
import { EJECT_TICKS, FIXED_HZ, GameSim, type Firearm, type SimInput } from '../../src/sim';
import { ViewmodelRenderer } from '../../src/render/viewmodelRenderer';

const fire = { primaryPressed: true };
const load = { reloadPressed: true };
const aspect = 16/9;

function range(weapon: Firearm = 'rifle', id?: string) {
  const sim = new GameSim();
  const view = new ViewmodelRenderer('10x');
  const clink = view.onBrassClink = vi.fn();
  const weaponState = () => sim.getSnapshot().weapon;
  const render = (steps = 1) => {
    view.update(sim.getSnapshot(),aspect,steps/FIXED_HZ);
    return view.getReloadSnapshot();
  };
  const advance = (steps = 1, input: SimInput = {}) => {
    for (let i=0; i<steps; i++) sim.step(i ? {} : input);
    return render(steps);
  };
  const fit = (part: string) => {
    sim.jumpToState('at-vise');
    expect(sim.dockVise()).toBe(true);
    expect(sim.equipBenchPart(weapon,1,part).ok).toBe(true);
    sim.jumpToState('firing-line');
    advance();
  };
  if (id) fit(id);
  if (weapon === 'revolver') advance(12,{switchTo:weapon});
  else render();
  return { sim, view, clink, weaponState, advance, render, fit };
}

describe('10× physical reloads', () => {
  it.each(['box_mag','drum_feed','gate_six','fan_wheel','slag_three','flash_drum'])(
    '%s keeps the reload and working surfaces in the lower-right pocket', id => {
      const rifle = id === 'box_mag' || id === 'drum_feed';
      const { sim, view, advance, weaponState } = rifle ? range() :
        range('revolver',id === 'gate_six' ? undefined : id);
      if (id === 'drum_feed') {
        expect(sim.equipFieldPart('rifle',3,id).ok).toBe(true);
        advance(20);
      } else if (id === 'box_mag' || id === 'gate_six') advance(60,fire);
      const { root, sockets } = view.assembly.frame;
      const work = rifle ? sockets.get(3)! : view.assembly.parts.get(1)!.hooks!.cylinder!.drum;
      const weapon = rifle ? 'rifle' : 'revolver';
      const { plans, ammo } = weaponState();
      const before = plans[weapon];
      const transfers = Math.ceil((before.capacity-ammo[weapon].loaded)/before.roundsPerSeat);
      const duration = before.reloadTicks*transfers;
      const point = new Vector3();
      const check = () => {
        for (const node of [root,work]) {
          node.getWorldPosition(point);
          expect(point.z).toBeLessThan(-view.camera.near-0.7);
          point.project(view.camera);
          expect(point.x).toBeGreaterThan(0.12);
          expect(point.x).toBeLessThan(0.65);
          expect(point.y).toBeLessThan(-0.18);
          expect(point.y).toBeGreaterThan(-0.75);
        }
      };
      for (let tick=0; tick<duration+30; tick++) {
        const pose = advance(1,tick === 0 ? load : {});
        expect(pose.active).toBe(true);
        check();
        // At full presentation even the tip stays clear of the reticle.
        if (tick >= 15 && tick <= duration) {
          const { tipNdc, roll } = view.getPose();
          expect(tipNdc[0]).toBeGreaterThan(0.08);
          expect(tipNdc[1]).toBeLessThan(-0.08);
          expect(Math.abs(roll)).toBeGreaterThan(15*Math.PI/180);
          expect(Math.abs(roll)).toBeLessThan(22*Math.PI/180);
        }
        if (rifle && pose.phase === 'insert') {
          const [x,,z] = pose.freshMagazine!;
          expect(Math.hypot(x,z)).toBe(0);
        }
      }
      expect(advance().active).toBe(false);
      expect(Math.abs(view.getPose().roll)).toBeLessThan(0.01);
      view.dispose();
    });

  it.each(['rifle','revolver'] as const)('%s yields the recovery pose to ADS on the seat tick', weapon => {
    const { advance, view, weaponState } = range(weapon);
    advance(60,fire);
    expect(advance(weaponState().plans[weapon].reloadTicks,load).active).toBe(true);
    expect(advance(1,{ads:true}).active).toBe(false);
    expect(view.adsBlend).toBeGreaterThan(0);
    view.dispose();
  });

  it.each([
    ['bolt','box_mag',0.183], ['pile_driver','box_mag',0.167], ['ratchet','drum_feed',0],
  ] as const)('%s keeps the left grip planted through withdrawal, seating and rack', (id,feed,travel) => {
    const { sim, view, advance, weaponState } = range('rifle',id === 'bolt' ? undefined : id);
    if (feed === 'drum_feed') {
      expect(sim.equipFieldPart('rifle',3,feed).ok).toBe(true);
      advance(20);
    } else advance(60,fire);
    const { root, sockets } = view.assembly.frame;
    const hand = root.getObjectByName('hand-left')!;
    const home = hand.position.clone();
    const anchor = sockets.get(3)!.position.clone();
    const mag = view.assembly.parts.get(3)!.root;
    const { reloadTicks, capacity } = weaponState().plans.rifle;
    const before = weaponState().ammo.rifle;
    advance(1,load);
    const spent = root.getObjectByName('discarded-'+feed)!;
    expect(spent).not.toBe(mag);
    expect(advance(10).contact).toBe('spent');
    const grip = spent.worldToLocal(hand.getWorldPosition(new Vector3()));
    const release = feed === 'box_mag' ? 23 : 31;
    expect(advance(release-10).spentMagazine![1]).toBeLessThan(-0.22);
    expect(spent.localToWorld(grip.clone()).distanceTo(hand.getWorldPosition(new Vector3()))).toBeLessThan(1e-7);
    expect(advance(5).contact).toBeNull();
    const fresh = advance(reloadTicks-release-5-16);
    expect(fresh).toMatchObject({ phase: 'draw', contact: 'fresh', spentMagazine: null });
    expect(fresh.freshMagazine![1]).toBeLessThan(-0.15);
    expect(advance(15)).toMatchObject({ phase: 'insert', contact: 'fresh' });
    expect(weaponState().ammo.rifle).toEqual(before);
    expect(advance()).toMatchObject({ phase: 'seat', seatTicks: 0 });
    expect(mag.position.length()).toBe(0);
    expect(weaponState().ammo.rifle).toEqual({loaded:capacity,reserve:before.reserve+before.loaded-capacity});
    expect(mag.localToWorld(grip.clone()).distanceTo(hand.getWorldPosition(new Vector3()))).toBeLessThan(1e-7);
    const handle = view.assembly.parts.get(1)!.hooks!.chargingHandle!;
    const startZ = handle.parent!.position.z;
    const restAngle = handle.parent!.rotation.z;
    // 198, 245, 299 and 350 ms after the seat, sampled at 60 Hz.
    for (const tick of [12,15,18,21]) {
      const probe = advance(tick === 12 ? 12 : 3);
      expect(probe).toMatchObject({ phase: 'rack', contact: 'action', seatTicks: tick });
      const handPos = hand.getWorldPosition(new Vector3());
      expect(handPos.distanceTo(handle.getWorldPosition(new Vector3()))).toBeLessThan(1e-7);
      const excursion = handle.parent!.position.z-startZ;
      expect(Math.abs(excursion-(tick === 15 ? travel : 0))).toBeLessThan(0.001);
      if (tick === 15) expect(Math.abs(probe.actionAngle-restAngle)).toBeGreaterThan(0.3);
    }
    expect(advance(9).phase).toBe('idle');
    expect(hand.position).toEqual(home);
    expect(hand.quaternion.angleTo(new Quaternion())).toBe(0);
    expect(sockets.get(3)!.position).toEqual(anchor);
    expect(root.getObjectByName('discarded-'+feed)).toBeUndefined();
    view.dispose();
  });

  it('cancels on a switch, refit or shot, leaves no spare magazine, and never hand-loads the magnet', () => {
    const { sim, view, advance, weaponState } = range();
    advance(58,fire);
    const frame = view.assembly.frame;
    const before = weaponState().ammo.rifle;
    advance(21,load);
    expect(advance(1,{switchTo:'spear'}).phase).toBe('idle');
    expect(frame.root.getObjectByName('discarded-box_mag')).toBeUndefined();
    expect(weaponState().ammo.rifle).toEqual(before);
    advance(20);
    advance(20,{switchTo:'rifle'});
    advance(59,load);
    expect(advance(1,fire).phase).toBe('idle');
    expect(weaponState().ammo.rifle).toEqual({loaded:before.loaded-1,reserve:before.reserve});
    advance(55,load);
    expect(sim.equipFieldPart('rifle',3,'magnet_mag').ok).toBe(true);
    expect(advance(21).phase).toBe('idle');
    expect(advance(8,load)).toMatchObject({ phase:'idle', feed:'magnet_mag', contact:null });
    expect(weaponState().ammo.rifle).toEqual({loaded:0,reserve:before.reserve});
    view.dispose();
  });

  it('fires immediately on the seat deadline and suppresses the decorative action stroke', () => {
    const { view, advance, weaponState } = range();
    advance(1,fire);
    advance(72,load);
    expect(advance(1,fire).phase).toBe('idle');
    expect(weaponState().ammo.rifle).toEqual({loaded:17,reserve:53});
    expect(weaponState().cycleTicks).toBeGreaterThan(0);
    view.dispose();
  });

  it.each(['gate_six','slag_three','fan_wheel','flash_drum'])(
    '%s retains brass until the yoke opens, dumps once and seats exactly the missing rounds', id => {
      const { view, clink, advance, weaponState, render } = range('revolver',id === 'gate_six' ? undefined : id);
      const { capacity, reloadTicks, roundsPerSeat, cycleTicks, reservePerRound } = weaponState().plans.revolver;
      if (id !== 'gate_six') {
        const firstLoad = advance(15,load);
        expect(firstLoad).toMatchObject({ dumped:0, spentCases:0, emptyChambers:capacity });
        advance(reloadTicks*capacity/roundsPerSeat+20);
        expect(clink).not.toHaveBeenCalled();
      }
      for (let i=0; i<capacity; i++) {
        const shot = advance(cycleTicks,fire);
        expect(shot).toMatchObject({ spentCases:i+1, cylinderOpen:0, fallingCasings:[] });
      }
      const { yoke, drum } = view.assembly.parts.get(1)!.hooks!.cylinder!;
      const reserve = weaponState().ammo.revolver.reserve;
      expect(advance(EJECT_TICKS,load)).toMatchObject({ cylinderOpen:1, dumped:0, spentCases:capacity });
      expect(yoke.rotation.z).toBeGreaterThan(1.5);
      expect(yoke.localToWorld(drum.position.clone()).distanceTo(
        view.assembly.frame.root.getWorldPosition(new Vector3()))).toBeGreaterThan(0.15);
      const launch = advance();
      expect(launch).toMatchObject({ emptyChambers:capacity, loaded:0, dumped:capacity, spentCases:0 });
      expect(launch.fallingCasings).toHaveLength(capacity);
      const a = launch.fallingCasings[0], b = advance(3).fallingCasings[0], c = advance(3).fallingCasings[0];
      expect(a.rotation).not.toEqual(c.rotation);
      expect((c.position[1]-2*b.position[1]+a.position[1])*(FIXED_HZ/3)**2).toBeCloseTo(-9.81,6);
      expect(render(0).fallingCasings[0]).toEqual(c);
      expect(clink).toHaveBeenCalledExactlyOnceWith(capacity);
      expect(advance(reloadTicks-EJECT_TICKS-6-3)).toMatchObject({ phase:'load', incomingRounds:roundsPerSeat });
      const seat = advance(3);
      expect(seat).toMatchObject({ phase:'seat', loaded:roundsPerSeat, cylinderOpen:1 });
      const more = capacity/roundsPerSeat-1;
      for (let i=0; i<more; i++) {
        expect(advance(reloadTicks-1).cylinderOpen).toBe(1);
        expect(advance().loaded).toBe(i+2);
      }
      expect(weaponState().ammo.revolver).toEqual({loaded:capacity,reserve:reserve-capacity*reservePerRound});
      expect(advance(15).cylinderOpen).toBeCloseTo(0.5);
      expect(advance(6).cylinderAngle).toBeCloseTo(Math.PI*2);
      expect(advance(9)).toMatchObject({ phase:'idle', cylinderOpen:0, emptyChambers:0, fallingCasings:[] });
      expect(clink).toHaveBeenCalledTimes(1);
      view.dispose();
    });

  it('does not dump live rounds or duplicate a released case across interruptions and skipped frames', () => {
    const { sim, view, advance, weaponState, clink, fit } = range('revolver');
    advance(22,fire);
    advance(22,fire);
    advance(5,load);
    expect(advance(1,{cancel:true}).spentCases).toBe(2);
    expect(advance(15,load)).toMatchObject({ dumped:2, emptyChambers:2, loaded:4 });
    sim.setPaused(true);
    expect(advance(65).elapsedTicks).toBe(14);
    sim.setPaused(false);
    advance(1,{cancel:true});
    fit('fan_wheel');
    fit('gate_six');
    expect(advance(16,load)).toMatchObject({ dumped:0, emptyChambers:2, loaded:4 });
    expect(advance(9).loaded).toBe(5);
    expect(advance(1,fire)).toMatchObject({ loaded:4, spentCases:1, cylinderOpen:0, phase:'idle' });
    expect(weaponState().ammo.revolver.reserve).toBe(23);
    expect(advance(14,load).dumped).toBe(1);
    expect(clink.mock.calls).toEqual([[2],[1]]);
    view.dispose();
  });

  it('tracks held Fan Wheel volleys across refits and never loads more than the remaining reserve', () => {
    const { sim, view, advance, weaponState, clink, render, fit } = range('revolver','fan_wheel');
    for (let batch=0; batch<3; batch++) {
      advance(13,load);
      advance(96);
      expect(weaponState().ammo.revolver.loaded).toBe(6);
      for (let t=0; t<48; t++) sim.step({primaryHeld:true});
      expect(render(48)).toMatchObject({ phase:'idle', spentCases:6, loaded:0, fallingCasings:[] });
    }
    fit('gate_six');
    for (let i=0; i<4; i++) advance(22,fire);
    advance(12,load);
    advance(90);
    fit('fan_wheel');
    expect(weaponState().ammo.revolver).toEqual({loaded:0,reserve:2});
    expect(advance(13,load).dumped).toBe(6);
    expect(advance(90)).toMatchObject({ incomingRounds:2, emptyChambers:6 });
    expect(advance(6)).toMatchObject({ phase:'seat', loaded:2, emptyChambers:4 });
    expect(weaponState().ammo.revolver.reserve).toBe(0);
    expect(clink.mock.calls).toEqual([[6],[6],[4],[6]]);
    expect(advance(1,{primaryHeld:true})).toMatchObject({ phase:'idle', cylinderOpen:0, spentCases:1, loaded:1 });
    expect(advance(32,load).active).toBe(false);
    view.dispose();
  });
});
