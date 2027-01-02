import { BUFFER_TICKS, DEG, type Attack, type Firearm, type Fit, type Result, type SimEvent,
  type SimInput, type WeaponId } from '../types';
import { FIELD_SWAP_TICKS, STARTERS, type Clamp, type Flame, type Heat, type PartId, type Travel } from './catalog';
import { resolveWeapon, validatePart, type Plans, type WeaponPlan } from './resolver';

function build<W extends WeaponId>(weapon: W, ids: readonly PartId[]): Plans[W] {
  const result = resolveWeapon(weapon, ids);
  if (!result.ok) throw new Error(result.error);
  return result.value;
}

const emptyQueue = () => ({ primary: -1, reload: -1, alt: -1, draw: -1, target: null as WeaponId | null });
const remaining = (end: number, tick: number) => Math.max(0, end - tick);
// The last ejector click (170 ms) releases the spent cases, even if the
// player subsequently cancels before a single new round is seated.
export const EJECT_TICKS = 10;
export const PISTOL_RESERVE_CAPACITY = 24;
type Reload = { weapon: Firearm; seatAt: number; seated: number; ejected: number };
type Kick = { tick: number; yaw: number; pitch: number };
type Wheel = { config: Heat; heat: number; jam: number; vent: number; idle: number };
type Tank = { config: Flame; fuel: number; idle: number };
type Intent = Attack | { type: 'trigger'; plan: Plans[Firearm]; yaw: number; pitch: number } | undefined;
type Pose = { grounded: boolean; sprinting: boolean; railDistance: number; stationary: boolean };
const still: Pose = { grounded: true, sprinting: false, railDistance: Infinity, stationary: true };

export class WeaponSim {
  private tick = 0;
  private shotId = 0;
  private plans: Plans = {
    rifle: build('rifle', STARTERS.rifle), revolver: build('revolver', STARTERS.revolver),
    spear: build('spear', STARTERS.spear),
  };
  private ammo: Record<PartId, number> = Object.assign(Object.create(null), {
    [this.plans.rifle.feedId]: 18, [this.plans.revolver.feedId]: 6,
  });
  private reserve = { rifle: 54, revolver: PISTOL_RESERVE_CAPACITY };
  private readonly spent: Record<PartId, number> = Object.create(null);
  private active: WeaponId = 'rifle';
  private nextShot = { rifle: 0, revolver: 0, spear: 0 };
  private toolReady: Record<PartId, number> = Object.create(null);
  private reload: Reload | null = null;
  private fit: (Fit & { ends: number }) | null = null;
  private drawUntil = 0;
  private lockedUntil = 0;
  private wheels = new Map<PartId, Wheel>();
  private tanks = new Map<PartId, Tank>();
  private anchor?: { yaw: number; config: Clamp; ripUntil: number };
  private palm = false;
  private settledTicks = 0;
  private kicks: Kick[] = [];
  private yawSign = -1;
  private queue = emptyQueue();
  private held = false;
  private suppressHeld = false;
  private chargeStart: number | null = null;
  private thrust: { heavy: boolean; contact: number } | null = null;
  private guarding = false;
  private ads = false;
  private planted = false;
  private rooted = false;
  travel?: Travel & { yaw: number };

  get plan(): WeaponPlan { return this.plans[this.active]; }
  get clamped() { return !!this.anchor; }
  get ripTicks() { return remaining(this.anchor?.ripUntil ?? 0, this.tick); }
  get thrustContact() { return this.thrust?.contact; }
  get aiming() { return this.ads; }
  get blocking() { return this.guarding; }
  get installed() { return Object.values(this.plans).flatMap(p => p.partIds); }

  /** Copy the fitted hardware on first entry. The two bays never share ammunition or timers. */
  practiceCopy() {
    const copy = new WeaponSim();
    copy.active = this.active;
    copy.plans = structuredClone(this.plans);
    copy.ammo = Object.assign(Object.create(null), this.ammo);
    copy.reserve = { ...this.reserve };
    Object.assign(copy.spent, this.spent);
    return copy;
  }
  get rifle() { return this.plans.rifle; }
  get movementLocked() { return this.clamped || this.rooted || (this.planted && !!this.rifle.plantOnGroundedAds?.lockMovement); }
  get reloading() { return this.reload !== null; }
  // One accepted pulse feeds the plume through its entire interval,
  // including the last fraction of a tank, unless the fitting is interrupted.
  get flamePulseActive() {
    return this.active === 'rifle' && !this.reload && !this.fit && this.rifle.alt.action === 'flameCone'
      && this.tick < (this.toolReady[this.rifle.partIds[6]] ?? 0);
  }
  get absorbsBrake() { return this.clamped || this.planted || !this.rifle.retainBrake; }
  get busy() { return !!this.fit || this.tick < this.lockedUntil || this.tick < this.drawUntil; }
  private get chargeTicks() { return this.chargeStart === null ? 0 : this.tick - this.chargeStart + 1; }
  get effectiveRange() {
    const plan = this.plan;
    if (plan.weapon === 'spear') {
      const heavy = this.thrust?.heavy ?? (this.chargeTicks >= plan.chargeTicks);
      return heavy ? plan.heavyRange ?? plan.range : plan.range;
    }
    if (plan.weapon === 'revolver' && this.ads && plan.interruptWindupRange) return plan.interruptWindupRange;
    return this.settledTicks < plan.settleTicks ? plan.unsettledRange ?? plan.range : plan.range;
  }

  constrainYaw(yaw: number) {
    if (!this.anchor) return yaw;
    const limit = this.anchor.config.pivotHalfDeg * DEG;
    return this.anchor.yaw + Math.max(-limit, Math.min(limit, yaw - this.anchor.yaw));
  }

  releaseAnchor() { this.anchor = undefined; }

  collectPistol(rounds: number) {
    const taken = Math.min(rounds, PISTOL_RESERVE_CAPACITY - this.reserve.revolver);
    this.reserve.revolver += taken;
    return taken;
  }

  collect(rounds: number) {
    const { feedId, capacity, magnetPickup, manualReload } = this.rifle;
    if (manualReload) this.reserve.rifle += rounds;
    else if (magnetPickup && this.active === 'rifle') {
      rounds = Math.min(rounds, capacity - this.ammo[feedId]);
      this.ammo[feedId] += rounds;
    } else return 0;
    return rounds;
  }

  private recoil() {
    let yaw = 0;
    let pitch = 0;
    for (const kick of this.kicks) {
      const scale = 1 - (this.tick - kick.tick) / 24;
      pitch += kick.pitch * scale;
      yaw += kick.yaw * scale;
    }
    return { yaw, pitch: Math.min(12 * DEG, pitch) };
  }

  getSnapshot() {
    const plan = this.plan;
    const plans = structuredClone(this.plans);
    const chargeTicks = this.chargeTicks;
    const toolCooldowns = Object.fromEntries(Object.entries(this.toolReady).map(([id, end]) => [id, remaining(end, this.tick)]));
    const wheel = this.wheels.get(this.rifle.partIds[0]);
    const heat = wheel?.heat ?? 0;
    const alt = this.rifle.alt;
    const fuel = alt.action === 'flameCone' ? this.tanks.get(this.rifle.partIds[6])?.fuel ?? alt.maxFuel : 0;
    return {
      active: this.active, plan: plans[this.active], plans,
      ammo: {
        rifle: { loaded: this.ammo[this.rifle.feedId], reserve: this.reserve.rifle },
        revolver: { loaded: this.ammo[plans.revolver.feedId], reserve: this.reserve.revolver },
      },
      recoil: this.recoil(), ads: this.ads, zoom: this.ads && plan.weapon !== 'spear' ? plan.zoom : 1,
      guarding: this.guarding, charging: this.chargeStart !== null, chargeTicks,
      heavy: chargeTicks >= this.plans.spear.chargeTicks, thrust: this.thrust && {
        ...this.thrust,
        // Normalized extension. Keep the contact pose available across skipped render frames.
        progress: this.tick < this.thrust.contact
          ? 1 - (this.thrust.contact - this.tick) / plans.spear.contactTicks
          : (this.lockedUntil - this.tick) / (this.lockedUntil - this.thrust.contact),
      },
      drawTicks: remaining(this.drawUntil, this.tick), lockTicks: remaining(this.lockedUntil, this.tick),
      cycleTicks: remaining(this.nextShot[this.active], this.tick), toolCooldowns,
      reloadTicks: this.reload ? this.reload.seatAt - this.tick : 0,
      reloadSeated: this.reload?.seated ?? 0,
      reloadEjected: this.reload?.ejected ?? 0,
      spentCases: this.spent[plans.revolver.feedId] ?? 0,
      fit: this.fit && { ...this.fit, ticks: this.fit.ends - this.tick },
      heat, warning: !!wheel && heat >= wheel.config.warning && heat < wheel.config.jam,
      jamTicks: remaining(wheel?.jam ?? 0, this.tick), ventTicks: remaining(wheel?.vent ?? 0, this.tick),
      clamped: this.clamped, ripTicks: this.ripTicks,
      planted: this.planted, rooted: this.rooted, palmLatched: this.palm, fuel,
      settledTicks: this.settledTicks, effectiveRange: this.effectiveRange,
    };
  }

  clearInput() {
    this.queue = emptyQueue();
    this.chargeStart = null;
    this.suppressHeld ||= this.held;
    this.ads = this.guarding = this.held = this.planted = false;
    this.settledTicks = 0;
  }

  private cancelReload(events: SimEvent[]) {
    if (!this.reload) return;
    events.push({ tick: this.tick, source: 'player', type: 'reloadCancel', weapon: this.reload.weapon });
    this.reload = null;
  }

  equip(weapon: WeaponId, socket: number, id: string, mode: 'field' | 'bench', events: SimEvent[]): Result<Fit> {
    const result = validatePart(weapon, socket, id, mode);
    if (!result.ok) return result;
    if (this.busy || this.clamped) return { ok: false, error: 'busy' };
    if (this.plans[weapon].partIds[socket - 1] === id) return { ok: false, error: 'already-mounted' };
    this.clearInput();
    this.palm = false;
    this.cancelReload(events);
    if (mode === 'bench') this.install(result.value, events);
    else this.fit = { ...result.value, ends: this.tick + FIELD_SWAP_TICKS };
    return result;
  }

  private install({ weapon, socket, partId }: Fit, events: SimEvent[]) {
    const ids = [...this.plans[weapon].partIds];
    ids[socket - 1] = partId;
    const plan = build(weapon, ids);
    if (plan.weapon !== 'spear') this.ammo[plan.feedId] ??= 0;
    this.plans = { ...this.plans, [weapon]: plan };
    events.push({ type: 'partSwapped', tick: this.tick, source: 'player', weapon, socket, partId });
  }

  private seat(events: SimEvent[]) {
    if (this.reload?.weapon === 'revolver' && !this.reload.seated) {
      const { feedId, reloadTicks } = this.plans.revolver;
      if (this.tick === this.reload.seatAt - reloadTicks + Math.min(EJECT_TICKS, reloadTicks)) {
        this.reload.ejected = this.spent[feedId] ?? 0;
        this.spent[feedId] = 0;
      }
    }
    if (!this.reload || this.reload.seatAt > this.tick) return;
    const { weapon } = this.reload;
    const { feedId, reservePerRound: cost, capacity, roundsPerSeat, reloadTicks } = this.plans[weapon];
    const rounds = Math.min(roundsPerSeat, capacity - this.ammo[feedId], Math.floor(this.reserve[weapon] / cost));
    this.reserve[weapon] -= rounds * cost;
    this.ammo[feedId] += rounds;
    this.reload.seated += rounds;
    const final = this.reserve[weapon] < cost || this.ammo[feedId] === capacity;
    events.push({ type: 'reloadSeat', tick: this.tick, source: 'player', weapon, rounds, final });
    if (final) this.reload = null;
    else this.reload.seatAt += reloadTicks;
  }

  private resources(down: boolean, flame: boolean, events: SimEvent[]) {
    for (const [id, tank] of this.tanks) {
      if (flame && id === this.rifle.partIds[6]) tank.idle = 0;
      else if (tank.fuel < tank.config.maxFuel && ++tank.idle >= tank.config.regenTicks) {
        tank.fuel++;
        tank.idle = 0;
      }
    }
    for (const [id, wheel] of this.wheels) {
      const { config } = wheel;
      if (wheel.jam === this.tick || wheel.vent === this.tick) wheel.heat = 0;
      if (!wheel.heat || wheel.jam > this.tick || wheel.vent > this.tick) continue;
      if (down && this.active === 'rifle' && id === this.rifle.partIds[0] && !this.reload) {
        wheel.idle = 0;
      } else if (wheel.heat >= config.warning) {
        wheel.vent = this.tick + config.ventTicks;
        events.push({ type: 'ratchetVent', tick: this.tick, source: 'player', weapon: 'rifle', duration: config.ventTicks });
      } else if (++wheel.idle >= config.idleTicks) wheel.heat = 0;
    }
  }

  // The world moves the player and collects loose rounds before debiting a volley.
  finishStep(intent: Intent, events: SimEvent[]): Attack | undefined {
    if (intent?.type !== 'trigger') return intent;
    const { plan, yaw, pitch } = intent;
    const { weapon, feedId } = plan;
    const wheel = plan.heat ? this.wheels.get(plan.partIds[0]) ??
      { heat: 0, config: plan.heat, jam: 0, vent: 0, idle: 0 } : null;
    if (this.tick < this.nextShot[weapon] || (wheel && this.tick < Math.max(wheel.jam, wheel.vent))) return;
    if (this.reload && plan.weapon === 'revolver' && !plan.cancelLosesUnseated && !this.reload.seated) return;
    const pressed = this.queue.primary >= this.tick;
    this.queue.primary = -1;
    if (!this.ammo[feedId]) {
      if (pressed) events.push({ type: 'dryClick', source: 'player', weapon, tick: this.tick });
      return;
    }
    this.cancelReload(events);
    this.ammo[feedId]--;
    if (weapon === 'revolver') this.spent[feedId] = (this.spent[feedId] ?? 0) + 1;
    const palm = this.palm && plan.alt?.action === 'palmBrake' ? plan.alt : null;
    this.palm = false;
    const scale = this.anchor?.config.recoilScale ?? palm?.recoilScale ?? 1;
    this.nextShot[weapon] = this.tick + plan.cycleTicks + (palm?.extraCycleTicks ?? 0);
    const shot = {
      type: 'shot', weapon, yaw, pitch, shotId: ++this.shotId, partIds: plan.partIds,
      damage: plan.damage, range: this.effectiveRange, lanesDeg: plan.lanesDeg, alertRadius: plan.alertRadius,
      audioCue: plan.audioCue, traces: [],
      ...(plan.weapon === 'rifle' ? { chokeBurst: plan.chokeBurst, pierceExtra: this.planted ? plan.plantOnGroundedAds?.pierceExtra : 0 }
        : { scorch: plan.scorch, interrupt: !!plan.interruptWindupRange && this.ads }),
    } satisfies Attack;
    events.push({ ...shot, tick: this.tick, source: 'player' });
    this.kicks.push({ tick: this.tick, pitch: plan.pitchDeg * DEG * scale, yaw: plan.yawDeg * DEG * this.yawSign * scale });
    if (plan.yawDeg) this.yawSign *= -1;
    if (wheel) {
      this.wheels.set(plan.partIds[0], wheel);
      wheel.idle = 0;
      if (++wheel.heat === wheel.config.jam) {
        wheel.jam = this.tick + wheel.config.jamTicks;
        events.push({ type: 'ratchetJam', tick: this.tick, source: 'player', weapon: 'rifle', duration: wheel.config.jamTicks });
      }
    }
    return shot;
  }

  private spear(yaw: number, pitch: number, events: SimEvent[]): Attack | undefined {
    const plan = this.plans.spear;
    if (this.thrust && this.thrust.contact === this.tick) {
      const { heavy } = this.thrust;
      if (heavy && plan.heavyRecoilBack) this.travel = { ...plan.heavyRecoilBack, yaw: yaw + Math.PI };
      const attack = {
        type: 'spearThrust', weapon: 'spear', yaw, pitch, shotId: ++this.shotId, partIds: plan.partIds,
        heavy, damage: heavy ? plan.heavyDamage : plan.lightDamage, range: this.effectiveRange,
        width: plan.width, rust: plan.rust, pull: heavy ? undefined : plan.lightPull, guardBreak: heavy,
      } as const;
      events.push({ ...attack, tick: this.tick, source: 'player' });
      return attack;
    }
    if (this.busy) return;
    if (this.queue.primary >= this.tick) {
      this.chargeStart ??= this.tick;
      this.queue.primary = -1;
    }
    if (this.chargeStart === null) return;
    this.guarding = false;
    if (this.held) return;
    const heavy = this.tick - this.chargeStart >= plan.chargeTicks;
    this.chargeStart = null;
    events.push({ type: 'spearSwing', source: 'player', tick: this.tick });
    this.thrust = { heavy, contact: this.tick + plan.contactTicks };
    this.rooted = heavy && !!plan.heavyRoot;
    if (heavy && plan.heavyLunge) this.travel = { ...plan.heavyLunge, yaw };
    this.nextShot.spear = this.lockedUntil = this.tick +
      (heavy ? plan.heavyTicks + (plan.heavyGuardBreak?.extraRecoveryTicks ?? 0) : plan.lightTicks);
  }

  private alternate(plan: Plans[Firearm], input: SimInput, pose: Pose, yaw: number, pitch: number,
    events: SimEvent[]): Attack | undefined {
    const { weapon, alt, partIds } = plan;
    const tool = partIds[partIds.length - 1];
    const tick = this.tick;
    if (!alt || tick < (this.toolReady[tool] ?? 0)) return;
    this.queue.alt = -1;
    if (alt.action === 'barrierClamp') {
      if (this.anchor) {
        this.cancelReload(events);
        this.anchor.ripUntil = tick + alt.ripTicks;
        this.clearInput();
        events.push({ type: 'anchorChange', source: 'player', tick, state: 'ripping' });
      } else {
        if (pose.grounded && pose.railDistance <= alt.maxDistance) this.anchor = { yaw, config: alt, ripUntil: 0 };
        events.push({ type: 'anchorChange', source: 'player', tick, state: this.anchor ? 'clamped' : 'miss' });
      }
      return;
    }
    if (alt.action === 'palmBrake') {
      this.palm = !this.palm;
      return;
    }
    if (alt.action === 'flameCone') {
      const tank = this.tanks.get(tool) ?? { fuel: alt.maxFuel, idle: 0, config: alt };
      if (!tank.fuel) return;
      tank.fuel--;
      tank.idle = 0;
      this.tanks.set(tool, tank);
      this.toolReady[tool] = tick + alt.tickInterval;
      const pulse = { type: 'altFire', weapon, yaw, pitch, shotId: ++this.shotId, partIds,
        action: alt.action, range: alt.range, damage: alt.damage, coneDeg: alt.coneDeg } as const;
      events.push({ ...pulse, tick, source: 'player' });
      return pulse;
    }
    if (alt.action === 'ripcordSidestep' && !pose.grounded) return;
    this.toolReady[tool] = tick + alt.resetTicks;
    this.lockedUntil = tick + alt.lockTicks;
    if (alt.action === 'ripcordSidestep') {
      this.travel = { ...alt, yaw: yaw + ((input.moveX ?? 0) < 0 ? 1 : -1) * Math.PI / 2 };
      return;
    }
    const attack = { type: 'altFire', weapon, yaw, pitch, shotId: ++this.shotId, partIds,
      action: alt.action, range: alt.range, damage: alt.damage, travel: alt.travel, separation: alt.separation } as const;
    events.push({ ...attack, tick, source: 'player' });
    return attack;
  }

  /** Deadlines are absolute. A duration N begun at T is ready before requests at T + N. */
  step(input: SimInput, tick: number, baseYaw: number, basePitch: number, events: SimEvent[], pose = still): Attack | undefined {
    return this.finishStep(this.beginStep(input, tick, baseYaw, basePitch, events, pose), events);
  }

  beginStep(input: SimInput, tick: number, baseYaw: number, basePitch: number, events: SimEvent[], pose: Pose): Intent {
    this.tick = tick;
    this.travel = undefined;
    if (tick >= this.lockedUntil) this.thrust = null;
    this.rooted = !!(this.thrust?.heavy && tick <= this.thrust.contact && this.plans.spear.heavyRoot);
    this.planted = false;
    this.kicks = this.kicks.filter(k => tick - k.tick < 24);
    this.seat(events);
    if (this.fit && tick >= this.fit.ends) {
      this.install(this.fit, events);
      this.fit = null;
    }
    if (this.anchor?.ripUntil) {
      if (tick < this.anchor.ripUntil) input = {};
      else {
        this.releaseAnchor();
        events.push({ type: 'anchorChange', source: 'player', tick, state: 'released' });
      }
    }
    if (input.cancel) {
      this.cancelReload(events);
      this.clearInput();
      input = { primaryHeld: input.primaryHeld };
      this.suppressHeld = !!input.primaryHeld;
    }
    if (!input.primaryHeld || input.primaryPressed) this.suppressHeld = false;
    const down = !!input.primaryHeld && !input.primaryReleased && !this.suppressHeld;
    const q = this.queue;
    const expires = tick + BUFFER_TICKS;
    if (input.primaryPressed || (down && !this.held)) q.primary = expires;
    this.held = down;
    if (input.reloadPressed) q.reload = expires;
    if (input.altPressed) q.alt = expires;
    if (input.switchTo && !this.clamped) {
      q.target = input.switchTo;
      q.draw = Math.max(expires, this.fit?.ends ?? 0);
    }
    const flame = this.active === 'rifle' && this.rifle.alt.action === 'flameCone' && !!input.altHeld;
    this.resources(down, flame, events);
    const wasGuarding = this.guarding;
    const wasAiming = this.ads;
    this.ads = this.guarding = false;
    const recoil = this.recoil();
    const yaw = this.constrainYaw(baseYaw + recoil.yaw);
    const pitch = basePitch + recoil.pitch;
    if (this.thrust) return this.spear(yaw, pitch, events);
    if (this.busy || this.anchor?.ripUntil) {
      this.settledTicks = 0;
      return;
    }
    if (q.draw >= tick && q.target && q.target !== this.active && !this.clamped) {
      this.cancelReload(events);
      const from = this.active;
      this.active = q.target;
      this.palm = false;
      this.drawUntil = tick + this.plan.drawTicks;
      this.clearInput();
      events.push({ type: 'weaponSwitch', tick, source: 'player', from, weapon: this.active });
      return;
    }
    const plan = this.plan;
    if (plan.weapon === 'spear') {
      this.guarding = !!input.ads;
      const attack = this.spear(yaw, pitch, events);
      if (this.guarding && !wasGuarding) events.push({ type: 'spearGuard', source: 'player', tick });
      return attack;
    }
    this.ads = !!input.ads;
    if (plan.weapon === 'rifle' && this.ads && pose.grounded) {
      this.planted = !!plan.plantOnGroundedAds;
      const slide = plan.sprintAdsSlide;
      const stock = plan.partIds[3];
      if (slide && !wasAiming && pose.sprinting && !this.clamped && tick >= (this.toolReady[stock] ?? 0)) {
        this.travel = { ...slide, yaw: baseYaw };
        this.toolReady[stock] = tick + slide.resetTicks;
      }
    }
    this.settledTicks = this.ads && (this.movementLocked || pose.stationary) ?
      Math.min(plan.settleTicks, this.settledTicks + 1) : 0;
    const { weapon, feedId } = plan;
    if (q.reload >= tick && plan.manualReload && !this.reload && this.ammo[feedId] < plan.capacity &&
        this.reserve[weapon] >= plan.reservePerRound) {
      q.reload = -1;
      this.reload = { weapon, seatAt: tick + plan.reloadTicks, seated: 0, ejected: 0 };
      events.push({ type: 'reloadStart', source: 'player', weapon, tick });
      return;
    }
    const ready = tick >= (this.toolReady[plan.partIds.at(-1)!] ?? 0);
    if (flame || (q.alt >= tick && plan.alt && ready && (!this.reload || this.clamped))) {
      if (!this.reload || this.clamped) return this.alternate(plan, input, pose, yaw, pitch, events);
      return;
    }
    if (q.primary >= tick || (this.held && plan.trigger === 'hold')) return { type: 'trigger', plan, yaw, pitch };
  }
}
