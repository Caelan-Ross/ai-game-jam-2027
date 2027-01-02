import { Prng } from '@toolkit/math/Prng';
import { annexVisible } from '../range/annexGeometry';
import { direction, type Fit, type SimEvent, type Vec3 } from '../types';
import { getPart, STARTERS, type Part } from '../weapons/catalog';
import type { WeaponSim } from '../weapons/weaponSim';
import { advance, toss } from './dropPhysics';
import { LootTable } from './lootTable';
import type { Drop, LootFrame } from './types';

const starters = Object.values(STARTERS).flat();
const pickupPoint = (p: Vec3) => ({ x: p.x, y: p.y + 0.07, z: p.z });

export class LootSim {
  private readonly table: LootTable;
  private readonly scatter: Prng;
  private readonly drops: Drop[] = [];
  private readonly roll = new Set<string>(starters.filter(id => getPart(id)?.mode === 'field'));
  private readonly satchel: string[] = [];
  private oldest = 0;
  private nextId = 1;
  private focus: LootFrame['focus'] = null;
  private player = { x: 0, y: 0, z: 0 };
  private impacts = 0;

  constructor(seed: string) {
    this.table = new LootTable(seed);
    this.scatter = new Prng(seed + ':scatter');
  }

  get clatters() { return this.impacts; }

  clear() {
    this.drops.length = this.impacts = 0;
    this.focus = null;
    this.table.clear();
  }

  getSnapshot(): LootFrame {
    const { kills, partsDropped, pity } = this.table;
    return {
      drops: structuredClone(this.drops), roll: [...this.roll], satchel: [...this.satchel],
      kills, partsDropped, pity, focus: this.focus && { ...this.focus },
    };
  }

  drop(position: Vec3, carried: readonly string[], guaranteed: boolean, installed: readonly string[]) {
    const owned = new Set([...this.roll, ...this.satchel, ...(installed.length ? installed : starters)]);
    const parts = this.table.roll(carried, guaranteed, owned);
    const angle = this.scatter.range(0, Math.PI * 2);
    const launch = (i: number) => toss(this.nextId++, position, angle + i * Math.PI * 2 / (parts.length + 1), this.scatter);
    parts.forEach((partId, i) => this.drops.push({ ...launch(i), kind: 'part', partId }));
    this.drops.push({ ...launch(parts.length), kind: 'ammo', rounds: 6 });
  }

  private owns(part: Part, weapons: WeaponSim) {
    if (this.roll.has(part.id) || this.satchel.includes(part.id)) return true;
    const plan = part.weapon === 'rifle' ? weapons.rifle : weapons.getSnapshot().plans[part.weapon];
    return plan.partIds[part.socket - 1] === part.id;
  }

  step(tick: number, position: Vec3, eye: Vec3, yaw: number, pitch: number, speed: number,
    weapons: WeaponSim, events: SimEvent[]) {
    this.impacts = 0;
    Object.assign(this.player, position);
    this.focus = null;
    const aim = direction(yaw, pitch);
    const magnet = weapons.rifle.magnetPickup;
    const points: Vec3[] = [];
    let nearest = Infinity, rounds = 0;
    for (const drop of this.drops) {
      if (advance(drop)) this.impacts++;
      const p = drop.position;
      const distance = Math.hypot(p.x - position.x, p.y - position.y, p.z - position.z);
      if (drop.kind === 'ammo') {
        if (magnet && (weapons.plan.weapon !== 'rifle' || speed < magnet.minSpeed)) continue;
        if (distance > (magnet?.radius ?? 0.48)) continue;
        const point = pickupPoint(p);
        if (!annexVisible(eye, point)) continue;
        const taken = weapons.collect(drop.rounds);
        if (taken) points.push(point);
        rounds += taken;
        drop.rounds -= taken;
        continue;
      }
      if (distance > 2 || distance >= nearest) continue;
      const x = p.x - eye.x, y = p.y + 0.15 - eye.y, z = p.z - eye.z;
      const depth = x * aim.x + y * aim.y + z * aim.z;
      // Include the hanging tag and the metal beneath it in the aim target.
      if (depth <= 0 || x*x + y*y + z*z - depth*depth > 0.32**2 || !annexVisible(eye, pickupPoint(p))) continue;
      const part = getPart(drop.partId);
      if (!part) continue;
      nearest = distance; // insertion order breaks ties by persistent drop ID
      this.focus = { dropId: drop.id, partId: part.id, weapon: part.weapon, socket: part.socket,
        owned: this.owns(part, weapons) };
    }
    if (rounds) {
      for (let i = this.drops.length - 1; i >= 0; i--) {
        const d = this.drops[i];
        if (d.kind === 'ammo' && !d.rounds) this.drops.splice(i, 1);
      }
      events.push({ type: 'ammoPickup', source: 'range', tick, rounds, magnet: !!magnet, points });
    }
  }

  pickup(weapons: WeaponSim, events: SimEvent[]): Fit | null {
    if (!this.focus) return null;
    const { partId, weapon, socket, dropId } = this.focus;
    const part = getPart(partId);
    if (!part || this.owns(part, weapons)) return null;
    const index = this.drops.findIndex(d => d.id === dropId);
    if (index < 0) return null;
    if (part.mode === 'field') {
      this.roll.add(partId);
      // Acquisition survives busy hands. The field roll can refit it later.
      weapons.equip(weapon, socket, partId, 'field', events);
    } else {
      if (this.satchel.length === 2) {
        const [displaced] = this.satchel.splice(this.oldest, 1);
        this.oldest = 0;
        const angle = this.scatter.range(0, Math.PI * 2);
        this.drops.push({ ...toss(this.nextId++, this.player, angle, this.scatter, true),
          kind: 'part', partId: displaced });
      }
      this.satchel.push(partId);
    }
    this.drops.splice(index, 1);
    this.focus = null;
    return { partId, weapon, socket };
  }

  install(partId: string, weapons: WeaponSim, events: SimEvent[]) {
    const slot = this.satchel.indexOf(partId);
    const part = getPart(partId);
    if (slot < 0 || part?.mode !== 'bench') return false;
    const { weapon, socket } = part;
    const previous = weapons.getSnapshot().plans[weapon].partIds[socket - 1];
    if (!weapons.equip(weapon, socket, partId, 'bench', events).ok) return false;
    this.satchel[slot] = previous;
    // An exchange keeps its cell but brings in a new spare. The other
    // cell now holds the oldest acquisition.
    if (this.satchel.length === 2) this.oldest = 1 - slot;
    return true;
  }
}
