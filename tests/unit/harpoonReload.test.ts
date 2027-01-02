import { MathUtils, Matrix4, Mesh, Quaternion, SkinnedMesh, Vector3 } from 'three';
import { describe, expect, it, vi } from 'vitest';
import { FIXED_DT, GameSim, type SimInput } from '../../src/sim';
import { ViewmodelRenderer } from '../../src/render/viewmodelRenderer';

function launch() {
  const sim = new GameSim(), view = new ViewmodelRenderer('10x');
  const latch = view.onHarpoonSeat = vi.fn();
  const render = (overlay = false) => {
    view.update(sim.getSnapshot(),16/9,FIXED_DT,overlay,overlay);
    return view.getReloadSnapshot();
  };
  const advance = (ticks: number, input: SimInput = {}) => {
    for (let i=0; i<ticks; i++) sim.step(i ? {} : input);
    return render();
  };
  const home = render().hand;
  const root = view.assembly.frame.root;
  const rail = view.assembly.parts.get(7)!.root;
  const hand = root.getObjectByName('hand-left')!;
  const spike = rail.getObjectByName('loaded-projectile')!;
  const bed = rail.getObjectByName('launch-tip')!;
  const keeper = rail.getObjectByName('harpoon-latch')!;
  advance(1,{altPressed:true});
  return { sim, view, hand, home, rail, spike, bed, keeper, latch, advance, render };
}

describe('10× hand-fed harpoon', () => {
  it('takes the spare below the lens, clears the runners and seats it at the rear stop', () => {
    const { sim, view, rail, spike, bed, home, hand, keeper, latch, advance } = launch();
    const start = sim.getSnapshot().weapon.ammo;
    const glove = hand.children.find(child => child instanceof SkinnedMesh) as SkinnedMesh;
    const shaft = spike.children.find(child => child instanceof Mesh) as Mesh;
    const grip = spike.getObjectByName('harpoon-grip')!;
    const point = new Vector3();
    const toRail = new Matrix4(), toGrip = new Matrix4();
    let railGap = Infinity, gripGap = Infinity;
    for (let t=1; t<=240; t++) {
      const pose = advance(1);
      expect(pose.active).toBe(t >= 104 && t < 240);
      expect(spike.visible).toBe(t >= 128);
      if (t === 118) expect(pose.phase).toBe('reach');
      if (t === 128) expect(grip.getWorldPosition(point).project(view.camera).y).toBeLessThan(-1);
      if (t >= 128 && t <= 210) {
        expect(pose.contact).toBe('harpoon');
        expect(pose.contactError).toBeLessThan(1e-6);
        expect(hand.getWorldPosition(point).distanceTo(grip.getWorldPosition(new Vector3()))).toBeLessThan(1e-6);
        if (t >= 190) {
          expect(spike.position.x).toBeCloseTo(bed.position.x);
          expect(spike.quaternion.angleTo(new Quaternion())).toBeLessThan(1e-6);
        }
        // Probe real deformed fingertips, thumb and steel. A matching pair
        // of empty transform nodes alone cannot prove a physical grip.
        if ([158,181,202,210].includes(t)) {
          toGrip.copy(spike.matrixWorld).invert().multiply(glove.matrixWorld);
          // An edge may cut into the shaft even if both endpoints clear.
          // Find each edge's closest point to the shaft axis in XY.
          const a = new Vector3(), b = new Vector3(), c = new Vector3();
          let thumb = Infinity, fingers = Infinity;
          function edge(p: Vector3, q: Vector3) {
            const x = q.x-p.x, y = q.y-p.y;
            const t = MathUtils.clamp(-(p.x*x+p.y*y)/(x*x+y*y || 1),0,1);
            point.lerpVectors(p,q,t);
            if (point.z < 0.304 || point.z > 0.449) return;
            const radius = Math.hypot(point.x,point.y);
            if (point.x > 0) fingers = Math.min(fingers,radius);
            else if (point.y > 0) thumb = Math.min(thumb,radius);
            gripGap = Math.min(gripGap,radius-0.03);
          }
          for (let i=0; i<glove.geometry.attributes.position.count; i+=3) {
            glove.getVertexPosition(i,a).applyMatrix4(toGrip);
            glove.getVertexPosition(i+1,b).applyMatrix4(toGrip);
            glove.getVertexPosition(i+2,c).applyMatrix4(toGrip);
            edge(a,b); edge(b,c); edge(c,a);
          }
          for (const radius of [thumb,fingers]) {
            expect(radius).toBeGreaterThanOrEqual(0.03);
            expect(radius).toBeLessThan(0.0303);
          }
        }
        // Test both outside rails throughout the entire lift and press.
        toRail.copy(rail.matrixWorld).invert().multiply(shaft.matrixWorld);
        for (let i=0; i<shaft.geometry.attributes.position.count; i++) {
          const { x,y,z } = shaft.getVertexPosition(i,point).applyMatrix4(toRail);
          railGap = Math.min(railGap,Math.max(Math.abs(Math.abs(x+0.114)-0.039)-0.01,
            Math.abs(y-0.06)-0.021,Math.abs(z+0.107)-0.158));
        }
      }
      if (t === 186) expect(keeper.rotation.z).toBeLessThan(-1);
      if (t >= 210) {
        expect(keeper.rotation.z).toBeCloseTo(0);
        expect(spike.position).toEqual(bed.position);
      }
      expect(latch).toHaveBeenCalledTimes(t < 210 ? 0 : 1);
    }
    expect(railGap).toBeGreaterThan(0.003);
    expect(gripGap).toBeGreaterThanOrEqual(0);
    expect(hand.position.toArray()).toEqual(home);
    expect(sim.getSnapshot().weapon.ammo).toEqual(start);
    expect(sim.getSnapshot().weapon.toolCooldowns.rusted_harpoon).toBe(0);
    view.dispose();
  });

  it('sounds one catch across a skipped seat frame and repeated renders', () => {
    const { advance, render, latch, view, spike, bed } = launch();
    advance(208);
    expect(latch).not.toHaveBeenCalled();
    advance(5);
    render();
    render();
    expect(spike.position).toEqual(bed.position);
    expect(latch).toHaveBeenCalledTimes(1);
    view.dispose();
  });

  it.each(['draw','field','vise','magazine','solo'])('yields the hand to %s without a stale spare or clack', mode => {
    const { sim, view, latch, advance, render, hand, home, spike, bed } = launch();
    if (mode === 'magazine') advance(60,{primaryPressed:true});
    expect(advance(mode === 'magazine' ? 100 : 160).contact).toBe('harpoon');
    if (mode === 'draw') {
      advance(15,{switchTo:'revolver'});
      expect(sim.getSnapshot().weapon.active).toBe('revolver');
      advance(19,{switchTo:'rifle'});
    } else if (mode === 'vise') {
      sim.jumpToState('at-vise');
      expect(sim.dockVise()).toBe(true);
      render();
      sim.undockVise();
    } else if (mode === 'field') render(true);
    else if (mode === 'solo') {
      view.setDualWield(true);
      render();
      view.setDualWield(false);
    } else expect(advance(1,{ reloadPressed:true }).feed).toBe('box_mag');
    expect(render().contact).not.toBe('harpoon');
    expect(spike.visible).toBe(false);
    if (mode !== 'magazine') expect(hand.position.toArray()).toEqual(home);
    advance(86);
    expect(latch).not.toHaveBeenCalled();
    expect(spike.visible).toBe(true);
    expect(spike.position).toEqual(bed.position);
    expect(advance(161,{ altPressed:true }).contact).toBe('harpoon');
    view.dispose();
  });
});
