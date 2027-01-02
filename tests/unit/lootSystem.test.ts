import * as T from 'three';
import { describe, expect, it, vi } from 'vitest';
import { LootRenderer } from '../../src/render/lootRenderer';
import { LootSim, LootTable, type Drop } from '../../src/sim/loot';
import { EYE_HEIGHT, rampHeight } from '../../src/sim/movement/movementSim';
import { ANNEX_RAIL, ANNEX_SOLIDS, CATWALK, CATWALK_RAMP, COVER, PIT } from '../../src/sim/range/annexGeometry';
import { type SimEvent, type Vec3 } from '../../src/sim/types';
import { getPart, listParts, STARTERS } from '../../src/sim/weapons/catalog';
import { WeaponSim } from '../../src/sim/weapons/weaponSim';

const starters = Object.values(STARTERS).flat();
const all = listParts().map(p => p.id);
const yard = { x: 32, y: 0, z: -3 };
const away = { x: 20, y: 0, z: 2 };
const eye = (p: Vec3) => ({ ...p, y: p.y + EYE_HEIGHT });
const mounted = (w: WeaponSim) => Object.values(w.getSnapshot().plans).flatMap(p => p.partIds);

function settle(loot: LootSim, weapons: WeaponSim) {
  let clatters = 0;
  for (let tick = 1; tick <= 120; tick++) {
    loot.step(tick, away, eye(away), 0, 0, 0, weapons, []);
    clatters += loot.clatters;
  }
  return clatters;
}

function aim(loot: LootSim, weapons: WeaponSim, target: Vec3, from = { ...target, z: target.z + 1 }) {
  const x = from.x - target.x, z = from.z - target.z;
  loot.step(121, from, eye(from), Math.atan2(x, z), Math.atan2(target.y - eye(from).y, Math.hypot(x, z)), 0, weapons, []);
  return loot.getSnapshot().focus;
}

function part(loot: LootSim, id: string) {
  return loot.getSnapshot().drops.find(d => d.kind === 'part' && d.partId === id)!;
}

function take(loot: LootSim, weapons: WeaponSim, id: string, origin = yard) {
  loot.drop(origin, [id], true, mounted(weapons));
  settle(loot, weapons);
  expect(aim(loot, weapons, part(loot, id).position)?.partId).toBe(id);
  expect(loot.pickup(weapons, [])?.partId).toBe(id);
}

describe('salvage pools', () => {
  it('prefers useful carried hardware first, biases repeat kills and includes all 43 parts', () => {
    const seen = new Set<string>();
    let drops = 0, carried = 0;
    const owned = new Set<string>(starters);
    for (let i = 0; i < 250; i++) {
      const table = new LootTable('bias-' + i);
      const first = table.roll(['bolt','tow_hook','invalid'], false, owned);
      if (first.length) expect(first).toEqual(['tow_hook']);
      for (let j = 0; j < 32; j++) {
        const [id] = table.roll(['tow_hook'], false, owned);
        if (id) {
          drops++;
          seen.add(id);
          if (id === 'tow_hook') carried++;
        }
      }
    }
    expect(seen).toEqual(new Set(all));
    expect(seen.size).toBe(43);
    expect(drops / 8000).toBeGreaterThan(0.18);
    expect(drops / 8000).toBeLessThan(0.25);
    expect(carried / drops).toBeGreaterThan(0.73);
    expect(carried / drops).toBeLessThan(0.83);
  });

  it.each(['starter','rifle','collector'])('prioritizes useful candidates during droughts for the %s cohort', cohort => {
    let total = 0, useful = 0, longest = 0;
    const initial = cohort === 'collector' ? all.filter(id => id !== 'tow_hook')
      : cohort === 'rifle' ? [...starters, ...listParts({ weapon: 'rifle' }).map(p => p.id)] : starters;
    for (let i = 0; i < 200; i++) {
      const table = new LootTable('cohort-' + i);
      const owned = new Set<string>(initial);
      // Fixed inventories isolate eligibility changes from player choice.
      let dry = 0;
      for (let j = 0; j < 24; j++) {
        const [id] = table.roll(['bolt','ratchet','stove_fork'], false, owned);
        if (id) total++;
        if (id && (dry >= 3 || !j)) expect(owned.has(id)).toBe(false);
        if (id && !owned.has(id)) {
          useful++;
          dry = 0;
        } else dry++;
        longest = Math.max(longest, dry);
      }
      expect(table.pity).toBe(dry);
    }
    expect(longest).toBeGreaterThan(3);
    expect(total / 4800).toBeGreaterThan(0.10);
    expect(total / 4800).toBeLessThan(0.30);
    expect(useful / total).toBeGreaterThan(0.45);
  });

  it('TEST supplies both actions until a pool runs out, and never invents a part', () => {
    const table = new LootTable('test');
    const owned = new Set<string>(starters);
    while (owned.size < all.length) {
      const modes = new Set(listParts().filter(p => !owned.has(p.id)).map(p => p.mode));
      const parts = table.roll(['tow_hook','ratchet'], true, owned);
      if (table.kills === 1) expect(parts).toEqual(['tow_hook','ratchet']);
      expect(parts.map(id => getPart(id)!.mode).sort()).toEqual([...modes].sort());
      for (const id of parts) {
        expect(owned.has(id)).toBe(false);
        owned.add(id);
      }
    }
    expect(table.roll([], true, owned)).toEqual([]);
    expect(table.partsDropped).toBe(31);
    expect(table.pity).toBe(0);
  });
});

describe('physical salvage', () => {
  it('replays the fountain, tumbles, clatters only at first impact and sleeps without interpolation drift', () => {
    const run = () => {
      const loot = new LootSim('fountain'), weapons = new WeaponSim();
      loot.drop(yard, ['ratchet'], true, starters);
      const start = loot.getSnapshot();
      loot.step(0, away, eye(away), 0, 0, 0, weapons, []);
      const airborne = loot.getSnapshot();
      expect(airborne.drops[0].previousPosition).toEqual(start.drops[0].position);
      expect(airborne.drops[0].rotation).not.toEqual(start.drops[0].rotation);
      expect(airborne.drops[0].position.y).toBeGreaterThan(start.drops[0].position.y);
      expect(settle(loot, weapons)).toBe(3);
      expect(loot.clatters).toBe(0);
      const result = loot.getSnapshot();
      for (const d of result.drops) {
        expect(d.position).toEqual(d.previousPosition);
        expect(d).toMatchObject({ settled: true, position: { y: 0 }, velocity: { x: 0, y: 0, z: 0 } });
        expect(d.bounces).toBeGreaterThan(1);
      }
      return result;
    };
    expect(run()).toEqual(run());
  });

  it('keeps drops on accessible ground, the ramp or the catwalk after edge and cover deaths', () => {
    const weapons = new WeaponSim(), loot = new LootSim('obstacles');
    for (const origin of [{ x: 18.01, y: 0, z: 4 }, { x: 45.95, y: 0, z: -17.95 },
      { x: 43, y: 2.35, z: -15 }, { x: 40, y: 2.35, z: -14.05 }, { x: 44, y: rampHeight(CATWALK_RAMP,-10), z: -10 },
      ...[...COVER, ANNEX_RAIL].map(b => ({ x: b.min.x, y: 0, z: b.max.z + 0.1 }))]) {
      for (let i = 0; i < 5; i++) loot.drop(origin, [], true, starters);
    }
    settle(loot, weapons);
    for (const d of loot.getSnapshot().drops) {
      const p = d.position;
      expect(d.settled).toBe(true);
      expect(p.x).toBeGreaterThan(PIT.left);
      expect(p.x).toBeLessThan(PIT.right);
      expect(p.z).toBeGreaterThan(PIT.front);
      expect(p.z).toBeLessThan(PIT.back);
      let height = 0;
      for (const b of ANNEX_SOLIDS) {
        if (p.x < b.min.x || p.x > b.max.x || p.z < b.min.z || p.z > b.max.z) continue;
        expect([CATWALK, CATWALK_RAMP]).toContain(b);
        height = b === CATWALK ? b.max.y : rampHeight(CATWALK_RAMP, p.z);
      }
      expect(p.y).toBeCloseTo(height);
    }
  });
});

describe('interaction and inventory', () => {
  it('checks the reticle, line of sight and two-metre reach before an 18-tick field fit', () => {
    const weapons = new WeaponSim(), loot = new LootSim('focus');
    loot.drop(yard, ['tow_hook'], true, starters);
    settle(loot, weapons);
    const p = part(loot, 'tow_hook').position;
    expect(aim(loot, weapons, p, { ...p, z: p.z + 2.01 })).toBeNull();
    const from = { ...p, z: p.z + 1 };
    loot.step(121, from, eye(from), Math.PI, -Math.PI / 4, 0, weapons, []);
    expect(loot.pickup(weapons, [])).toBeNull();
    expect(aim(loot, weapons, p, { ...p, z: p.z + 2 })).toMatchObject({ owned: false, socket: 7 });
    const events: SimEvent[] = [];
    expect(loot.pickup(weapons, events)).toEqual({ partId: 'tow_hook', socket: 7, weapon: 'rifle' });
    expect(loot.pickup(weapons, events)).toBeNull();
    expect(weapons.getSnapshot().fit?.ticks).toBe(18);
    weapons.step({}, 17, 0, 0, events);
    expect(weapons.rifle.partIds[6]).toBe('rusted_harpoon');
    weapons.step({}, 18, 0, 0, events);
    expect(weapons.rifle.partIds[6]).toBe('tow_hook');
    expect(events).toContainEqual(expect.objectContaining({ type: 'partSwapped', partId: 'tow_hook', tick: 18 }));
    loot.clear();
    expect(loot.getSnapshot()).toMatchObject({ drops: [], kills: 0, pity: 0, partsDropped: 0, focus: null });
    expect(loot.getSnapshot().roll).toEqual(expect.arrayContaining(['tow_hook', 'rusted_harpoon']));
  });

  it('blocks both focus and a moving magnet behind the rail', () => {
    const loot = new LootSim('rail'), weapons = new WeaponSim();
    loot.drop({ x: 35, y: 0, z: -0.65 }, ['ratchet'], true, all.filter(id => id !== 'ratchet'));
    settle(loot, weapons);
    const p = part(loot, 'ratchet').position;
    expect(p.z).toBeLessThan(ANNEX_RAIL.min.z);
    const from = { ...p, z: p.z + 1.98 };
    expect(aim(loot, weapons, p, from)).toBeNull();
    expect(loot.pickup(weapons, [])).toBeNull();
    weapons.equip('rifle', 3, 'magnet_mag', 'field', []);
    weapons.step({}, 18, 0, 0, []);
    const ammo = loot.getSnapshot().drops.find(d => d.kind === 'ammo')!.position;
    const behind = { ...ammo, z: ammo.z + 2.99 };
    const events: SimEvent[] = [];
    loot.step(122, behind, eye(behind), 0, 0, 2, weapons, events);
    expect(events).toHaveLength(0);
    loot.step(123, ammo, eye(ammo), 0, 0, 2, weapons, events);
    expect(events[0]).toMatchObject({ type: 'ammoPickup', rounds: 6, magnet: true });
  });

  it.each(['ratchet','tow_hook'])('keeps duplicate %s hardware on the ground after acquisition', id => {
    const loot = new LootSim(id), weapons = new WeaponSim();
    loot.drop({ ...yard, x: 22 }, [id], true, starters);
    take(loot, weapons, id);
    const p = part(loot, id).position;
    expect(aim(loot, weapons, p)).toMatchObject({ partId: id, owned: true });
    const before = loot.getSnapshot();
    expect(loot.pickup(weapons, [])).toBeNull();
    expect(loot.getSnapshot()).toEqual(before);
  });

  it('rechecks newly installed gear and leaves it on the ground, even when it is absent from the roll', () => {
    const loot = new LootSim('installed'), weapons = new WeaponSim();
    loot.drop(yard, ['ratchet'], true, starters);
    settle(loot, weapons);
    const p = part(loot, 'ratchet').position;
    expect(aim(loot, weapons, p)?.owned).toBe(false);
    weapons.equip('rifle', 1, 'ratchet', 'bench', []);
    expect(loot.pickup(weapons, [])).toBeNull();
    expect(aim(loot, weapons, p)?.owned).toBe(true);
    expect(loot.getSnapshot().satchel).toEqual([]);
  });

  it('retains a fitting acquired with busy hands without replacing a pending action', () => {
    const loot = new LootSim('busy'), weapons = new WeaponSim();
    weapons.step({ switchTo: 'spear' }, 1, 0, 0, []);
    take(loot, weapons, 'tow_hook');
    expect(loot.getSnapshot().roll).toContain('tow_hook');
    expect(weapons.getSnapshot().fit).toBeNull();
    expect(weapons.rifle.partIds[6]).toBe('rusted_harpoon');
  });

  it('exchanges in place only on success and physically ejects the oldest spare on overflow', () => {
    const loot = new LootSim('satchel'), weapons = new WeaponSim(), events: SimEvent[] = [];
    take(loot, weapons, 'ratchet');
    loot.clear();
    take(loot, weapons, 'fan_wheel');
    weapons.step({ switchTo: 'spear' }, 1, 0, 0, events);
    expect(loot.install('ratchet', weapons, events)).toBe(false);
    expect(loot.install('bolt', weapons, events)).toBe(false);
    expect(loot.getSnapshot().satchel).toEqual(['ratchet','fan_wheel']);
    weapons.step({}, 20, 0, 0, events);
    expect(loot.install('ratchet', weapons, events)).toBe(true);
    expect(weapons.rifle.partIds[0]).toBe('ratchet');
    expect(loot.getSnapshot().satchel).toEqual(['bolt','fan_wheel']);
    loot.clear();
    take(loot, weapons, 'survey_barrel');
    expect(loot.getSnapshot().satchel).toEqual(['bolt','survey_barrel']);
    expect(part(loot, 'fan_wheel').settled).toBe(false);
    settle(loot, weapons);
    expect(aim(loot, weapons, part(loot, 'fan_wheel').position)?.owned).toBe(false);
    expect(loot.pickup(weapons, [])?.partId).toBe('fan_wheel');
    settle(loot, weapons);
    const ejected = part(loot, 'bolt');
    expect(ejected.position.y).toBe(0);
    expect(aim(loot, weapons, ejected.position)?.owned).toBe(false);
    expect(loot.pickup(weapons, [])?.partId).toBe('bolt');
    expect(part(loot, 'survey_barrel')).toBeDefined();
    expect(loot.getSnapshot().satchel).toEqual(['fan_wheel','bolt']);
  });
});

describe('loose cartridges', () => {
  function ammo(loot: LootSim) {
    return loot.getSnapshot().drops.find(d => d.kind === 'ammo')!;
  }
  it('collects a manual feed on contact and emits its position once', () => {
    const loot = new LootSim('manual'), weapons = new WeaponSim(), events: SimEvent[] = [];
    loot.drop(yard, [], false, starters);
    settle(loot, weapons);
    const p = ammo(loot).position;
    loot.step(121, p, eye(p), 0, 0, 0, weapons, events);
    loot.step(122, p, eye(p), 0, 0, 0, weapons, events);
    expect(events).toEqual([{ type: 'ammoPickup', tick: 121, source: 'range', rounds: 6,
      magnet: false, points: [{ ...p, y: 0.07 }] }]);
    expect(weapons.getSnapshot().ammo.rifle).toEqual({ loaded: 18, reserve: 60 });
    expect(ammo(loot)).toBeUndefined();
  });
  it('requires a drawn magnet, speed and reach, preserving surplus and reserve', () => {
    const loot = new LootSim('magnet'), weapons = new WeaponSim(), events: SimEvent[] = [];
    weapons.equip('rifle', 3, 'magnet_mag', 'field', []);
    weapons.step({}, 18, 0, 0, []);
    expect(weapons.collect(16)).toBe(16);
    loot.drop(yard, [], false, mounted(weapons));
    settle(loot, weapons);
    const p = ammo(loot).position;
    function walk(z: number, speed: number) {
      const pos = { ...p, z: p.z + z };
      loot.step(121, pos, eye(pos), 0, 0, speed, weapons, events);
    }
    walk(0, 0.99);
    walk(3.01, 2);
    weapons.step({ switchTo: 'spear' }, 19, 0, 0, []);
    walk(1, 2);
    expect(events).toEqual([]);
    weapons.step({ switchTo: 'rifle' }, 40, 0, 0, []);
    weapons.step({}, 58, 0, 0, []);
    walk(3, 1);
    walk(1, 2);
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({ type: 'ammoPickup', magnet: true, rounds: 2 });
    expect(ammo(loot)).toMatchObject({ rounds: 4 });
    expect(weapons.getSnapshot().ammo.rifle).toEqual({ loaded: 18, reserve: 54 });
  });
});

it('renders real fittings with moving rings, fixed vise jaws and shared disposable hardware', () => {
  const parent = new T.Group(), camera = new T.PerspectiveCamera(70, 16 / 9, 0.01, 60);
  const renderer = new LootRenderer(parent);
  const loot = new LootSim('hardware');
  loot.drop(yard, ['ratchet','tow_hook'], true, starters);
  const frame = loot.getSnapshot();
  const copy: Drop = { ...frame.drops[0], id: 4 };
  frame.drops.push(copy);
  camera.position.set(32, 1.65, -1);
  camera.lookAt(32, 0, -3);
  renderer.update(frame, 0.5, 0, camera);
  expect(parent.getObjectByName('ratchet')).toBeDefined();
  expect(parent.getObjectByName('loose-rounds')).toBeDefined();
  const ring = parent.getObjectByName('pull-ring')!, jaws = parent.getObjectByName('carry-tag')!;
  parent.updateMatrixWorld();
  // Sample the gap and surrounding metal on the actual meshes. Both tags
  // need a dark opening, even if the scene supplies no usable lighting.
  function pigment(node: T.Object3D, x: number, y: number) {
    const ray = new T.Raycaster(node.localToWorld(new T.Vector3(x, y, 0.2)),
      new T.Vector3(0, 0, -1).applyQuaternion(camera.quaternion));
    const hit = ray.intersectObject(node === ring ? ring.parent! : node)[0];
    const colors = (hit.object as T.Mesh).geometry.getAttribute('color');
    return new T.Color().fromBufferAttribute(colors, hit.face!.a).getHex();
  }
  expect(pigment(ring, 0, -0.063)).toBe(pigment(jaws, 0, 0));
  expect(pigment(ring, 0.052, -0.063)).toBe(0xf2bd55);
  expect(pigment(jaws, 0.054, 0)).toBe(0x8dd4dc);
  camera.updateMatrixWorld();
  const project = (node: T.Object3D, x: number) =>
    node.localToWorld(new T.Vector3(x, 0, 0)).project(camera).x * 640;
  expect(project(jaws, 0.096) - project(jaws, -0.096)).toBeGreaterThan(24);
  expect(project(jaws, 0.028) - project(jaws, -0.028)).toBeGreaterThan(8);
  expect(project(ring, 0.04) - project(ring, -0.04)).toBeGreaterThan(10);
  const swing = ring.rotation.z;
  const mesh = parent.getObjectByName('tow_hook')!.getObjectByProperty('isMesh', true) as T.Mesh;
  const dispose = vi.spyOn(mesh.geometry, 'dispose');
  const angle = jaws.quaternion.clone();
  renderer.update(frame, 0.5, 30, camera);
  expect(ring.rotation.z).not.toBe(swing);
  expect(jaws.quaternion.equals(angle)).toBe(true);
  frame.drops.shift();
  renderer.update(frame, 0.5, 31, camera);
  expect(parent.children).toHaveLength(3);
  expect(dispose).not.toHaveBeenCalled();
  renderer.dispose();
  expect(dispose).toHaveBeenCalledTimes(1);
  expect(parent.children).toHaveLength(0);
});
