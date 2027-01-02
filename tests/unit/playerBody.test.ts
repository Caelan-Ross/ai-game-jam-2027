import * as T from 'three';
import { describe, expect, it } from 'vitest';
import { DEG, FIXED_DT, GameSim, WALK_RADIANS_PER_METRE, WALK_RAMP, rampHeight } from '../../src/sim';
import { gait, PlayerBody } from '../../src/render/playerBody';
import { disposeHardware } from '../../src/render/weapons/frames';

const distance = (a: number[],b: number[]) => new T.Vector3(...a).distanceTo(new T.Vector3(...b));
function fixture() {
  const sim = new GameSim();
  const body = new PlayerBody();
  const frame = () => {
    body.update(sim.getSnapshot(),1,FIXED_DT);
    return body.snapshot();
  };
  return { sim, body, frame, dispose: () => disposeHardware(body.rig.root) };
}

describe('world-space outfit', () => {
  it('clears both forward lenses and never crosses the near plane at an 85° downward pitch', () => {
    const { body,frame,sim,dispose } = fixture();
    const { legs, hips } = frame();
    expect(hips[2]).toBeGreaterThan(0.26);
    expect(hips[2]).toBeLessThan(0.33);
    expect(legs[0].ankle[0]).toBeLessThan(0);
    expect(legs[1].ankle[0]).toBeGreaterThan(0);
    for (const leg of body.rig.legs) {
      expect(new T.Box3().setFromObject(leg.boot,true).min.y).toBeCloseTo(0,5);
    }
    const eye = sim.getSnapshot().player.eye;
    const camera = new T.PerspectiveCamera(82,16/9,0.025,80);
    camera.position.copy(eye);
    const v = new T.Vector3();
    for (const fov of [82,82/3]) {
      camera.fov = fov;
      camera.updateProjectionMatrix();
      for (const degrees of [0,-85]) {
        camera.rotation.x = degrees*DEG;
        camera.updateMatrixWorld();
        let visible = 0, nearest = Infinity;
        body.rig.root.traverse(node => {
          if (!(node instanceof T.Mesh)) return;
          expect(node.castShadow && node.receiveShadow).toBe(true);
          const points = node.geometry.getAttribute('position');
          for (let i=0; i<points.count; i++) {
            v.fromBufferAttribute(points,i).applyMatrix4(node.matrixWorld).applyMatrix4(camera.matrixWorldInverse);
            nearest = Math.min(nearest,v.length());
            v.applyMatrix4(camera.projectionMatrix);
            if (Math.max(Math.abs(v.x),Math.abs(v.y),Math.abs(v.z)) < 1) visible++;
          }
        });
        expect(nearest).toBeGreaterThan(0.18);
        if (!degrees) expect(visible).toBe(0);
        else expect(visible).toBeGreaterThan(800);
      }
    }
    dispose();
  });

  it('foreshortens the jacket below the lap while retaining real knees and boot silhouettes', () => {
    const { body,frame,sim,dispose } = fixture();
    const camera = new T.PerspectiveCamera(82,16/9,0.025,80);
    for (const yaw of [0,1.28,-2.77]) {
      const p = sim.getSnapshot().player;
      sim.step({ lookYaw: yaw-p.yaw, lookPitch: -85*DEG-p.pitch });
      frame();
      camera.position.copy(sim.getSnapshot().player.eye);
      body.rig.root.updateMatrixWorld();
      for (const pitch of [0,-85*DEG]) {
        camera.rotation.set(pitch,yaw,0,'YXZ');
        camera.updateMatrixWorld();
        const spans = body.projection(camera);
        if (!pitch) {
          expect(spans).toEqual({});
          continue;
        }
        const belt = spans['cartridge-belt'], bib = spans['work-jacket'];
        expect(belt.top).toBeGreaterThan(0.62);
        expect(belt.top).toBeLessThan(0.72);
        expect(bib.top).toBeGreaterThan(0.64);
        expect(bib.top).toBeLessThan(belt.bottom);
        expect(bib.bottom).toBeGreaterThan(0.99);
        for (const side of ['left','right']) {
          const boot = spans[side+'-boot'], knee = spans[side+'-shin'], leg = spans[side+'-thigh'];
          expect(boot.top).toBeLessThan(knee.top);
          expect(knee.top).toBeLessThan(leg.top);
          expect(leg.top).toBeLessThan(belt.top-0.08);
          expect(leg.bottom).toBeGreaterThan(belt.top);
        }
      }
    }
    dispose();
  });

  it('plants a boot at each audio contact and drives a higher, longer sprint step', () => {
    for (const run of [0,1]) for (const contact of [Math.PI/2,5*Math.PI/2]) {
      expect(gait(contact,run).lift).toBeCloseTo(0,8);
      expect(gait(contact+Math.PI,run).lift).toBeGreaterThan(0.08);
      expect(gait(contact,run).reach - gait(contact+0.6,run).reach).toBeCloseTo(0.6/WALK_RADIANS_PER_METRE,8);
    }
    expect(gait(Math.PI/2,1).reach).toBeGreaterThan(gait(Math.PI/2,0).reach);
    expect(gait(1.5*Math.PI,1).lift).toBeGreaterThan(gait(1.5*Math.PI,0).lift*1.8);
    const { sim,frame,dispose } = fixture();
    sim.jumpToState('at-ramp');
    let rampSamples = 0, contacts = 0;
    for (let i=0;i<58;i++) {
      const { events } = sim.step({ moveZ:1, sprint:i>36 });
      const { legs,lean } = frame();
      const p = sim.getSnapshot().player;
      if (events.some(e => e.type === 'playerStep')) {
        const side = Math.floor(p.walkPhase/Math.PI+0.5) % 2 ? 0 : 1;
        const ankle = legs[side].ankle;
        expect(ankle[1] - rampHeight(WALK_RAMP,ankle[2])).toBeCloseTo(0.11,1);
        contacts++;
      }
      if (p.position.y > 0 && p.position.y < 1) {
        rampSamples++;
        expect(legs.some(leg => leg.flex > 0.1)).toBe(true);
      }
      for (const l of legs) {
        expect(distance(l.hip,l.knee)).toBeCloseTo(0.447,6);
        expect(distance(l.knee,l.ankle)).toBeCloseTo(0.436,6);
      }
      if (i===57) expect(lean).toBeLessThan(-0.06);
    }
    expect(rampSamples).toBeGreaterThan(15);
    expect(contacts).toBeGreaterThanOrEqual(2);
    dispose();
  });

  it('breathes at rest, tucks the feet in flight, yields on landing and sinks with the clamp', () => {
    const { sim,body,frame,dispose } = fixture();
    const pose = frame();
    const idle = body.rig.torso.position.y;
    for (let i=0;i<22;i++) frame();
    expect(body.rig.torso.position.y).toBeGreaterThan(idle);
    sim.step({ jumpPressed:true, jumpHeld:true });
    for (let i=0;i<12;i++) { sim.step({ jumpHeld:true }); frame(); }
    const air = frame();
    expect(air.jump).toBeGreaterThan(0.9);
    expect(air.legs[0].ankle[1]-sim.getSnapshot().player.position.y).toBeGreaterThan(0.25);
    for (let i=0;i<80 && !sim.getSnapshot().player.grounded;i++) { sim.step(); frame(); }
    expect(frame().landing).toBeGreaterThan(0.07);
    expect(sim.equipFieldPart('rifle',7,'barrier_clamp').ok).toBe(true);
    sim.jumpToState('at-bite-rail');
    for (let i=0;i<28;i++) { sim.step(); frame(); }
    sim.step({ altPressed:true });
    for (let i=0;i<25;i++) { sim.step(); frame(); }
    expect(frame().hips[1]).toBeLessThan(pose.hips[1]-0.25);
    dispose();
  });
});
