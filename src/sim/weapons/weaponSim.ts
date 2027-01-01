import { BUFFER_TICKS, DEG, type Attack, type Firearm, type Fit, type Result, type SimEvent,
  type SimInput, type WeaponId } from '../types';
import { FIELD_SWAP_TICKS, PARTS, STARTERS, type PartId } from './catalog';
import { resolveWeapon, validatePart, type Plans, type WeaponPlan } from './resolver';

function build<W extends WeaponId>(weapon: W, ids: readonly PartId[]): Plans[W] {
  const result = resolveWeapon(weapon, ids);
  if (!result.ok) throw new Error(result.error);
  return result.value;
}

const RATCHET_HEAT = PARTS.ratchet.stats.heat;
const emptyQueue = () => ({ primary: -1, reload: -1, alt: -1, draw: -1, target: null as WeaponId | null });
const remaining = (end: number, tick: number) => Math.max(0, end - tick);
type Reload = { weapon: Firearm; seatAt: number; seated: number };
type Kick = { tick: number; yaw: number; pitch: number };

export class WeaponSim {
  private tick = 0;
  private shotId = 0;
  private plans: Plans = {
    rifle: build('rifle', STARTERS.rifle), revolver: build('revolver', STARTERS.revolver),
    spear: build('spear', STARTERS.spear),
  };
  // Ammo lives on the feed/cylinder, independently of draw and refit state.
  private ammo = { box_mag: 18, gate_six: 6 };
  private reserve = { rifle: 54, revolver: 24 };
  private active: WeaponId = 'rifle';
  private nextShot = { rifle: 0, revolver: 0, spear: 0 };
  private toolReady: Partial<Record<PartId, number>> = {};
  private reload: Reload | null = null;
  private fit: (Fit & { ends: number }) | null = null;
  private drawUntil = 0;
  private lockedUntil = 0;
  private jamUntil = 0;
  private ventUntil = 0;
  private heat = 0;
  private idleSince: number | null = null;
  private kicks: Kick[] = [];
  private yawSign = -1; // Camera yaw is positive left. First kick goes right.
  private queue = emptyQueue();
  private held = false;
  private suppressHeld = false;
  private chargeStart: number | null = null;
  private thrust: { heavy: boolean; contact: number } | null = null;
  private guarding = false;
  private ads = false;

  get plan(): WeaponPlan { return this.plans[this.active]; }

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
    const chargeTicks = this.chargeStart === null ? 0 : this.tick - this.chargeStart + 1;
    const toolCooldowns: Partial<Record<PartId, number>> = {};
    for (const id of Object.keys(this.toolReady) as PartId[]) {
      toolCooldowns[id] = remaining(this.toolReady[id]!, this.tick);
    }
    return {
      active: this.active, plan: plans[this.active], plans,
      ammo: {
        rifle: { loaded: this.ammo.box_mag, reserve: this.reserve.rifle },
        revolver: { loaded: this.ammo.gate_six, reserve: this.reserve.revolver },
      },
      recoil: this.recoil(), ads: this.ads, zoom: this.ads && plan.weapon !== 'spear' ? plan.zoom : 1,
      guarding: this.guarding, charging: this.chargeStart !== null, chargeTicks,
      heavy: chargeTicks >= this.plans.spear.chargeTicks, thrust: this.thrust && { ...this.thrust },
      drawTicks: remaining(this.drawUntil, this.tick), lockTicks: remaining(this.lockedUntil, this.tick),
      cycleTicks: remaining(this.nextShot[this.active], this.tick), toolCooldowns,
      reloadTicks: this.reload ? this.reload.seatAt - this.tick : 0,
      fit: this.fit && { ...this.fit, ticks: this.fit.ends - this.tick },
      heat: this.heat, warning: this.heat >= RATCHET_HEAT.warning && this.heat < RATCHET_HEAT.jam,
      jamTicks: remaining(this.jamUntil, this.tick), ventTicks: remaining(this.ventUntil, this.tick),
    };
  }

  clearInput() {
    this.queue = emptyQueue();
    this.chargeStart = null;
    this.suppressHeld ||= this.held;
    this.ads = this.guarding = this.held = false;
  }

  private cancelReload(events: SimEvent[]) {
    if (!this.reload) return;
    events.push({ tick: this.tick, source: 'player', type: 'reloadCancel', weapon: this.reload.weapon });
    this.reload = null;
  }

  get busy() {
    return !!this.fit || this.tick < this.lockedUntil || this.tick < this.drawUntil;
  }

  equip(weapon: WeaponId, socket: number, id: string, mode: 'field' | 'bench', events: SimEvent[]): Result<Fit> {
    const result = validatePart(weapon, socket, id, mode);
    if (!result.ok) return result;
    if (this.busy) return { ok: false, error: 'busy' };
    if (this.plans[weapon].partIds[socket - 1] === id) return { ok: false, error: 'already-mounted' };
    this.clearInput();
    this.cancelReload(events);
    if (mode === 'bench') this.install(result.value, events);
    else this.fit = { ...result.value, ends: this.tick + FIELD_SWAP_TICKS };
    return result;
  }

  private install({ weapon, socket, partId }: Fit, events: SimEvent[]) {
    const ids = [...this.plans[weapon].partIds];
    ids[socket - 1] = partId;
    this.plans = { ...this.plans, [weapon]: build(weapon, ids) };
    events.push({ type: 'partSwapped', tick: this.tick, source: 'player', weapon, socket, partId });
  }

  private seat(events: SimEvent[]) {
    if (!this.reload || this.reload.seatAt > this.tick) return;
    const { weapon } = this.reload;
    const plan = this.plans[weapon];
    const feed = weapon === 'rifle' ? 'box_mag' : 'gate_six';
    const rounds = Math.min(plan.roundsPerSeat, plan.capacity - this.ammo[feed], this.reserve[weapon]);
    this.reserve[weapon] -= rounds;
    this.ammo[feed] += rounds;
    this.reload.seated += rounds;
    events.push({ type: 'reloadSeat', tick: this.tick, source: 'player', weapon, rounds });
    if (!this.reserve[weapon] || this.ammo[feed] === plan.capacity) this.reload = null;
    else this.reload.seatAt += plan.reloadTicks;
  }

  private heatStep(triggerDown: boolean, events: SimEvent[]) {
    if (this.jamUntil === this.tick || this.ventUntil === this.tick) this.heat = 0;
    if (!this.heat || this.jamUntil > this.tick || this.ventUntil > this.tick) return;
    const heat = this.plans.rifle.heat;
    if (triggerDown && this.active === 'rifle' && heat && !this.reload) {
      this.idleSince = null;
      return;
    }
    this.idleSince ??= this.tick;
    const config = heat ?? RATCHET_HEAT;
    if (this.heat >= config.warning) {
      this.ventUntil = this.tick + config.ventTicks;
      events.push({ type: 'ratchetVent', tick: this.tick, source: 'player', weapon: 'rifle', duration: config.ventTicks });
    } else if (this.tick - this.idleSince + 1 >= config.idleTicks) {
      this.heat = 0;
    }
  }

  private fire(plan: Plans[Firearm], yaw: number, pitch: number, events: SimEvent[]): Attack | undefined {
    const { weapon } = plan;
    const feed = weapon === 'rifle' ? 'box_mag' : 'gate_six';
    if (this.tick < this.nextShot[weapon] || (weapon === 'rifle' && this.tick < Math.max(this.jamUntil, this.ventUntil))) return;
    if (this.reload?.weapon === 'revolver' && !this.reload.seated) return;
    const pressed = this.queue.primary >= this.tick;
    if (!pressed && !(this.held && plan.trigger === 'hold')) return;
    this.queue.primary = -1;
    if (!this.ammo[feed]) {
      if (pressed) events.push({ type: 'dryClick', source: 'player', weapon, tick: this.tick });
      return;
    }
    this.cancelReload(events);
    this.ammo[feed]--;
    this.nextShot[weapon] = this.tick + plan.cycleTicks;
    const shot = {
      type: 'shot', weapon, yaw, pitch, shotId: ++this.shotId, partIds: plan.partIds,
      damage: plan.damage, range: plan.range, lanesDeg: plan.lanesDeg, alertRadius: plan.alertRadius,
    } as const;
    events.push({ ...shot, tick: this.tick, source: 'player' });
    this.kicks.push({ tick: this.tick, pitch: plan.pitchDeg * DEG, yaw: plan.yawDeg * DEG * this.yawSign });
    if (plan.yawDeg) this.yawSign *= -1;
    if (plan.heat) {
      this.idleSince = null;
      if (++this.heat === plan.heat.jam) {
        this.jamUntil = this.tick + plan.heat.jamTicks;
        events.push({ type: 'ratchetJam', tick: this.tick, source: 'player', weapon: 'rifle', duration: plan.heat.jamTicks });
      }
    }
    return shot;
  }

  private spear(yaw: number, pitch: number, events: SimEvent[]): Attack | undefined {
    const plan = this.plans.spear;
    if (this.thrust && this.thrust.contact === this.tick) {
      const { heavy } = this.thrust;
      this.thrust = null;
      const attack = {
        type: 'spearThrust', weapon: 'spear', yaw, pitch, shotId: ++this.shotId, partIds: plan.partIds,
        heavy, damage: heavy ? plan.heavyDamage : plan.lightDamage, range: plan.range, width: plan.width, rust: plan.rust,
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
    this.thrust = { heavy, contact: this.tick + plan.contactTicks };
    this.nextShot.spear = this.lockedUntil = this.tick + (heavy ? plan.heavyTicks : plan.lightTicks);
  }

  /** Deadlines are absolute. A duration N begun at T is ready before requests at T + N. */
  step(input: SimInput, tick: number, baseYaw: number, basePitch: number, events: SimEvent[]): Attack | undefined {
    this.tick = tick;
    this.kicks = this.kicks.filter(k => tick - k.tick < 24);
    this.seat(events);
    if (this.fit && tick >= this.fit.ends) {
      this.install(this.fit, events);
      this.fit = null;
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
    if (input.switchTo) {
      q.target = input.switchTo;
      q.draw = Math.max(expires, this.fit?.ends ?? 0);
    }
    this.heatStep(down, events);
    this.ads = this.guarding = false;
    const recoil = this.recoil();
    const yaw = baseYaw + recoil.yaw;
    const pitch = basePitch + recoil.pitch;
    if (this.thrust) return this.spear(yaw, pitch, events);
    if (this.busy) return;
    if (q.draw >= tick && q.target && q.target !== this.active) {
      this.cancelReload(events);
      const from = this.active;
      this.active = q.target;
      this.drawUntil = tick + this.plan.drawTicks;
      this.clearInput();
      events.push({ type: 'weaponSwitch', tick, source: 'player', from, weapon: this.active });
      return;
    }
    const plan = this.plan;
    if (plan.weapon === 'spear') {
      this.guarding = !!input.ads;
      return this.spear(yaw, pitch, events);
    }
    this.ads = !!input.ads;
    const weapon = plan.weapon;
    const feed = weapon === 'rifle' ? 'box_mag' : 'gate_six';
    if (q.reload >= tick && !this.reload && this.ammo[feed] < plan.capacity && this.reserve[weapon]) {
      q.reload = -1;
      this.reload = { weapon, seatAt: tick + plan.reloadTicks, seated: 0 };
      events.push({ type: 'reloadStart', source: 'player', weapon, tick });
      return;
    }
    const tool = plan.partIds[plan.partIds.length - 1];
    const alt = plan.alt;
    if (q.alt >= tick && alt && !this.reload && tick >= (this.toolReady[tool] ?? 0)) {
      q.alt = -1;
      this.toolReady[tool] = tick + alt.resetTicks;
      this.lockedUntil = tick + alt.lockTicks;
      const attack = {
        type: 'altFire', weapon, yaw, pitch, shotId: ++this.shotId, partIds: plan.partIds,
        action: alt.action, range: alt.range, damage: alt.damage, travel: alt.travel, separation: alt.separation,
      } as const;
      events.push({ ...attack, tick, source: 'player' });
      return attack;
    }
    return this.fire(plan, yaw, pitch, events);
  }
}
