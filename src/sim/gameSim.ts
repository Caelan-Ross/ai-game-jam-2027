import { MovementSim, WALK_RAMP, nearVise } from './movement/movementSim';
import { AUTO_RESET_TICKS, CanSim } from './range/canSim';
import type { Fit, Preset, Result, SimEvent, SimInput, Vec3, WeaponId } from './types';
import { WeaponSim } from './weapons/weaponSim';

export const PRESETS: Record<Preset, Vec3> = {
  'firing-line': { x: 0, y: 0, z: 0 },
  'at-vise': { x: -3.4, y: 0, z: -0.4 },
  'at-ramp': { x: (WALK_RAMP.min.x + WALK_RAMP.max.x) / 2, y: 0, z: -1 },
  'close-to-table': { x: 0, y: 0, z: -6.5 },
};

export interface SimOptions {
  autoResetEnabled?: boolean;
  reducedShake?: boolean;
}

export interface SimTickResult {
  tick: number;
  events: SimEvent[];
}

export class GameSim {
  private player = new MovementSim();
  private weapons = new WeaponSim();
  private range: CanSim;
  private pending: SimEvent[] = [];
  private lastEvents: SimEvent[] = [];
  private docked = false;
  private paused = false;
  ticks = 0;
  inputCount = 0;
  hitStopTicks = 0;
  reducedShake: boolean;

  constructor(options: SimOptions = {}) {
    this.range = new CanSim(options.autoResetEnabled);
    this.reducedShake = options.reducedShake ?? false;
  }

  getSnapshot() {
    return {
      tick: this.ticks, inputCount: this.inputCount, paused: this.paused,
      docked: this.docked, nearVise: nearVise(this.player.position),
      player: this.player.getSnapshot(), weapon: this.weapons.getSnapshot(), range: this.range.getSnapshot(),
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
    this.player = new MovementSim();
    this.weapons = new WeaponSim();
    this.range = new CanSim(this.range.autoResetEnabled);
    this.pending = [];
    this.lastEvents = [];
    this.docked = this.paused = false;
    this.ticks = this.inputCount = this.hitStopTicks = 0;
  }

  // Commands mutate immediately. Their feedback joins the next live tick exactly once.
  resetRange() { this.range.reset(this.ticks, this.pending); }

  setAutoReset(enabled: boolean) {
    this.range.autoResetEnabled = enabled;
    // A sweep completed with auto-reset off has no running timer to resume.
    if (enabled && this.range.knockedCount === this.range.cans.length && !this.range.resetTimerTicks) {
      this.range.resetTimerTicks = AUTO_RESET_TICKS;
    }
  }

  jumpToState(preset: Preset) {
    this.player = new MovementSim(PRESETS[preset]);
    this.docked = false;
    this.clearInput();
  }

  dockVise() {
    if (this.paused || this.weapons.busy || !nearVise(this.player.position)) return false;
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
    if (!nearVise(this.player.position)) return { ok: false, error: 'out-of-range' };
    if (!this.docked) return { ok: false, error: 'not-docked' };
    if (this.paused) return { ok: false, error: 'busy' };
    return this.weapons.equip(weapon, socket, partId, 'bench', this.pending);
  }

  step(input: SimInput = {}): SimTickResult {
    if (this.paused) return { tick: this.ticks, events: [] };
    const tick = ++this.ticks;
    this.inputCount++;
    const events = this.pending;
    this.pending = [];
    for (const event of events) event.tick = tick;
    if (this.hitStopTicks) this.hitStopTicks--;
    if (input.resetRange) this.range.reset(tick, events);
    this.range.step(tick, events);
    if (this.docked) input = {};
    if (input.cancel) this.player.clearInput();
    const { lookYaw, lookPitch, ...actions } = input;
    this.player.look({ lookYaw, lookPitch });
    const attack = this.weapons.step(actions, tick, this.player.yaw, this.player.pitch, events);
    const plan = this.weapons.plan;
    if (attack?.type === 'shot' && plan.weapon !== 'spear' && plan.brakeTicks) {
      this.player.setImpulse(Math.sin(attack.yaw) * plan.brakeDistance,
        Math.cos(attack.yaw) * plan.brakeDistance, plan.brakeTicks);
    }
    const eye = this.player.step(actions, tick, events, {
      fullAdsSpeed: plan.weapon !== 'spear' && plan.fullAdsSpeed,
      blockSprint: plan.weapon === 'spear' ? !!(attack || actions.primaryHeld || actions.primaryPressed)
        : !plan.sprintFire && !!(attack || (plan.trigger === 'hold' && actions.primaryHeld)),
    });
    if (this.docked && !nearVise(this.player.position)) this.undockVise();
    if (attack) {
      const before = this.range.knockedCount;
      this.range.attack(eye, attack, tick, events);
      // Presentation-only punch. Weapon, movement and reset deadlines never pause or catch up.
      if (this.range.knockedCount > before && attack.damage >= 68) {
        this.hitStopTicks = attack.type === 'spearThrust' ? 3 : 2;
      }
    }
    this.lastEvents = events;
    return { tick, events: events.length ? structuredClone(events) : [] };
  }
}

export type SimSnapshot = ReturnType<GameSim['getSnapshot']>;
