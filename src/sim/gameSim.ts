import { MovementSim, WALK_RAMP, nearVise } from './movement/movementSim';
import { AUTO_RESET_TICKS, CanSim, biteDistance } from './range/canSim';
import { FIXED_HZ } from './types';
import type { Fit, Preset, Result, SimEvent, SimInput, Vec3, WeaponId } from './types';
import { WeaponSim } from './weapons/weaponSim';
import { validatePart } from './weapons/resolver';
import { ANNEX_RAIL, ANNEX_SPAWN } from './range/annexGeometry';
import { inPassage, type Airlock } from './range/airlock';
import type { CombatAnnex } from './range/combatAnnex';

export const PRESETS: Record<Preset, Vec3> = {
  'firing-line': { x: 0, y: 0, z: 0 },
  'at-bite-rail': { x: 2, y: 0, z: -0.4 },
  'fan-line': { x: 0, y: 0, z: -2.7 },
  'spear-line': { x: 0, y: 0, z: -4.5 },
  'at-vise': { x: -3.4, y: 0, z: -0.4 },
  'at-ramp': { x: (WALK_RAMP.min.x + WALK_RAMP.max.x) / 2, y: 0, z: -1 },
  'close-to-table': { x: 0, y: 0, z: -6.5 },
};

export interface SimOptions {
  autoResetEnabled?: boolean;
  reducedShake?: boolean;
  airlock?: Airlock;
  annex?: CombatAnnex;
  practiceKit?: WeaponSim;
}

export interface SimTickResult {
  tick: number;
  events: SimEvent[];
}

export class GameSim {
  private player: MovementSim;
  private weapons: WeaponSim;
  readonly annex?: CombatAnnex;
  private readonly airlock?: Airlock;
  private range: CanSim;
  private pending: SimEvent[] = [];
  private lastEvents: SimEvent[] = [];
  private docked = false;
  private paused = false;
  ticks = 0;
  inputCount = 0;
  hitStopTicks = 0;
  reducedShake: boolean;
  get clamped() { return this.weapons.clamped; }
  get ripTicks() { return this.weapons.ripTicks; }
  get flamePulseActive() { return this.weapons.flamePulseActive; }
  get position() { return this.player.position; }
  get yaw() { return this.player.yaw; }
  get activeWeapon() { return this.weapons.plan.weapon; }
  get zoom() { return this.weapons.aiming && this.weapons.plan.weapon !== 'spear' ? this.weapons.plan.zoom : 1; }
  private get atVise() { return this.annex?.nearVise(this.position) ?? nearVise(this.position); }
  copyKit() { return this.weapons.practiceCopy(); }

  constructor(options: SimOptions = {}) {
    this.annex = options.annex;
    this.airlock = options.airlock;
    this.player = new MovementSim(this.annex ? ANNEX_SPAWN : undefined, this.airlock);
    this.weapons = options.practiceKit ?? new WeaponSim();
    this.range = new CanSim(options.autoResetEnabled);
    this.reducedShake = options.reducedShake ?? false;
  }

  getSnapshot() {
    const range = this.range.getSnapshot();
    const weapon = this.weapons.getSnapshot();
    const annex = this.annex?.getSnapshot(this.position);
    if (annex) {
      if (!this.annex!.ai.canGuard(this.ticks)) weapon.guarding = false;
      // The first-person rig consumes these four presentation channels in either bay.
      range.mirror = annex.mirror;
      range.guides = annex.guides;
      range.totalShots = annex.shots;
      range.thrustPoint = annex.thrustPoint;
      range.cans = [];
      range.pickups = [];
      range.pistolBoxes = [];
      range.trays = [];
    }
    return {
      tick: this.ticks, inputCount: this.inputCount, paused: this.paused,
      docked: this.docked, nearVise: this.atVise, annex, gate: this.airlock?.snapshot(this.position),
      player: this.player.getSnapshot(), weapon, range,
      reducedShake: this.reducedShake, hitStopTicks: this.hitStopTicks, events: structuredClone(this.lastEvents),
    };
  }

  private clearInput() {
    this.player.clearInput();
    this.weapons.clearInput();
    this.lastEvents = [];
  }

  setPaused(paused: boolean) {
    if (paused) this.clearInput();
    this.paused = paused;
  }

  onBlur() { this.setPaused(true); }

  resetAll() {
    this.player = new MovementSim(this.annex ? ANNEX_SPAWN : undefined, this.airlock);
    this.annex?.reset();
    this.weapons = new WeaponSim();
    this.range = new CanSim(this.range.autoResetEnabled);
    this.pending = [];
    this.lastEvents = [];
    this.docked = this.paused = false;
    this.ticks = this.inputCount = this.hitStopTicks = 0;
  }

  // Commands mutate immediately. Their feedback joins the next live tick exactly once.
  resetRange() {
    if (this.annex) {
      this.annex.reset();
      this.pending.push({ type: 'pitReset', source: 'range', tick: this.ticks });
    } else this.range.reset(this.ticks, this.pending);
  }

  setAutoReset(enabled: boolean) {
    this.range.autoResetEnabled = enabled;
    // A sweep completed with auto-reset off has no running timer to resume.
    if (enabled && this.range.knockedCount === this.range.cans.length && !this.range.resetTimerTicks) {
      this.range.resetTimerTicks = AUTO_RESET_TICKS;
    }
  }

  jumpToState(preset: Preset) {
    this.moveTo(PRESETS[preset]);
  }

  walkIn(from: GameSim) {
    const { position, yaw, pitch } = from.player;
    this.moveTo(position, yaw, pitch);
    this.player.continueStride(from.player);
  }

  moveTo(position: Vec3, yaw = 0, pitch = 0) {
    this.player = new MovementSim(position, this.airlock);
    this.player.look({ lookYaw: yaw, lookPitch: pitch });
    this.weapons.releaseAnchor();
    this.docked = false;
    this.clearInput();
  }

  dockVise() {
    if (this.paused || this.weapons.clamped || this.weapons.busy || !this.atVise) return false;
    this.clearInput();
    this.docked = true;
    return true;
  }

  undockVise() {
    this.docked = false;
    this.clearInput();
  }

  equipFieldPart(weapon: WeaponId, socket: number, partId: string): Result<Fit> {
    if (this.paused || this.docked) return { ok: false, error: 'busy' };
    return this.weapons.equip(weapon, socket, partId, 'field', this.pending);
  }

  equipBenchPart(weapon: WeaponId, socket: number, partId: string): Result<Fit> {
    if (!this.atVise) return { ok: false, error: 'out-of-range' };
    if (!this.docked) return { ok: false, error: 'not-docked' };
    if (this.paused) return { ok: false, error: 'busy' };
    if (this.annex) {
      const result = validatePart(weapon, socket, partId, 'bench');
      if (!result.ok) return result;
      const core = this.annex.loot.getSnapshot().satchel.includes(partId);
      if (core && this.annex.loot.install(partId, this.weapons, this.pending)) {
        return { ok: true, value: { weapon, socket, partId } };
      }
      return { ok: false, error: core ? 'busy' : 'unknown-part' };
    }
    return this.weapons.equip(weapon, socket, partId, 'bench', this.pending);
  }

  takeLoot() {
    if (this.paused || this.docked || this.clamped || !this.annex) return false;
    const part = this.annex.loot.pickup(this.weapons, this.pending);
    if (!part) return false;
    this.pending.push({ type: 'salvage', source: 'range', partId: part.partId, tick: this.ticks });
    return true;
  }

  step(input: SimInput = {}): SimTickResult {
    if (this.paused) return { tick: this.ticks, events: [] };
    const tick = ++this.ticks;
    this.inputCount++;
    const events = this.pending;
    this.pending = [];
    for (const event of events) event.tick = tick;
    if (this.hitStopTicks) this.hitStopTicks--;
    const passage = this.airlock && inPassage(this.position);
    if (input.resetRange && !passage) {
      if (this.annex) {
        this.annex.reset();
        events.push({ type: 'pitReset', source: 'range', tick });
      } else this.range.reset(tick, events);
    }
    if (!this.annex) this.range.step(tick, events);
    if (passage) {
      const { lookYaw, lookPitch, moveX, moveZ, sprint } = input;
      input = { lookYaw, lookPitch, moveX, moveZ, sprint };
      this.weapons.clearInput();
    }
    if (this.docked) input = {};
    if (input.cancel) this.player.clearInput();
    const { lookYaw, lookPitch, ...actions } = input;
    if (this.annex && this.activeWeapon === 'spear' && !this.annex.ai.canGuard(tick)) actions.ads = false;
    this.player.look({ lookYaw, lookPitch });
    const player = this.player;
    player.yaw = this.weapons.constrainYaw(player.yaw);
    const { position: pos, yaw, pitch, velocity } = player;
    const clampRail = this.annex ? ANNEX_RAIL : undefined;
    const railDistance = biteDistance(pos, yaw, pitch, clampRail);
    const intent = this.weapons.beginStep(actions, tick, yaw, pitch, events, {
      grounded: player.grounded, sprinting: player.sprinting,
      railDistance,
      stationary: player.grounded && !actions.moveX && !actions.moveZ && !actions.jumpHeld && !actions.jumpPressed &&
        !velocity.x && !velocity.z && pos.x === player.previousPosition.x && pos.z === player.previousPosition.z,
    });
    const travel = this.weapons.travel;
    if (travel) this.player.setImpulse(-Math.sin(travel.yaw) * travel.distance,
      -Math.cos(travel.yaw) * travel.distance, travel.ticks, true);
    const plan = this.weapons.plan;
    const sprintFire = plan.weapon !== 'spear' && plan.sprintFire;
    const firing = !!(intent || actions.primaryHeld || actions.primaryPressed);
    const movementEvents: SimEvent[] = [];
    const eye = this.player.step(actions, tick, movementEvents, {
      deferImpulse: true, ads: this.weapons.aiming, rooted: this.weapons.movementLocked || this.docked ||
        !!this.annex?.stoppingShot && !passage,
      clampDistance: this.weapons.clamped ? railDistance : undefined, clampRail,
      fullAdsSpeed: plan.weapon !== 'spear' && plan.fullAdsSpeed,
      sprintFire, blockSprint: this.weapons.reloading || firing,
    });
    const speed = Math.hypot(pos.x - player.previousPosition.x, pos.z - player.previousPosition.z) * FIXED_HZ;
    const magnet = this.weapons.rifle.magnetPickup;
    if (this.annex) {
      this.annex.collect(tick,pos,eye,yaw,pitch,speed,this.weapons,events);
    } else {
      const onFloor = player.grounded && pos.y === 0;
      if (magnet || onFloor) {
        this.range.collect(eye, speed, magnet, rounds => this.weapons.collect(rounds), tick, events);
      }
      if (onFloor) this.range.collectPistol(eye, rounds => this.weapons.collectPistol(rounds), tick, events);
    }
    const attack = this.weapons.finishStep(intent, events);
    events.push(...movementEvents);
    if (attack?.type === 'shot' && plan.weapon !== 'spear' && plan.brakeTicks && !this.weapons.absorbsBrake) {
      this.player.setImpulse(Math.sin(attack.yaw) * plan.brakeDistance,
        Math.cos(attack.yaw) * plan.brakeDistance, plan.brakeTicks);
    }
    this.player.applyImpulse();
    if (this.docked && !this.atVise) this.undockVise();
    if (this.annex) {
      // The skirmish and airborne drops can be seen through an open shutter.
      // Advance them normally on the pit side so status clocks never skip.
      if (this.annex.step(tick,player,eye,this.weapons,events,passage ? undefined : attack)) {
        this.moveTo(ANNEX_SPAWN,0,-0.06);
      }
    } else {
      this.range.sight(eye, yaw, pitch, this.weapons.aiming && plan.weapon === 'rifle' ? plan : null, tick);
      const contact = this.weapons.thrustContact;
      this.range.guideThrust(eye,yaw,pitch,contact === undefined ? undefined : contact-tick,
        this.weapons.effectiveRange,plan.weapon === 'spear' ? plan.width : 0);
    }
    if (attack && !this.annex && !passage) {
      const before = this.range.knockedCount;
      this.range.attack(eye, attack, tick, events);
      // Presentation-only punch. Weapon, movement and reset deadlines never pause or catch up.
      if (this.range.knockedCount > before && attack.damage >= 34) {
        this.hitStopTicks = attack.type === 'spearThrust' ? 3 : 2;
      }
    }
    this.lastEvents = events;
    return { tick, events: events.length ? structuredClone(events) : [] };
  }
}

export type SimSnapshot = ReturnType<GameSim['getSnapshot']>;
