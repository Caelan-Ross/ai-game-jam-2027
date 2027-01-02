import * as T from 'three';
import { describe, expect, it } from 'vitest';
import { BITE_RAIL, CAN_HEIGHT, EYE_HEIGHT, FIELD_SWAP_TICKS, FIXED_DT, GameSim, TABLE } from '../../src/sim';
import { buildPartModel } from '../../src/render/weapons';
import { TowWinch } from '../../src/render/weapons/parts/launchers';
import { ViewmodelRenderer } from '../../src/render/viewmodelRenderer';

function run(sim: GameSim, ticks: number) {
  for (let i=0; i<ticks; i++) sim.step();
}

function fit(id: string) {
  const sim = new GameSim();
  if (id !== 'rusted_harpoon') {
    expect(sim.equipFieldPart('rifle',7,id).ok).toBe(true);
    run(sim, FIELD_SWAP_TICKS);
  }
  const part = buildPartModel(id,'10x');
  const update = (ticks=0) => {
    run(sim,ticks);
    part.hooks!.update!(sim.getSnapshot().weapon, Math.max(ticks,1)*FIXED_DT);
  };
  update();
  return { sim, part, update, node: (name: string) => part.root.getObjectByName(name)! };
}

describe('machined auxiliary rail mechanisms', () => {
  it.each(['rusted_harpoon','tow_hook'])('%s launches the entire projectile from its true tip and reseats on deadline', id => {
    const { sim, part, update, node } = fit(id);
    const projectile = node('loaded-projectile'), tip = node('launch-tip');
    const rest = tip.position.clone();
    expect(projectile).toBeInstanceOf(T.Group);
    expect(projectile.position).toEqual(rest);
    expect(tip.quaternion.equals(new T.Quaternion())).toBe(true);
    const clone = projectile.clone();
    clone.position.set(0,0,0);
    const bounds = new T.Box3().setFromObject(clone,true);
    expect(bounds.min.z).toBeCloseTo(0,6);
    expect(bounds.max.z).toBeGreaterThan(0.3);
    expect(new T.Box3().setFromObject(part.root,true).min.z).toBeCloseTo(rest.z,6);
    const needle = node('tension-needle');
    const ready = needle.rotation.z;
    sim.step({ altPressed:true });
    update();
    expect(projectile.visible).toBe(false);
    expect(clone.visible).toBe(true);
    expect(node('launch-tip').position).toEqual(rest);
    update(31);
    expect(projectile.visible).toBe(false);
    if (id === 'tow_hook') {
      // LauncherFx supplies the changing span from actual moving anchors.
      const drive = part.hooks as TowWinch;
      drive.wind(8);
      expect(needle.rotation.z).toBeGreaterThan(ready+3);
      expect(node('tow-eye').getWorldPosition(new T.Vector3()).distanceTo(node('cable-guide').position)).toBeLessThan(1e-6);
      const reel = node('cable-reel');
      const payout = reel.rotation.z;
      expect(payout).toBeGreaterThan(2*Math.PI);
      update(80);
      drive.wind(1.5);
      expect(reel.rotation.z).toBeCloseTo(payout*1.5/8);
      expect(needle.rotation.z).toBeLessThan(ready+3);
      update(68);
      expect(projectile.visible).toBe(false);
    } else {
      expect(needle.rotation.z).toBeGreaterThan(ready+3);
      update(100);
      // The bare rail has no support hand. Never auto-feed a floating
      // shaft into the trough, even once the carriage reaches its stop.
      expect(projectile.visible).toBe(false);
      expect(node('harpoon-latch').rotation.z).toBeLessThan(-1);
      update(70);
      expect(node('harpoon-carriage').position.z).toBeCloseTo(0);
      expect(projectile.visible).toBe(false);
      update(38);
      expect(node('harpoon-latch').rotation.z).toBeCloseTo(0);
    }
    expect(sim.getSnapshot().weapon.toolCooldowns[id]).toBe(1);
    update(1);
    expect(projectile.visible).toBe(true);
    expect(projectile.position.distanceTo(rest)).toBeLessThan(1e-6);
    expect(needle.rotation.z).toBeCloseTo(ready);
    part.dispose();
  });

  it('does not display a second spike during an early refit preview', () => {
    const { sim, part, update, node } = fit('rusted_harpoon');
    sim.step({altPressed:true});
    sim.equipFieldPart('rifle',7,'tow_hook');
    run(sim,FIELD_SWAP_TICKS);
    sim.equipFieldPart('rifle',7,'rusted_harpoon');
    update(FIELD_SWAP_TICKS/2);
    expect(sim.getSnapshot().weapon.plans.rifle.alt.action).toBe('pull');
    expect(node('loaded-projectile').visible).toBe(false);
    expect(node('tension-needle').userData.level).toBeCloseTo(27/240);
    part.dispose();
  });

  it('keeps the sight glass and needle in step with fuel as heat decays', () => {
    const { sim, part, update, node } = fit('flame_lance');
    const tip = node('launch-tip'), column = node('fuel-column'), needle = node('fuel-needle');
    const heat = node('nozzle-heat');
    expect(new T.Box3().setFromObject(part.root,true).min.z).toBeCloseTo(tip.position.z,6);
    expect(tip.quaternion.equals(new T.Quaternion())).toBe(true);
    expect(column.scale.y).toBe(1);
    expect(sim.flamePulseActive).toBe(false);
    for (let i=0; i<120;i++) {
      sim.step({ altHeld:true });
      expect(sim.flamePulseActive).toBe(true);
      update();
      if (i===59) {
        expect(column.scale.y).toBe(0.5);
        expect(needle.rotation.z).toBeCloseTo(0);
        expect(heat.userData.heat).toBeGreaterThan(0.95);
      }
    }
    expect(column.scale.y).toBeLessThan(0.01);
    expect(needle.rotation.z).toBeGreaterThan(2);
    sim.step({ altHeld:true });
    expect(sim.flamePulseActive).toBe(false);
    update(120);
    expect(column.scale.y).toBe(0.5);
    expect(heat.userData.heat).toBeLessThan(0.01);
    update(120);
    expect(column.scale.y).toBe(1);
    expect(needle.rotation.z).toBeLessThan(-2);
    part.dispose();
  });
});

describe('barrier clamp', () => {
  it('keeps the jaws, fixed-size ball and sliding arm joined across a full pan and pitch sweep', () => {
    const { sim, part } = fit('barrier_clamp');
    part.dispose();
    sim.jumpToState('at-bite-rail');
    const yaw = Math.atan2(2,7.6);
    sim.step({altPressed:true,lookYaw:yaw});
    run(sim,22);
    const view = new ViewmodelRenderer('10x');
    const world = new T.PerspectiveCamera(82,16/9,0.025,80);
    const node = (name: string) => view.assembly.parts.get(7)!.root.getObjectByName(name)!;
    const position = (name: string) => node(name).getWorldPosition(new T.Vector3());
    let drift = 0, step = 0, turn = 0;
    let previous: T.Quaternion | undefined;
    const rest = new T.Quaternion();
    const check = (x:number, y:number) => {
      const before = sim.getSnapshot().player;
      sim.step({lookYaw:yaw+x-before.yaw,lookPitch:y-before.pitch});
      const s = sim.getSnapshot(), p = s.player;
      world.position.copy(p.eye);
      world.rotation.set(p.pitch,p.yaw,0,'YXZ');
      world.updateMatrixWorld();
      view.lightFrom(world);
      view.update(s,world.aspect,FIXED_DT);
      const ball = node('clamp-ball'), arm = node('clamp-link');
      if (previous) step = Math.max(step,previous.angleTo(ball.quaternion));
      else rest.copy(ball.quaternion);
      previous = ball.quaternion.clone();
      turn = Math.max(turn,rest.angleTo(ball.quaternion));
      expect(ball.scale.toArray()).toEqual([1,1,1]);
      expect(arm.scale.z).toBeGreaterThan(0.2);
      drift = Math.max(drift,position('clamp-ball').distanceTo(position('clamp-socket')),
        position('clamp-link').distanceTo(position('clamp-knuckle')),
        position('clamp-link-end').distanceTo(position('jaw-bearing')));
      const pad = position('jaw-contact').project(view.camera);
      const lip = new T.Vector3().copy(p.railContact!).project(world);
      expect(Math.hypot(pad.x-lip.x,pad.y-lip.y)).toBeLessThan(1e-6);
      return p;
    };
    for (let i=0;i<=80;i++) check(Math.PI*i/320,0);
    expect(check(0.94,0).yaw-yaw).toBeCloseTo(Math.PI/4);
    for (let i=80;i>=-80;i--) check(Math.PI*i/320,0);
    expect(check(-0.94,0).yaw-yaw).toBeCloseTo(-Math.PI/4);
    for (let i=-80;i<=0;i++) check(Math.PI*i/320,0);
    for (let i=0;i<=100;i++) check(0,-1.53*i/100);
    for (let i=-100;i<=100;i++) check(0,1.53*i/100);
    expect(turn).toBeGreaterThan(0.86);
    expect(step).toBeLessThan(0.13);
    expect(drift).toBeLessThan(1e-7);
    view.dispose();
  });

  it('lowers the firing origin, keeps the contact planted while aiming and prying, then releases on tick 120', () => {
    const { sim, part } = fit('barrier_clamp');
    part.dispose();
    const view = new ViewmodelRenderer('10x');
    const camera = new T.PerspectiveCamera(82,16/9,0.025,80);
    const render = () => {
      const s = sim.getSnapshot();
      const { player:p, weapon:w } = s;
      camera.position.copy(p.eye);
      camera.rotation.set(p.pitch+w.recoil.pitch,p.yaw+w.recoil.yaw,0,'YXZ');
      camera.fov = 82/w.zoom;
      camera.updateProjectionMatrix();
      camera.updateMatrixWorld();
      view.lightFrom(camera);
      view.update(s,camera.aspect,FIXED_DT);
      return s;
    };
    sim.step({altPressed:true});
    expect(render().player.brace).toBe(0);
    sim.jumpToState('at-bite-rail');
    const pos = sim.getSnapshot().player.position;
    const range = Math.hypot(pos.x,pos.z+8);
    sim.step({altPressed:true,lookYaw:Math.atan2(pos.x,pos.z+8)});
    let height = EYE_HEIGHT;
    for (let i=0;i<22;i++) {
      const { player } = render();
      expect(player.eye.y).toBeLessThan(height);
      expect(height-player.eye.y).toBeLessThan(0.022);
      height = player.eye.y;
      sim.step();
    }
    const locked = render();
    expect(height).toBeLessThan(EYE_HEIGHT-0.25);
    const contact = locked.player.railContact!;
    expect(contact.y).toBe(BITE_RAIL.max.y);
    const node = (name:string) => view.assembly.parts.get(7)!.root.getObjectByName(name)!;
    const verifyContact = () => {
      const joint = (name: string) => node(name).getWorldPosition(new T.Vector3());
      expect(joint('clamp-ball').distanceTo(joint('clamp-socket'))).toBeLessThan(1e-7);
      expect(joint('clamp-ball').distanceTo(joint('clamp-knuckle'))).toBeCloseTo(0.129,7);
      expect(joint('clamp-link').distanceTo(joint('clamp-knuckle'))).toBeLessThan(1e-7);
      expect(joint('clamp-link-end').distanceTo(joint('jaw-bearing'))).toBeLessThan(1e-7);
      const axis = new T.Vector3(0,0,-1);
      const aim = (name:string) => axis.clone().applyQuaternion(node(name).getWorldQuaternion(new T.Quaternion()));
      expect(aim('jaw-bearing').dot(aim('clamp-link'))).toBeCloseTo(1,7);
      expect(aim('clamp-ball').dot(aim('clamp-socket'))).toBeGreaterThan(0.59);
      const pad = node('jaw-contact').getWorldPosition(new T.Vector3()).project(view.camera);
      const lip = new T.Vector3().copy(contact).project(camera);
      expect(Math.hypot(pad.x-lip.x,pad.y-lip.y)).toBeLessThan(1e-6);
    };
    verifyContact();
    const shot = sim.step({primaryPressed:true,lookPitch:Math.atan2(TABLE.max.y+CAN_HEIGHT*0.5-height,range)});
    expect(shot.events).toContainEqual(expect.objectContaining({type:'canHit',canId:2}));
    for (let i=0;i<25;i++) {
      sim.step({ads:true,lookYaw:0.012});
      render();
      verifyContact();
    }
    const lever = node('clamp-lever'), lower = node('moving-jaw'), tension = node('jaw-tension');
    const closed = [lever.rotation.z,lower.position.y,tension.rotation.z];
    sim.step({altPressed:true});
    let sparks = 0;
    for (let i=0;i<120;i++) {
      const s = render();
      expect(s.weapon.ripTicks).toBe(120-i);
      expect(s.player.eye.y).toBe(height);
      expect(s.player.position).toEqual(pos);
      verifyContact();
      if (node('clamp-sparks').visible) sparks++;
      sim.step({moveX:1,primaryPressed:true});
    }
    expect(sparks).toBeGreaterThan(12);
    expect(lever.rotation.z).toBeLessThan(closed[0]-1);
    expect(lower.position.y).toBeLessThan(closed[1]-0.05);
    expect(tension.rotation.z).toBeGreaterThan(closed[2]+3);
    const released = render();
    expect(released.weapon.clamped).toBe(false);
    expect(released.player.position).not.toEqual(pos);
    expect(released.player.eye.y).toBeGreaterThan(height);
    expect(released.player.eye.y-height).toBeLessThan(0.01);
    run(sim,22);
    expect(render().player.eye.y).toBe(EYE_HEIGHT);
    expect(node('clamp-sparks').visible).toBe(false);
    view.dispose();
  });
});
