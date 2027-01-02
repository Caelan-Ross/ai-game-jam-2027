import { EnemySim } from '../enemies';
import { ROLES, type CombatCue, type Hostility, type Role } from '../enemies/types';
import { LootSim } from '../loot';
import type { MovementSim } from '../movement/movementSim';
import type { Attack, SimEvent, Vec3 } from '../types';
import type { WeaponSim } from '../weapons/weaponSim';
import { ANNEX_VISE, CONSOLE, PIT, annexVisible } from './annexGeometry';

export const PRESET_NAMES = {
  single: 'Single role', pipe: 'Pipe squad', flame: 'Flame squad', rail: 'Rail squad',
  mixed: 'Three-way skirmish', captain: 'Captain duel',
};
export type Encounter = keyof typeof PRESET_NAMES;
export type Settings = { mode: Hostility; liveDamage: boolean; guaranteed: boolean };
export const ENEMY_LABELS: Record<Role, string> = {
  reel_hand: 'Reel Hand', bell_runner: 'Bell Runner', pipe_captain: 'Pipe Captain',
  sweeper: 'Sweeper', fan_gunner: 'Fan Gunner', flame_captain: 'Flame Captain',
  brakeman: 'Brakeman', surveyor: 'Surveyor', rail_captain: 'Rail Captain',
};

type Spawn = [Role, number, number, number?, number?];
const squads: Record<'pipe' | 'flame' | 'rail', Spawn[]> = {
  pipe: [['reel_hand', 27, -6.6], ['bell_runner', 21, -6.8], ['pipe_captain', 31.9, -7.8]],
  flame: [['sweeper', 28, -2.2], ['fan_gunner', 37, -7.5], ['flame_captain', 32.3, -9.8]],
  rail: [['brakeman', 27.5, -6.3], ['surveyor', 40.7, -14.8, 2.35], ['rail_captain', 32.6, -12.3]],
};
// The short-range pair have mutual sight across the track. Rail can see the
// Pipe runner before the first shot. Staggered crates leave two long flanks.
const crossfire: Spawn[] = [
  ['reel_hand', 27.2, -7.7, 0, Math.PI/2], ['bell_runner', 25, -9, 0, Math.PI/2],
  ['sweeper', 36, -8.3, 0, -Math.PI/2], ['fan_gunner', 38.7, -7.1, 0, -Math.PI/2],
  ['brakeman', 26, -15.5], ['surveyor', 41.2, -14.7, 2.35, -1.1],
];

function nearby(p: Vec3, { min, max }: typeof CONSOLE) {
  return p.y < 0.35 && Math.hypot(p.x - (min.x + max.x)/2, p.z - (min.z + max.z)/2) <= 2;
}

/** A disposable sandbox, with its own clock, damage ledger and inventory. */
export class CombatAnnex {
  readonly ai = new EnemySim();
  readonly loot = new LootSim('east-spur');
  readonly settings: Settings = { mode: 'hostile', liveDamage: false, guaranteed: false };
  private activeMode: Exclude<Hostility, 'passive'> = 'hostile';
  private hp = 100;
  private deaths = 0;
  private safeUntil = 0;
  private hurtAt = -100;
  private hitAt = -100;
  private cues: CombatCue[] = [];
  private tick = 0;
  private serial = 0;
  private shots = 0;
  private contact: Vec3 | null = null;
  private frame = this.ai.getSnapshot();
  private scenario: Encounter = 'single';
  private selected: Role = 'reel_hand';
  private stoppedUntil = 0;
  private stillAim = 0;

  selectPreset(preset: Encounter) {
    if (!Object.hasOwn(PRESET_NAMES, preset)) return;
    this.scenario = preset;
    if (preset === 'captain') this.selected = ROLES[Math.floor(ROLES.indexOf(this.selected)/3)*3+2];
    if (preset === 'mixed') {
      this.settings.mode = 'skirmish';
      this.activeMode = 'skirmish';
    }
  }

  selectRole(role: Role) {
    if (!ROLES.includes(role)) return;
    this.selected = role;
    this.scenario = 'single';
  }

  deploySelected(player: Vec3) { this.deploy(this.scenario, this.selected, player); }

  get stoppingShot() { return this.tick < this.stoppedUntil; }

  configure(settings: Partial<Settings>) {
    if (typeof settings.guaranteed === 'boolean') this.settings.guaranteed = settings.guaranteed;
    if (typeof settings.liveDamage === 'boolean') {
      this.settings.liveDamage = settings.liveDamage;
      if (!settings.liveDamage) this.hp = 100;
    }
    if (settings.mode && ['hostile','skirmish','passive'].includes(settings.mode)) {
      this.settings.mode = settings.mode;
      if (settings.mode !== 'passive') this.activeMode = settings.mode;
    }
  }

  toggleAi() {
    this.configure({ mode: this.settings.mode === 'passive' ? this.activeMode : 'passive' });
    return this.settings.mode !== 'passive';
  }

  spawn(role: Role, position: Vec3, yaw = 0, squad?: number) {
    if (!ROLES.includes(role) || this.frame.enemies.length >= 9 ||
      ![position.x, position.y, position.z, yaw].every(Number.isFinite) ||
      position.x < PIT.left + 0.5 || position.x > PIT.right - 0.5 ||
      position.z < PIT.front + 0.5 || position.z > PIT.back - 0.5) return null;
    const id = this.ai.spawn(role, { ...position }, yaw, squad);
    this.frame = this.ai.getSnapshot();
    return id;
  }

  deploy(preset: Encounter, role: Role, player: Vec3) {
    if (!Object.hasOwn(PRESET_NAMES, preset) || !ROLES.includes(role)) return;
    this.clearEnemies();
    this.scenario = preset;
    this.selected = role;
    const captain = ROLES[Math.floor(ROLES.indexOf(role) / 3)*3 + 2];
    const slots: Spawn[] = preset === 'single' ? [[role, 32, -3.4]]
      : preset === 'captain' ? [[captain, 32, -2.4]]
      : preset === 'mixed' ? crossfire : squads[preset];
    for (const [id, x, z, y = 0, yaw] of slots) {
      const p = Math.hypot(x-player.x, z-player.z) < 1.6
        ? { x: 32, y: 0, z: -15.9 } : { x, y, z };
      this.spawn(id, p, yaw ?? Math.atan2(player.x - p.x, player.z - p.z));
    }
  }

  private clearEnemies() {
    this.serial++;
    this.ai.clear();
    this.frame = this.ai.getSnapshot();
    this.cues = [];
    this.contact = null;
    this.hitAt = this.hurtAt = -100;
    this.stoppedUntil = this.stillAim = 0;
  }

  reset() {
    this.clearEnemies();
    this.loot.clear();
    this.hp = 100;
    this.safeUntil = this.deaths = this.shots = 0;
  }

  nearVise(p: Vec3) { return nearby(p, ANNEX_VISE); }
  nearConsole(p: Vec3) { return nearby(p, CONSOLE); }

  getSnapshot(p: Vec3) {
    return {
      ...this.frame, tick: this.tick, serial: this.serial, hp: this.hp, deaths: this.deaths,
      safeUntil: this.safeUntil, hurtAt: this.hurtAt, hitAt: this.hitAt, stoppedUntil: this.stoppedUntil,
      settings: { ...this.settings }, preset: this.scenario, role: this.selected,
      nearConsole: this.nearConsole(p), loot: this.loot.getSnapshot(),
      recent: this.cues.slice(), shots: this.shots, thrustPoint: this.contact,
    };
  }

  collect(tick: number, position: Vec3, eye: Vec3, yaw: number, pitch: number,
    speed: number, weapons: WeaponSim, events: SimEvent[]) {
    this.loot.step(tick, position, eye, yaw, pitch, speed, weapons, events);
    if (this.loot.clatters) events.push({ type: 'lootClatter', tick, source: 'range' });
  }

  step(tick: number, player: MovementSim, eye: Vec3, weapons: WeaponSim, events: SimEvent[], attack?: Attack) {
    this.tick = tick;
    const { position, yaw, pitch } = player;
    const { mode, liveDamage, guaranteed } = this.settings;
    const playerOutside = position.x < PIT.left;
    if (playerOutside) attack = undefined;
    if (attack) this.shots++;
    if (!weapons.thrustContact) this.contact = null;
    const ads = weapons.aiming && weapons.plan.weapon === 'rifle' ? weapons.rifle : null;
    // Split Seam measures the shooter's stillness, including on the Welded
    // Pipe. A barrel with no range penalty has no settle timer of its own.
    const prev = player.previousPosition;
    this.stillAim = ads && player.grounded && prev.x === position.x && prev.z === position.z
      ? Math.min(24, this.stillAim + 1) : 0;
    this.frame = this.ai.step({
      tick, mode, position, eye, yaw, pitch, playerOutside, attack, guarding: weapons.blocking, settledTicks: this.stillAim, ads,
    });
    for (const cue of this.frame.cues) {
      events.push({ type: 'combat', tick, source: 'range', cue });
      this.cues.push(cue);
      if (cue.kind === 'death') {
        const victim = this.frame.enemies.find(enemy => enemy.id === cue.victim);
        if (victim) this.loot.drop(victim.position, victim.parts, guaranteed, weapons.installed);
      }
      if (cue.actor === 0 && cue.kind === 'impact') {
        this.hitAt = tick;
        if (weapons.thrustContact === tick) this.contact = cue.point;
      }
      if (cue.victim !== 0 || tick < this.safeUntil) continue;
      if (cue.kind === 'pull' && cue.origin && !weapons.movementLocked) {
        const x = cue.origin.x-position.x, z = cue.origin.z-position.z;
        const d = Math.hypot(x,z);
        const travel = Math.min(cue.strike === 'barb' ? 1.2 : 6, d-1.5);
        if (travel > 0 && annexVisible(eye,cue.origin)) player.setImpulse(x*travel/d, z*travel/d, 24, true);
      }
      if (cue.kind === 'hurt') {
        this.hurtAt = tick;
        if (cue.strike === 'punch') this.stoppedUntil = tick+12;
        if (liveDamage) this.hp -= cue.amount ?? 0;
      }
    }
    if (this.cues.length > 64) this.cues.splice(0, this.cues.length - 64);
    if (this.hp > 0) return false;
    this.hp = 100;
    this.deaths++;
    this.safeUntil = tick + 120;
    this.stoppedUntil = 0;
    events.push({ type: 'respawn', tick, source: 'range' });
    return true;
  }
}
export type AnnexSnapshot = ReturnType<CombatAnnex['getSnapshot']>;
