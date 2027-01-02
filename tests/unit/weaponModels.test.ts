import * as T from 'three';
import { describe, expect, it, vi } from 'vitest';
import { GameSim, PARTS, STARTERS, resolveWeapon, type WeaponId } from '../../src/sim';
import { ViewmodelRenderer } from '../../src/render/viewmodelRenderer';
import { preloadRangeMaterials, surface } from '../../src/render/lowPolyFactory';
import { atlasRect, atlasSize } from '../../src/render/materials/textures';
import {
  buildPartModel, countTriangles, createRevolverFrame, createRifleFrame, createSpearFrame,
  ensureDefaultPartModelsRegistered, getPartModelFactory, listRegisteredPartModels, registerPartModel,
  WeaponAssembly,
} from '../../src/render/weapons';

const barrels = ['welded_pipe', 'split_chute', 'survey_barrel'];
const muzzles = ['whistle_cap', 'scrap_brake', 'choke_cone'];
const tools = ['rusted_harpoon', 'tow_hook', 'flame_lance', 'barrier_clamp'];
const catalog = {
  rifle: [
    ['bolt', 'ratchet', 'pile_driver'], barrels, ['box_mag', 'magnet_mag', 'drum_feed'],
    ['tubular_stock', 'spade_stock', 'spring_sling'],
    ['tube_sight', 'wire_cage', 'sawblade_sight', 'widows_mirror'], muzzles, tools,
  ],
  revolver: [
    ['gate_six', 'fan_wheel', 'slag_three', 'flash_drum'],
    ['stub_iron', 'ticket_punch', 'scrap_bell', 'counterweight'],
    ['rag_grip', 'knuckle_bow', 'palm_brake', 'ripcord_grip'],
  ],
  spear: [
    ['track_haft', 'piston_haft', 'slide_pole', 'dock_haft'],
    ['rusted_spike', 'stove_fork', 'crook_barb', 'breaker_wedge'],
  ],
};
const frames = { rifle: createRifleFrame, revolver: createRevolverFrame, spear: createSpearFrame };
const weapons = Object.keys(frames) as WeaponId[];
const models = weapons.flatMap(weapon => catalog[weapon].flatMap((ids, i) =>
  ids.map(id => ({ weapon, id, socket: i + 1 }))));

function meshes(root: T.Object3D) {
  const list: T.Mesh[] = [];
  root.traverse(node => { if (node instanceof T.Mesh) list.push(node); });
  return list;
}

describe('procedural weapon library', () => {
  it('registers the 43 designs once and matches all playable socket assignments', () => {
    ensureDefaultPartModelsRegistered();
    expect(listRegisteredPartModels().sort()).toEqual(models.map(m => m.id).sort());
    expect(models).toHaveLength(43);
    for (const [id, { weapon, socket }] of Object.entries(PARTS)) {
      expect(models).toContainEqual({ id, weapon, socket });
    }
  });

  it.each(models)('$id has a finite, correctly budgeted standalone mesh', ({ id, socket, weapon }) => {
    const part = buildPartModel(id);
    const { meta, root } = part;
    expect(meta).toMatchObject({ weapon, socket });
    expect(['Pipe', 'Rail', 'Flame', 'Salvage']).toContain(meta.origin);
    expect(meta.triangleCount).toBe(countTriangles(root));
    expect(meta.triangleCount).toBeGreaterThan(0);
    expect(meta.triangleCount).toBeLessThanOrEqual(weapon === 'rifle' ? 1600 : 1200);
    const size = meta.localBounds.getSize(new T.Vector3());
    expect(Math.min(...size.toArray())).toBeGreaterThan(0);
    expect(size.length()).toBeLessThan(2);
    expect(meshes(root).length).toBeLessThanOrEqual(2);
    expect(new Set(meshes(root).map(m => m.material)).size).toBe(1);
    for (const mesh of meshes(root)) {
      expect(mesh.material).toMatchObject({ flatShading: false, roughness: 1, metalness: 1, vertexColors: true });
      for (const attribute of Object.values(mesh.geometry.attributes)) {
        expect(attribute.array.every(Number.isFinite)).toBe(true);
      }
    }
    part.dispose();
  });

  it.each(weapons)('%s has only named mounts and stays under budget for any tuple', weapon => {
    const frame = frames[weapon]();
    const kit = new WeaponAssembly(frame);
    expect(frame.sockets.size).toBe(catalog[weapon].length);
    expect(countTriangles(frame.root)).toBeLessThanOrEqual(8000);
    let maxTriangles = countTriangles(frame.root);
    let maxCalls = meshes(frame.root).length;
    const heaviest = catalog[weapon].map((ids, i) => {
      const socket = frame.sockets.get(i + 1)!;
      expect(socket.name).toBe('socket_' + (i + 1));
      expect(socket.parent).toBe(frame.root);
      expect(socket.children).toHaveLength(0);
      const variants = ids.map(id => buildPartModel(id));
      variants.sort((a, b) => b.meta.triangleCount - a.meta.triangleCount);
      maxTriangles += variants[0].meta.triangleCount;
      maxCalls += Math.max(...variants.map(v => meshes(v.root).length));
      for (const v of variants) v.dispose();
      return variants[0].id;
    });
    kit.fit(heaviest);
    expect(countTriangles(frame.root)).toBe(maxTriangles);
    expect(maxTriangles).toBeLessThanOrEqual(20_000);
    expect(maxCalls).toBeLessThanOrEqual(18);
    frame.root.traverse(node => expect(node.scale.toArray()).toEqual([1, 1, 1]));
    kit.dispose();
  });

  it('counts both indexed and unindexed geometry', () => {
    const g = new T.BoxGeometry();
    const root = new T.Group().add(new T.Mesh(g), new T.Mesh(g.toNonIndexed()));
    expect(countTriangles(root)).toBe(24);
  });
});

describe('mating faces and clearances', () => {
  it('closes all four sides and the recessed roof of the empty 10× magwell', () => {
    const frame = createRifleFrame('10x');
    const socket = frame.sockets.get(3)!;
    expect(socket.position.toArray()).toEqual([0,-0.095,-0.055]);
    frame.root.updateMatrixWorld();
    // Probe the actual front-facing triangles from inside the throat. A
    // flat receiver floor, missing wall or reversed face must fail here.
    const ray = new T.Raycaster();
    const depth = (origin: number[], direction: number[]) => {
      ray.set(new T.Vector3().fromArray(origin).add(socket.position),new T.Vector3().fromArray(direction));
      return ray.intersectObject(frame.root)[0]?.distance ?? Infinity;
    };
    for (const x of [-0.055,-0.03,0,0.03,0.055]) {
      for (const z of [-0.07,-0.03,0,0.03,0.07]) {
        const roof = depth([x,-0.04,z],[0,1,0]);
        expect(roof).toBeGreaterThan(0.045);
        expect(roof).toBeLessThan(0.1);
      }
    }
    for (const y of [0.005,0.025,0.04]) {
      for (let i=0; i<48; i++) {
        const angle = Math.PI*i/24;
        const wall = depth([0,y,0],[Math.cos(angle),0,Math.sin(angle)]);
        expect(wall).toBeGreaterThan(0.046);
        expect(wall).toBeLessThan(0.11);
      }
    }
    new WeaponAssembly(frame).dispose();
  });

  it.each(catalog.rifle[2])('%s seats inside the 10× throat without crossing the guides', id => {
    const kit = new WeaponAssembly(createRifleFrame('10x'));
    const socket = kit.frame.sockets.get(3)!;
    kit.fit(STARTERS.rifle.map((part,i) => i === 2 ? id : part));
    const feed = kit.parts.get(3)!.root;
    expect(feed.parent).toBe(socket);
    expect(feed.position.length()).toBe(0);
    expect(socket.position.toArray()).toEqual([0,-0.095,-0.055]);
    const block = new T.Box3(), lips = new T.Box3();
    const vertex = new T.Vector3();
    feed.updateWorldMatrix(true,true);
    for (const mesh of meshes(feed)) {
      const relative = feed.matrixWorld.clone().invert().multiply(mesh.matrixWorld);
      const pos = mesh.geometry.getAttribute('position');
      for (let i=0; i<pos.count; i++) {
        vertex.fromBufferAttribute(pos,i).applyMatrix4(relative);
        if (vertex.y > -0.024) block.expandByPoint(vertex);
        if (vertex.y > 0.01) lips.expandByPoint(vertex);
      }
    }
    for (const s of [-1,1]) {
      const edge = s < 0 ? block.min : block.max;
      expect(edge.x*s).toBeCloseTo(0.06,5);
      expect(edge.z*s).toBeCloseTo(0.077,5);
    }
    expect(lips.max.y).toBeCloseTo(0.026,5);
    expect(Math.max(-lips.min.x,lips.max.x)).toBeLessThan(0.0475);
    kit.dispose();
  });

  it.each(barrels)('%s ends in a straight 40 × Ø50 mm boss on the bore axis', id => {
    const part = buildPartModel(id);
    const collar = part.frontCollar!;
    expect(collar.parent).toBe(part.root);
    expect(collar.position.x).toBeCloseTo(0, 5);
    expect(collar.position.y).toBeCloseTo(0, 5);
    expect(collar.position.z).toBeCloseTo(part.meta.localBounds.min.z, 5);
    expect(collar.quaternion.equals(new T.Quaternion())).toBe(true);
    const atFace = new Set<string>();
    const atShoulder = new Set<string>();
    let radius = 0;
    for (const mesh of meshes(part.root)) {
      const pos = mesh.geometry.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const z = pos.getZ(i) - collar.position.z;
        if (z > 0.040001) continue;
        const x = pos.getX(i), y = pos.getY(i);
        const r = Math.hypot(x, y);
        radius = Math.max(radius, r);
        if (r < 0.024999) continue;
        const key = Math.round(x * 1e5) + ',' + Math.round(y * 1e5);
        if (Math.abs(z) < 1e-6) atFace.add(key);
        if (Math.abs(z - 0.04) < 1e-6) atShoulder.add(key);
      }
    }
    expect(radius).toBeCloseTo(0.025, 6);
    expect(atFace.size).toBe(12);
    expect(atShoulder).toEqual(atFace);
    part.dispose();
  });

  it.each([...muzzles, ...catalog.revolver[1]])('%s sits flush and reports its actual leading edge', id => {
    const part = buildPartModel(id);
    expect(part.meta.localBounds.max.z).toBeCloseTo(0, 6);
    expect(part.muzzleTip!.position.z).toBeCloseTo(part.meta.localBounds.min.z, 6);
    expect(part.muzzleTip!.position.x).toBe(0);
    expect(part.muzzleTip!.position.y).toBe(0);
    part.dispose();
  });

  it.each(tools)('%s clears every barrel/muzzle by at least 5 mm on its own rail', tool => {
    const kit = new WeaponAssembly(createRifleFrame());
    const rail = kit.frame.sockets.get(7)!;
    const original = rail.position.clone();
    for (const barrel of barrels) for (const muzzle of muzzles) {
      const ids: string[] = [...STARTERS.rifle];
      ids[1] = barrel;
      ids[5] = muzzle;
      ids[6] = tool;
      kit.fit(ids);
      const bore = kit.parts.get(2)!;
      const tip = kit.parts.get(6)!;
      expect(rail.parent).toBe(kit.frame.root);
      expect(rail.position).toEqual(original);
      expect(kit.parts.get(7)!.root.parent).toBe(rail);
      expect(tip.root.parent?.parent).toBe(bore.frontCollar);
      kit.frame.root.updateMatrixWorld();
      expect(tip.root.matrixWorld).toEqual(bore.frontCollar!.matrixWorld);
      expect(kit.muzzleTip).toBe(tip.muzzleTip);
      const envelope = new T.Box3().setFromObject(bore.root, true);
      const auxiliary = new T.Box3().setFromObject(rail, true);
      expect(envelope.min.x - auxiliary.max.x).toBeGreaterThanOrEqual(0.005);
    }
    kit.dispose();
  });

  it('leaves daylight through the magnet and solid material around its opening', () => {
    const part = buildPartModel('magnet_mag');
    const hits = (x: number) => new T.Raycaster(new T.Vector3(x, -1, 0), new T.Vector3(0, 1, 0))
      .intersectObject(part.root);
    expect(hits(0)).toHaveLength(0);
    expect(hits(0.04)).toHaveLength(0);
    expect(hits(0.07).length).toBeGreaterThan(0);
    part.dispose();
  });
});

describe('runtime assembly', () => {
  it('reparents a custom muzzle atomically, retaining its resources until removal', () => {
    const kit = new WeaponAssembly(createRifleFrame());
    const id = 'test_custom_muzzle';
    const onDispose = vi.fn();
    registerPartModel(id, ({ kit: k }) => {
      k.pipe(0x333333, 0, 0, -50, 25, 100);
      return { weapon: 'rifle', socket: 6, origin: 'Rail', muzzleTip: k.anchor('muzzleTip', 0, 0, -100),
        hooks: { dispose: onDispose } };
    });
    expect(() => registerPartModel(id, getPartModelFactory(id)!)).toThrow(/Duplicate/);
    const ids: string[] = [...STARTERS.rifle];
    ids[5] = id;
    kit.fit(ids);
    const custom = kit.parts.get(6)!;
    const geometry = vi.spyOn(meshes(custom.root)[0].geometry, 'dispose');
    for (const barrel of barrels) {
      ids[1] = barrel;
      kit.fit(ids);
      expect(kit.parts.get(6)).toBe(custom);
      expect(custom.root.parent?.parent).toBe(kit.parts.get(2)!.frontCollar);
      expect(geometry).not.toHaveBeenCalled();
    }
    kit.fit(STARTERS.rifle);
    kit.dispose();
    expect(onDispose).toHaveBeenCalledTimes(1);
    expect(geometry).toHaveBeenCalledTimes(1);
  });

  it('rejects bad tuples before disturbing mounted hardware', () => {
    const kit = new WeaponAssembly(createRifleFrame());
    kit.fit(STARTERS.rifle);
    const old = [...kit.parts.values()];
    expect(() => kit.fit([])).toThrow(/Incomplete/);
    for (const id of ['bogus', 'bolt', 'stub_iron']) {
      expect(() => kit.fit(['ratchet', id, ...STARTERS.rifle.slice(2)])).toThrow();
      expect([...kit.parts.values()].every((model, i) => model === old[i])).toBe(true);
    }
    registerPartModel('missing_collar', () => ({ weapon: 'rifle', socket: 2, origin: 'Rail' }));
    expect(() => kit.fit(['bolt', 'missing_collar', ...STARTERS.rifle.slice(2)])).toThrow(/frontCollar/);
    expect(kit.parts.get(6)!.root.parent?.parent).toBe(old[1].frontCollar);
    kit.dispose();
  });

  it.each([['sawblade_sight', surface.saw], ['widows_mirror', surface.kin]] as const)(
    'maps the %s stencil without a canvas upload and releases shared maps once', async (id, slot) => {
      const createElement = vi.fn();
      vi.stubGlobal('document', { createElement });
      vi.stubGlobal('Image', class { async decode() {} });
      await preloadRangeMaterials();
      const model = buildPartModel(id);
      const { x, y, width, height } = atlasRect(slot);
      const corners = new Set<number>();
      for (const mesh of meshes(model.root)) {
        const uv = mesh.geometry.attributes.uv;
        for (let i=0; i<uv.count; i++) {
          const u = Math.round(uv.getX(i)*atlasSize) - x;
          const v = Math.round((1-uv.getY(i))*atlasSize) - y;
          if ((u === 0 || u === width) && (v === 0 || v === height)) corners.add(2*u/width + v/height);
        }
      }
      expect(corners.size).toBe(4);
      expect(createElement).not.toHaveBeenCalled();
      const material = meshes(model.root)[0].material as T.MeshStandardMaterial;
      expect(material.bumpMap).toBeNull();
      expect(material.roughnessMap).toBe(material.aoMap);
      expect(material.roughnessMap).toBe(material.metalnessMap);
      expect(material.normalMap).not.toBe(material.roughnessMap);
      const neighbour = buildPartModel('bolt');
      expect((meshes(neighbour.root)[0].material as T.MeshStandardMaterial).map).toBe(material.map);
      const map = vi.spyOn(material.map!, 'dispose');
      const mask = vi.spyOn(material.roughnessMap!, 'dispose');
      const normal = vi.spyOn(material.normalMap!, 'dispose');
      const paint = vi.spyOn(material, 'dispose');
      model.dispose();
      model.dispose();
      expect(map).not.toHaveBeenCalled();
      expect(mask).not.toHaveBeenCalled();
      neighbour.dispose();
      for (const release of [map, mask, normal, paint]) expect(release).toHaveBeenCalledTimes(1);
    });

  it.each([['bolt', 'elbow'], ['pile_driver', 'cheek-piston']])(
    'cycles the %s mechanism without disturbing the mount', (id, node) => {
      const part = buildPartModel(id);
      const mechanism = part.root.getObjectByName(node)!;
      const start = mechanism.position.clone();
      const state = new GameSim().getSnapshot().weapon;
      state.cycleTicks = state.plans.rifle.cycleTicks / 2;
      part.hooks!.update!(state, 1 / 60);
      expect(mechanism.position.z).toBeGreaterThan(start.z + 0.1);
      expect(part.root.position.length()).toBe(0);
      state.cycleTicks = 0;
      part.hooks!.update!(state, 1 / 60);
      expect(mechanism.position.z).toBeCloseTo(start.z);
      part.dispose();
    });

  it('stops spinning the hot ratchet during a jam', () => {
    const part = buildPartModel('ratchet');
    const wheel = part.root.getObjectByName('ratchet-wheel')!;
    const state = new GameSim().getSnapshot().weapon;
    state.cycleTicks = 1;
    part.hooks!.update!(state, 1 / 60);
    const angle = wheel.rotation.z;
    expect(angle).toBeGreaterThan(0);
    state.jamTicks = 48;
    part.hooks!.update!(state, 1 / 60);
    expect(wheel.rotation.z).toBe(angle);
    expect((meshes(wheel)[0].material as T.MeshStandardMaterial).emissiveIntensity).toBeGreaterThan(0);
    part.dispose();
  });

  it('uses the fitted tip in the renderer, including mid-fit preview and cancellation', () => {
    const renderer = new ViewmodelRenderer();
    const s = new GameSim().getSnapshot();
    renderer.update(s, 16 / 9, 0);
    const initial = renderer.muzzle.clone();
    s.weapon.fit = { weapon: 'rifle', socket: 6, partId: 'scrap_brake', ends: 18, ticks: 9 };
    renderer.update(s, 16 / 9, 0);
    const preview = renderer.muzzle.clone();
    s.weapon.fit.partId = 'whistle_cap';
    renderer.update(s, 16 / 9, 0);
    expect(renderer.muzzle.x).not.toBeCloseTo(preview.x, 5);
    s.weapon.fit = null;
    renderer.update(s, 16 / 9, 0);
    expect(renderer.muzzle).toEqual(initial);
    const release = vi.spyOn(T.BufferGeometry.prototype, 'dispose');
    renderer.dispose();
    expect(release).toHaveBeenCalledTimes(17); // three frames, five hands, hammer, seven parts and bolt
  });
});

describe('first-person poses', () => {
  it.each(weapons)('%s has a gripping hand and retains its socket transforms in dual mode', weapon => {
    const kit = new WeaponAssembly(frames[weapon]());
    const { root, sockets } = kit.frame;
    const positions = [...sockets.values()].map(s => s.position.clone());
    const right = root.getObjectByName('hand-right')!;
    expect(meshes(right).length).toBeGreaterThan(0);
    const original = right.position.clone();
    const left = root.getObjectByName('hand-left');
    if (weapon !== 'revolver') {
      expect(left?.visible).toBe(true);
      expect(meshes(left!).length).toBeGreaterThan(0);
    }
    kit.frame.setDualWield(true);
    expect(right.visible).toBe(true);
    if (left) expect(left.visible).toBe(false);
    if (weapon === 'spear') expect(right.position.z).toBeLessThan(original.z);
    kit.frame.setDualWield(false);
    if (left) expect(left.visible).toBe(true);
    expect(right.position).toEqual(original);
    expect([...sockets.values()].map(s => s.position)).toEqual(positions);
    kit.dispose();
  });

  const combinations = [
    ...catalog.rifle[4].flatMap(sight => catalog.rifle[0].flatMap(receiver => catalog.rifle[3].map(stock => ({
      weapon: 'rifle' as const, sight, receiver, stock,
      ids: [receiver, 'welded_pipe', 'box_mag', stock, sight, 'whistle_cap', 'rusted_harpoon'],
    })))),
    ...catalog.revolver[1].flatMap(sight => catalog.revolver[0].map(receiver => ({
      weapon: 'revolver' as const, sight, receiver, stock: 'rag_grip', ids: [receiver, sight, 'rag_grip'],
    }))),
  ];
  it.each(combinations)('centers $sight with $receiver and $stock without clipping', ({ weapon, ids }) => {
    const view = new ViewmodelRenderer();
    const s = new GameSim().getSnapshot();
    const plan = resolveWeapon(weapon, ids);
    if (!plan.ok) throw new Error(plan.error);
    s.weapon.active = weapon;
    s.weapon.plan = plan.value;
    Object.assign(s.weapon.plans, { [weapon]: plan.value });
    s.weapon.ads = true;
    s.weapon.planted = ids.includes('spade_stock');
    s.player.velocity.x = 3;
    view.update(s, 16 / 9, 1);
    const { frame, adsEyeAnchor, sight } = view.assembly;
    expect(sight!.adsEyeAnchor).toBe(adsEyeAnchor);
    const camera = view.camera;
    expect(camera.near).toBe(0.012);
    const center = adsEyeAnchor.getWorldPosition(new T.Vector3()).project(camera);
    expect(Math.hypot(center.x, center.y)).toBeLessThan(0.01);
    expect(Math.abs(center.z)).toBeLessThan(1);
    for (const mesh of meshes(frame.root)) {
      mesh.geometry.computeBoundingBox();
      const toView = new T.Matrix4().multiplyMatrices(camera.matrixWorldInverse, mesh.matrixWorld);
      const bounds = mesh.geometry.boundingBox!.clone().applyMatrix4(toView);
      expect(bounds.max.z).toBeLessThan(-camera.near - 0.005);
      expect(bounds.max.z).toBeLessThanOrEqual(-0.05);
    }
    if (sight!.id === 'tube_sight') {
      // Sight picture at the firing line, including the two outermost cans.
      for (const x of [-1.7, -0.84, 0, 0.84, 1.7]) {
        const ray = new T.Raycaster();
        const halfHeight = 8 * Math.tan(T.MathUtils.degToRad(82 / 3 / 2));
        ray.setFromCamera(new T.Vector2(x / (halfHeight * camera.aspect), 0.01), camera);
        expect(ray.intersectObject(frame.root)).toHaveLength(0);
      }
    }
    view.dispose();
  });

  it('uses a frame fallback when a runtime sight omits its eye datum', () => {
    const kit = new WeaponAssembly(createRifleFrame());
    registerPartModel('test_plain_sight', ({ kit: k }) => {
      k.box(0x494745, 0, 30, 0, 20, 60, 5);
      return { weapon: 'rifle', origin: 'Rail', socket: 5 };
    });
    const ids: string[] = [...STARTERS.rifle];
    ids[4] = 'test_plain_sight';
    kit.fit(ids);
    expect(kit.adsEyeAnchor).toBe(kit.frame.adsEyeAnchor);
    kit.dispose();
  });

  it('kicks the Pile Driver once per volley and locks the ram at the end of its cycle', () => {
    const view = new ViewmodelRenderer();
    const s = new GameSim().getSnapshot();
    const result = resolveWeapon('rifle', ['pile_driver', ...STARTERS.rifle.slice(1)]);
    if (!result.ok) throw new Error(result.error);
    s.weapon.plan = s.weapon.plans.rifle = result.value;
    view.update(s, 16 / 9, 0);
    const root = view.assembly.frame.root;
    const ram = root.getObjectByName('cheek-piston')!;
    const rest = root.position.z, start = ram.position.z;
    s.range.totalShots++;
    s.weapon.cycleTicks = 40;
    view.update(s, 16 / 9, 1 / 60);
    expect(root.position.z - rest).toBeCloseTo(0.13);
    expect(root.rotation.x).toBeCloseTo(0.18);
    expect(ram.position.z - start).toBeGreaterThan(0.16);
    s.weapon.cycleTicks = 0;
    view.update(s, 16 / 9, 40 / 60);
    expect(root.position.z).toBeCloseTo(rest);
    expect(ram.position.z).toBeCloseTo(start);
    view.dispose();
  });
});

describe('movement and action timing', () => {
  it('cants on sprint and dips on landing, respecting reduced shake', () => {
    const view = new ViewmodelRenderer();
    const state = new GameSim().getSnapshot();
    view.update(state, 16 / 9, 1);
    const root = view.assembly.frame.root;
    const rest = root.position.clone();
    state.player.sprinting = true;
    state.player.velocity.z = -6.1;
    view.update(state, 16 / 9, 0.3);
    expect(root.rotation.z).toBeLessThan(-0.25);
    state.player.grounded = false;
    state.player.sprinting = false;
    state.player.velocity.z = 0;
    view.update(state, 16 / 9, 0.6);
    state.player.grounded = true;
    view.update(state, 16 / 9, 1 / 60);
    expect(root.position.y).toBeLessThan(rest.y - 0.05);
    state.reducedShake = state.player.sprinting = true;
    state.player.velocity.z = -6.1;
    view.update(state, 16 / 9, 1 / 60);
    expect(root.position).toEqual(rest);
    expect(root.rotation.z).toBeCloseTo(0);
    view.dispose();
  });

  it('raises the bolt before pulling it back and closes before locking', () => {
    const part = buildPartModel('bolt');
    const handle = part.root.getObjectByName('elbow')!;
    const w = new GameSim().getSnapshot().weapon;
    const step = (remaining: number) => {
      w.cycleTicks = remaining;
      part.hooks!.update!(w, 1 / 60);
    };
    const closed = handle.position.z;
    step(44);
    expect(handle.rotation.z).toBeLessThan(-0.8);
    expect(handle.position.z).toBeCloseTo(closed);
    step(29);
    expect(handle.position.z).toBeGreaterThan(closed + 0.15);
    step(12);
    expect(handle.position.z).toBeCloseTo(closed);
    expect(handle.rotation.z).toBeLessThan(-0.8);
    step(0);
    expect(handle.rotation.z).toBeCloseTo(0);
    part.dispose();
  });

  it.each(catalog.spear[1])('guides %s to the reticle at contact even when windup frames are skipped', tip => {
    const sim = new GameSim();
    sim.jumpToState('at-vise');
    expect(sim.dockVise()).toBe(true);
    expect(sim.equipBenchPart('spear', 1, 'slide_pole').ok).toBe(true);
    sim.undockVise();
    if (tip !== 'rusted_spike') {
      expect(sim.equipFieldPart('spear', 2, tip).ok).toBe(true);
      for (let i = 0; i < 18; i++) sim.step();
    }
    sim.step({ switchTo: 'spear' });
    const plan = sim.getSnapshot().weapon.plans.spear;
    for (let i = 0; i < plan.drawTicks; i++) sim.step();
    for (let i = 0; i < plan.chargeTicks; i++) sim.step({ primaryHeld: true });
    sim.step({ primaryReleased: true });
    for (let i = 0; i < plan.contactTicks; i++) sim.step();
    const view = new ViewmodelRenderer();
    for (const aspect of [16 / 9, 4 / 3]) {
      view.update(sim.getSnapshot(), aspect, 1 / 30);
      expect(view.assembly.muzzleTip).not.toBe(view.assembly.frame.root);
      expect(view.muzzle.x).toBeCloseTo(0, 6);
      expect(view.muzzle.y).toBeCloseTo(0, 6);
      expect(view.muzzle.z).toBeLessThan(1);
      expect(view.assembly.parts.get(1)!.tipCarrier!.position.z).toBeCloseTo(-0.7);
    }
    const recovery = sim.getSnapshot().weapon.lockTicks;
    for (let i = 0; i < recovery; i++) sim.step();
    view.update(sim.getSnapshot(), 16 / 9, 1 / 60);
    expect(view.assembly.parts.get(1)!.tipCarrier!.position.z).toBeCloseTo(0);
    view.dispose();
  });

  it('braces the spear, hits full reach on contact, then recovers', () => {
    const sim = new GameSim();
    const view = new ViewmodelRenderer();
    const advance = (input = {}) => {
      sim.step(input);
      const s = sim.getSnapshot();
      view.update(s, 16 / 9, 1 / 60);
      return s.weapon;
    };
    let w = advance({ switchTo: 'spear' });
    for (let i = 0; i < w.plan.drawTicks; i++) advance();
    const root = view.assembly.frame.root;
    const rest = root.position.z;
    advance({ primaryPressed: true, primaryHeld: true });
    for (let i = 0; i < w.plans.spear.chargeTicks; i++) advance({ primaryHeld: true });
    expect(root.position.z).toBeGreaterThan(rest + 0.12);
    w = advance();
    expect(w.thrust?.heavy).toBe(true);
    for (let i = 0; i < w.plans.spear.contactTicks; i++) advance();
    expect(root.position.z).toBeCloseTo(rest - 0.66, 2);
    for (let i = 0; i < 60; i++) advance();
    expect(root.position.z).toBeCloseTo(rest);
    view.setDualWield(true);
    expect(root.getObjectByName('hand-left')!.visible).toBe(false);
    view.dispose();
  });
});
