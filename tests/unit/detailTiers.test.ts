import * as T from 'three';
import { describe, expect, it } from 'vitest';
import { CAN_HEIGHT, CAN_RADIUS, EYE_HEIGHT, GameSim, listParts, resolveWeapon, STARTERS,
  TABLE, unregisterPart, type WeaponId } from '../../src/sim';
import { DEFAULT_DETAIL, DETAIL_TIERS, initialDetail, isDetailTier } from '../../src/render/detailTier';
import { buildPartModel, countTriangles, createRevolverFrame, createRifleFrame, createSpearFrame, registerAttachment,
  unregisterPartModel, WeaponAssembly, type BuiltPartModel, type DetailTier } from '../../src/render/weapons';
import { ViewmodelRenderer } from '../../src/render/viewmodelRenderer';
import { RenderMetrics, visibleTriangles } from '../../src/render/renderMetrics';
import { RangeScene } from '../../src/render/rangeScene';

const frames = { rifle: createRifleFrame, revolver: createRevolverFrame, spear: createSpearFrame };
const ids = Object.keys(frames) as WeaponId[];
const enhancements: DetailTier[] = ['2x','3x','10x'];
const ranges = { '2x': [9000,13000], '3x': [15000,22000], '10x': [45000,65000] } as const;

describe('runtime render tiers', () => {
  it('uses the selected default, accepts only exact URL values and rejects invalid tiers', () => {
    for (const tier of DETAIL_TIERS) expect(initialDetail('?foo=bar&detail=' + tier)).toBe(tier);
    for (const bad of ['2','10X','4x','constructor','']) {
      expect(isDetailTier(bad)).toBe(false);
      expect(initialDetail('?detail=' + bad)).toEqual(DEFAULT_DETAIL);
    }
  });

  it.each(ids)('preserves the %s sockets, eye and tip, including the one-handed pose', weapon => {
    const anchor = (node: T.Object3D) => node.getWorldPosition(new T.Vector3()).toArray();
    let stock: number[][] | undefined;
    let triangles = 0;
    for (const tier of DETAIL_TIERS) {
      const kit = new WeaponAssembly(frames[weapon](tier));
      const { frame } = kit;
      kit.fit(STARTERS[weapon]);
      expect(frame.tier).toBe(tier);
      const current = countTriangles(frame.root);
      expect(current).toBeGreaterThan(triangles);
      triangles = current;
      if (tier !== '1x') {
        const [low,high] = ranges[tier];
        expect(current, tier).toBeGreaterThanOrEqual(low);
        expect(current, tier).toBeLessThanOrEqual(high);
      }
      let draws = 0;
      frame.root.traverseVisible(o => { if (o instanceof T.Mesh) draws++; });
      expect(draws).toBeLessThanOrEqual(18);
      for (const solo of [false,true,false]) {
        frame.setDualWield(solo);
        const state = [...frame.sockets.values(), frame.adsEyeAnchor, kit.adsEyeAnchor, kit.muzzleTip].map(anchor);
        stock ??= state;
        expect(state).toEqual(stock);
        const visible = visibleTriangles(frame.root);
        if (solo && weapon !== 'revolver') expect(visible).toBeLessThan(current);
        else expect(visible).toEqual(current);
        expect(frame.root.getObjectByName('hand-right')!.visible).toBe(true);
      }
      kit.dispose();
    }
  });

  const mounts = (model: BuiltPartModel) => [model.adsEyeAnchor,model.frontCollar,model.muzzleTip,model.tipCarrier]
    .map(node => node && [node.position.toArray(), node.quaternion.toArray()]);
  it.each(listParts())('increases actual mesh detail for $id without moving its datums', ({ id, socket, weapon }) => {
    let triangles = 0;
    let original: ReturnType<typeof mounts> | undefined;
    for (const tier of DETAIL_TIERS) {
      const part = buildPartModel(id, tier);
      const { meta } = part;
      expect(meta).toMatchObject({ socket, weapon, triangleCount: countTriangles(part.root) });
      expect(meta.triangleCount, tier).toBeGreaterThan(triangles);
      triangles = meta.triangleCount;
      original ??= mounts(part);
      expect(mounts(part)).toEqual(original);
      expect(meta.localBounds.isEmpty()).toBe(false);
      const materials = new Set();
      let calls = 0;
      part.root.traverse(node => {
        if (!(node instanceof T.Mesh)) return;
        calls++;
        materials.add(node.material);
        for (const attribute of Object.values(node.geometry.attributes) as T.BufferAttribute[]) {
          expect(attribute.array.every(Number.isFinite)).toBe(true);
        }
      });
      expect(calls).toBeLessThanOrEqual(2);
      expect(materials.size).toBe(1);
      part.dispose();
    }
  });

  it('propagates tiers through a runtime attachment without editing any frame', () => {
    const id = 'detail_test_cap';
    const seen: DetailTier[] = [];
    try {
      registerAttachment({ id, weapon: 'rifle', socket: 6, name: 'Test cap', tier: 'C', origin: 'Rail',
        summary: 'Detail probe', stats: { alertRadius: 10, brakeDistance: 0, brakeTicks: 0 } }, kit => {
        seen.push(kit.tier);
        kit.pipe(0x808080, 0, 0, -12, 24, 24, kit.facets);
        return { muzzleTip: kit.anchor('tip', 0, 0, -24) };
      });
      for (const tier of DETAIL_TIERS) {
        const kit = new WeaponAssembly(createRifleFrame(tier));
        kit.fit(STARTERS.rifle.map((p, i) => i === 5 ? id : p));
        expect(kit.parts.get(6)!.root.parent?.parent).toBe(kit.parts.get(2)!.frontCollar);
        expect(kit.muzzleTip.position.z).toBeCloseTo(-0.024);
        kit.dispose();
      }
      expect(seen).toEqual(DETAIL_TIERS);
    } finally {
      unregisterPartModel(id);
      unregisterPart(id);
    }
  });

  it('rebuilds the yard once per tier and includes real instanced ballast in scene totals', () => {
    const range = new RangeScene();
    let size = visibleTriangles(range.scene);
    for (const tier of enhancements) {
      const previous = range.scene.getObjectByName('scrapyard')!;
      range.setDetailTier(tier);
      const ballast = range.scene.getObjectByName('rail-ballast') as T.InstancedMesh;
      expect(ballast.count).toBeGreaterThan(500);
      expect(visibleTriangles(ballast)).toEqual(ballast.count * ballast.geometry.attributes.position.count / 3);
      expect(previous.parent).toBeNull();
      expect(visibleTriangles(range.scene)).toBeGreaterThan(size);
      size = visibleTriangles(range.scene);
    }
    range.dispose();
  });

  it('reports nearest-rank p95, presentation FPS and draw submissions, skipping paused time', () => {
    const metrics = new RenderMetrics();
    const renderer = { info: { render: { triangles: 29, calls: 5 } } } as T.WebGLRenderer;
    const empty = new T.Scene();
    const report = () => metrics.snapshot('3x', renderer, empty, empty);
    metrics.record(1);
    for (let i = 1; i <= 180; i++) metrics.record(i*10+1);
    metrics.pause();
    metrics.record(6500);
    for (let i = 1; i <= 9; i++) metrics.record(6500+20*i);
    expect(report()).toMatchObject({ detailTier: '3x', submittedTriangles: 29, drawCalls: 5, p95Ms: 10, sampleCount: 180 });
    metrics.record(6700);
    expect(report().p95Ms).toEqual(20);
    expect(report().fps).toBeCloseTo(180000/1900);
    metrics.reset();
    expect(report()).toMatchObject({ p95Ms: 0, fps: 0, sampleCount: 0 });
  });
});

describe('all five firing-line sightlines', () => {
  it.each(DETAIL_TIERS)('%s clears each can through both lenses, including its outer edges', tier => {
    const view = new ViewmodelRenderer(tier);
    const state = new GameSim().getSnapshot();
    const rifle = state.weapon;
    const world = new T.PerspectiveCamera(82, 16/9, 0.025, 80);
    world.position.set(0,EYE_HEIGHT,0);
    world.lookAt(0,TABLE.max.y + CAN_HEIGHT/2,(TABLE.min.z + TABLE.max.z)/2);
    world.updateMatrixWorld();
    for (const sight of ['tube_sight','sawblade_sight']) {
      const result = resolveWeapon('rifle', STARTERS.rifle.map((id,i) => i === 4 ? sight : id));
      if (!result.ok) throw new Error(result.error);
      rifle.plan = result.value;
      Object.assign(rifle.plans, { rifle: result.value });
      rifle.ads = true;
      world.fov = sight === 'tube_sight' ? 82/3 : 82;
      for (const aspect of [4/3,16/9]) {
        world.aspect = aspect;
        world.updateProjectionMatrix();
        view.update(state, aspect, 1);
        expect(state.range.cans).toHaveLength(5);
        for (const { id, position } of state.range.cans) {
          for (const [dx,dy] of [[0,0],[-CAN_RADIUS,0],[CAN_RADIUS,0],[0,CAN_HEIGHT/2],[0,-CAN_HEIGHT/2]]) {
            const p = new T.Vector3(position.x+dx, position.y+CAN_HEIGHT/2+dy, position.z).project(world);
            const ray = new T.Raycaster();
            ray.setFromCamera(new T.Vector2(p.x,p.y),view.camera);
            const hits = ray.intersectObject(view.assembly.frame.root);
            expect(hits.length, [sight,id,aspect,dx,dy,hits[0]?.object.parent?.name].join(' ')).toBe(0);
          }
        }
      }

      // Only the muzzle inherits another fitting's transform. Exercise every
      // barrel × muzzle pair and rotate the independent sockets through all
      // their parts, so a new rail, magazine or tool cannot block a can.
      const sockets = STARTERS.rifle.map((_,i) => listParts({ weapon: 'rifle', socket: i+1 }));
      let variation = 0;
      for (const barrel of sockets[1]) for (const muzzle of sockets[5]) {
        const tuple = sockets.map(parts => parts[variation % parts.length].id);
        tuple[1] = barrel.id;
        tuple[4] = sight;
        tuple[5] = muzzle.id;
        variation++;
        const fit = resolveWeapon('rifle',tuple);
        if (!fit.ok) throw new Error(fit.error);
        rifle.plan = fit.value;
        rifle.plans.rifle = fit.value;
        view.update(state,world.aspect,1);
        for (const {id,position} of state.range.cans) {
          const p = new T.Vector3(position.x,position.y+CAN_HEIGHT/2,position.z).project(world);
          const ray = new T.Raycaster();
          ray.setFromCamera(new T.Vector2(p.x,p.y),view.camera);
          const hits = ray.intersectObject(view.assembly.frame.root);
          expect(hits.length, [...tuple,'can',id,hits[0]?.object.parent?.name].join(' ')).toEqual(0);
        }
      }
    }
    view.dispose();
  });
});
