import { BENCH_SOCKETS, FIELD_SWAP_TICKS, FIXED_HZ, PARTS, SOCKETS,
  catalogRevision, listParts, type WeaponId, type SimEvent, type SimSnapshot } from '../sim';
import { AnnexHud, consolePanel, safe as escape, visePanel } from './annexHud';
import type { Camera } from 'three';
import '../styles/annex.css';

export type Overlay = 'field' | 'vise' | 'pause' | 'console' | null;
export const slots = ['rifle', 'revolver', 'spear'] as const;

export function choices(weapon: WeaponId, socket: number) {
  return listParts({ weapon, socket }).map(p => p.id);
}

function label(node: HTMLElement, value: string) {
  if (node.textContent !== value) node.textContent = value;
}

export class RangeHud {
  private readonly annexHud: AnnexHud;
  private root = document.createElement('div');
  private feedbackUntil = 0;
  private message = '';
  private currentParts = '';
  selected: WeaponId = 'rifle';
  private overlayKey = '';

  private node(selector: string) {
    return this.root.querySelector<HTMLElement>(selector)!;
  }

  constructor(parent: HTMLElement, action: (name: string) => void) {
    this.root.className = 'hud-layer';
    this.root.innerHTML = `
      <div class="hud-controls">
        <kbd>WASD</kbd> Move <kbd>Shift</kbd> Run <kbd>Space</kbd> Jump<br>
        <kbd>LMB</kbd>/<kbd>Enter</kbd> Fire <kbd>RMB</kbd> Aim / Guard <kbd>F</kbd> Alt<br>
        <kbd>R</kbd> Load <kbd>Q</kbd> Fit <kbd>T</kbd> Reset <kbd>P</kbd> Pause
        <br><kbd>G</kbd> <span class="bay-switch">Combat Annex</span><span class="pit-key" hidden>　<kbd>N</kbd> Pit console</span>
      </div>
      <div class="hud-top">
        <div class="hud-pill" data-testid="cans-counter"><strong></strong><span hidden class="badge-tag fit"></span></div>
        <div class="hud-pill vise-near" data-testid="vise-prompt"><b>[E]</b> DOCK VISE</div>
      </div>
      <div class="lock-hint">CLICK VIEWPORT TO LOCK AIM</div>
      <div class="reticle"><div class="reticle-dot"></div>
        ${['top','right','bottom','left'].map(d => `<i class="reticle-tick ${d}"></i>`).join('')}
      </div>
      <div class="optic-mark" aria-hidden="true" hidden></div>
      <div class="hud-feedback"></div>
      <div class="tool-state" data-testid="tool-state"></div>
      <div class="hud-bottom-left">
        <div class="hud-card">
          <div class="hud-label bay-label">Firing range　//　08 m</div>
          <div class="hud-row"><b class="hud-value"></b><span class="hud-sub"></span></div>
          <div class="health-rail" hidden><i></i></div>
          <div class="hud-label hint"></div>
        </div>
      </div>
      <div class="hud-bottom-right">
        <div class="weapon-slots">${['Rifle','Six-Shooter','Spear'].map((name, i) =>
          `<div class="weapon-slot">[${i+1}] ${name}</div>`).join('')}</div>
        <div class="hud-card ammo-card" style="width:100%">
          <div class="hud-row"><span class="hud-label status"></span>
            <div class="ammo-count" data-testid="ammo-counter"><span class="loaded"></span><span class="reserve"></span></div>
          </div>
          <div class="status-bar-track"><div class="status-bar-fill"></div></div>
          <div class="part-tags"></div>
        </div>
      </div>
      <div class="overlay-backdrop"><section role="dialog" aria-labelledby="menu-title"
        class="overlay-panel"></section></div>`;
    parent.appendChild(this.root);
    this.annexHud = new AnnexHud(this.root);
    this.node('.overlay-panel').addEventListener('click', event => {
      const button = (event.target as HTMLElement).closest('button');
      if (button?.dataset.action) action(button.dataset.action);
    });
  }

  resize(width: number, height: number) {
    this.annexHud.resize(width,height);
    const ratio = Math.min(width / 1280, height / 720);
    this.root.style.setProperty('--ui-scale', String(Math.max(0.9, Math.min(1.9, 1 + (ratio - 1) * 0.85))));
  }

  setInspecting(active: boolean) {
    this.root.classList.toggle('inspecting', active);
  }

  setSightBlend(blend: number, tube: boolean) {
    // Use the actual pose fraction even on a reversal halfway to the sights.
    this.node('.reticle').style.opacity = String(1 - blend);
    this.node('.optic-mark').hidden = !tube || blend < 1;
  }

  notify(events: SimEvent[]) {
    for (const e of events) {
      if (e.type === 'salvage' || e.type === 'respawn' || e.type === 'pitReset') {
        this.feedbackUntil = e.tick + 75;
        this.message = e.type === 'salvage' ? PARTS[e.partId].name + (PARTS[e.partId].mode === 'bench' ? ' · in satchel' : ' · in roll')
          : e.type === 'respawn' ? 'Back in the pit · 2s protected' : 'Pit cleared';
      }
      if (e.type === 'shot' || e.type === 'altFire' || e.type === 'spearThrust') this.feedbackUntil = 0;
      if (e.type === 'guardHit') {
        this.feedbackUntil = e.tick + 42;
        this.message = 'Guarded · hold to pierce';
      }
      if (e.type === 'canHit' && (e.interrupted || e.guardBroken)) {
        this.feedbackUntil = e.tick + 36;
        this.message = e.interrupted ? 'Interrupted' : 'Guard broken';
      }
      if (e.type === 'ammoPickup' || e.type === 'anchorChange') {
        this.feedbackUntil = e.tick + 30;
        this.message = e.type === 'ammoPickup' ? '+' + e.rounds + (e.magnet ? ' loaded' : ' reserve')
          : e.state === 'miss' ? 'Face the striped rail' : e.state === 'released' ? 'Released' : '';
      }
      if (e.type === 'pistolPickup') {
        this.feedbackUntil = e.tick + 54;
        this.message = '+' + e.rounds + ' Six-Shooter reserve';
      }
      if (e.type === 'dryClick' || e.type === 'partSwapped' || e.type === 'cansReset') {
        this.feedbackUntil = e.tick + 36;
        this.message = e.type === 'dryClick' ? 'Empty'
          : e.type === 'partSwapped' ? PARTS[e.partId].name + ' fitted' : 'Targets reset';
      }
    }
  }

  drawCombat(s: SimSnapshot, camera: Camera) {
    if (s.annex) this.annexHud.draw(s.annex,camera,s.reducedShake);
  }

  clearFeedback() { this.feedbackUntil = 0; }

  private menu(s: SimSnapshot, mode: Overlay, muted: boolean) {
    const active = this.selected;
    const { plans, fit } = s.weapon;
    const plan = plans[active];
    const a = s.annex;
    const key = mode ? JSON.stringify([mode, active, catalogRevision(), muted, s.reducedShake, plan.partIds, fit?.partId,
      a && [a.preset,a.role,a.settings,a.loot.kills,a.loot.partsDropped,a.loot.satchel,a.loot.roll]]) : 'closed';
    if (this.overlayKey === key) return;
    this.overlayKey = key;
    this.node('.overlay-backdrop').classList.toggle('open', !!mode);
    if (!mode) return;
    const panel = this.node('.overlay-panel');
    panel.className = 'overlay-panel ' + mode;
    if (mode === 'console' && a) {
      panel.innerHTML = consolePanel(a);
      return;
    }
    if (mode === 'vise' && a) {
      panel.className = 'overlay-panel annex-vise';
      panel.innerHTML = visePanel(a,s);
      return;
    }
    const button = (id: string, title: string, primary = false) =>
      `<button class="btn${primary ? ' primary' : ''}" data-action="${id}">${title}</button>`;
    if (mode === 'pause') {
      panel.innerHTML = `<h2 class="overlay-title" id="menu-title">${a ? 'Annex' : 'Range'} paused</h2>
        <p class="overlay-subtitle">WASD to move • Mouse or arrows to look • Q to change fittings</p>
        <div class="swap-grid">${button('mute', 'Mute [M]　' + (muted ? 'On' : 'Off'))}
        ${button('shake', 'Reduced shake　' + (s.reducedShake ? 'On' : 'Off'))}</div>
        <div class="overlay-actions">${button('reset', a ? 'Clear Pit' : 'Reset Range')}${button('resume', 'Resume', true)}</div>`;
      return;
    }
    const vise = mode === 'vise';
    const rows = SOCKETS[active].map((name, i) => {
      const socket = i + 1;
      const parts = listParts({ weapon: active, socket });
      const core = socket <= BENCH_SOCKETS[active];
      const locked = core && !vise;
      const jaws = '<span style="color:var(--carry)">⊙ ┗┛ ⊙　AT VISE ONLY</span>';
      return `<div class="swap-group" data-socket="${socket}">
        <div class="swap-group-title">[${socket}] ${name} ${locked ? jaws : ''}</div>
        <div class="swap-buttons">${parts.map(({ id, origin, name, summary }) => {
          const selected = id === plan.partIds[i];
          return `<button class="btn ${core ? 'core' : ''} ${selected ? 'active' : ''}" data-part="${escape(id)}" data-action="fit:${escape(id)}"
            aria-label="${escape(name)}" aria-pressed="${selected}" ${locked || selected || fit ? 'disabled' : ''}>
            <span class="origin">${a && !core ? a.loot.roll.includes(id) ? 'Roll' : 'Loan' : origin}</span>${escape(name)}${fit?.partId === id ? ' …' : ''}
            <small>${escape(summary)}</small></button>`;
        }).join('')}</div></div>`;
    });
    panel.innerHTML = `<h2 class="overlay-title" id="menu-title">${vise ? 'Vise bench' : 'Field quick-swap'}　/　${active}</h2>
      <div class="kit-tabs">${slots.map((id, i) =>
        `<button class="btn ${active === id ? 'active' : ''}" data-action="kit:${id}" aria-pressed="${active === id}">${['Rifle','Six-Shooter','Spear'][i]}</button>`
      ).join('')}${button('close', vise ? '[E] Undock' : '[Q] Close', true)}</div>
      <p class="overlay-subtitle">${a ? 'Try any ring fitting on loan. Take salvaged cores to the Annex vise.' : 'Press a socket number to cycle, or select a fitting.'}</p>
      <div class="swap-grid">${rows.join('')}</div>`;
  }

  update(s: SimSnapshot, mode: Overlay, locked: boolean, muted: boolean) {
    const { player: p, range, weapon: w, annex: a } = s;
    if (a?.enemies.length && this.message === 'Pit cleared') this.clearFeedback();
    this.annexHud.update(s,!!mode);
    this.menu(s, mode, muted);
    this.node('.lock-hint').classList.toggle('hidden', locked || !!mode);
    let knocked = 0, recentHit = false;
    for (const can of range.cans) {
      if (can.standing || can.contactTick > s.tick) continue;
      knocked++;
      if (s.tick - can.contactTick < 11) recentHit = true;
    }
    const clear = !a && knocked === range.cans.length;
    label(this.node('.bay-switch'),a ? 'Firing range' : 'Combat Annex');
    this.node('.pit-key').hidden = !a || !!s.gate?.passage;
    label(this.node('.hud-pill strong'), s.gate?.passage ? 'EAST SPUR　/　AIRLOCK' : a ? `[N] PIT CONSOLE　/　${a.enemies.filter(e => e.hp > 0).length} LIVE　·　${a.loot.kills} KILL${a.loot.kills === 1 ? '' : 'S'}`
      : `CANS: ${knocked} / ${range.cans.length}`);
    this.node('.hud-pill').classList.toggle('cans-clear', clear);
    const timer = this.node('.badge-tag');
    timer.hidden = !clear;
    label(timer, !clear ? '' : range.autoResetEnabled ? (range.resetTimerTicks / FIXED_HZ).toFixed(1) + 's' : '[T] RESET');
    this.node('.vise-near').style.display = s.nearVise && !mode && !a?.loot.focus ? '' : 'none';
    const reticle = this.node('.reticle');
    reticle.classList.toggle('hit', a ? a.tick-a.hitAt < 11 : recentHit);
    reticle.classList.toggle('spread-fan', w.plan.weapon !== 'spear' &&
      (w.plan.lanesDeg.length > 1 || (w.plan.weapon === 'rifle' && !!w.plan.guideDeg)));
    const tags: string[] = [];
    if (w.active === 'rifle') {
      if (w.clamped && !w.ripTicks) tags.push('Clamped · F to release');
      if (w.planted) tags.push('Planted · +' + w.plans.rifle.plantOnGroundedAds?.pierceExtra + ' pierce');
      if (!w.plans.rifle.manualReload) tags.push('Move to collect');
      if (range.mirror) tags.push(range.mirror === 'left' ? '◀ Rear left' : 'Rear right ▶');
    }
    if (w.palmLatched) tags.push('Brake latched');
    if (w.rooted) tags.push('Braced');
    if (w.plan.weapon !== 'spear' && (w.plan.settleTicks || w.plan.weapon === 'revolver' && w.plan.interruptWindupRange))
      tags.push(w.effectiveRange + ' m');
    label(this.node('.tool-state'), tags.join('  /  '));
    label(this.node('.bay-label'),a ? 'Combat Annex　//　09' : 'Firing range　//　08 m');
    this.node('.health-rail').hidden = !a;
    if (a) this.node('.health-rail i').style.width = a.hp+'%';
    label(this.node('.hud-value'),a ? a.settings.liveDamage ? Math.ceil(a.hp)+' HP' : 'GOD MODE'
      : !p.grounded ? 'AIRBORNE' : p.sprinting ? 'SPRINT' : 'GROUNDED');
    label(this.node('.hud-sub'),a ? a.settings.mode.toUpperCase() : Math.hypot(p.velocity.x, p.velocity.z).toFixed(1) + ' m/s');
    label(this.node('.hint'), s.gate?.passage ? '[E] Shutter　[G] Switch bay' : a ? `[G] Range　[Q] Fit　${a.loot.satchel.length}/2 cores` :
      '[Q] Fit　[E] Vise　[M] ' + (muted ? 'Unmute' : 'Mute'));
    const parts = JSON.stringify([catalogRevision(), ...w.plan.partIds]);
    if (parts !== this.currentParts) {
      this.currentParts = parts;
      this.root.querySelectorAll('.weapon-slot').forEach((el, i) => el.classList.toggle('active', w.active === slots[i]));
      this.node('.part-tags').innerHTML = w.plan.partIds.map(id =>
        `<span class="part-chip ${PARTS[id].mode === 'bench' ? 'core' : 'fit'}">${escape(PARTS[id].name)}</span>`).join('');
    }
    const ammo = w.active !== 'spear' && w.ammo[w.active];
    label(this.node('.loaded'), ammo ? String(ammo.loaded) : w.guarding ? 'GUARD' : w.heavy ? 'HEAVY' : 'MELEE');
    label(this.node('.reserve'), ammo ? ' / ' + ammo.reserve : '');
    const jam = w.active === 'rifle' && w.jamTicks > 0;
    const heat = w.active === 'rifle' && w.plans.rifle.heat;
    let status = '', progress = 0;
    if (jam && heat) {
      status = 'Jammed';
      progress = w.jamTicks / heat.jamTicks;
    } else if (w.fit) {
      status = 'Fitting';
      progress = 1 - w.fit.ticks / FIELD_SWAP_TICKS;
    } else if (w.reloadTicks && w.plan.weapon !== 'spear') {
      status = 'Reloading';
      progress = 1 - w.reloadTicks / w.plan.reloadTicks;
    } else if (w.charging) {
      status = w.heavy ? 'Release' : 'Charging';
      progress = Math.min(1, w.chargeTicks / w.plans.spear.chargeTicks);
    } else if (heat) {
      status = w.ventTicks ? 'Venting' : 'Heat ' + w.heat + ' / ' + heat.jam;
      progress = w.heat / heat.jam;
    } else if (ammo && w.plan.weapon !== 'spear') {
      progress = ammo.loaded / w.plan.capacity;
    }
    const bar = this.node('.status-bar-fill');
    bar.style.width = progress * 100 + '%';
    bar.classList.toggle('danger', jam || !!heat && w.warning);
    bar.classList.toggle('heat', !!heat && !jam && !w.warning);
    label(this.node('.status'), status || (ammo ? w.ads ? 'ADS ×' + w.zoom : ammo.loaded ? 'Loaded' : 'Empty' : 'Hold to charge'));
    const feedback = this.node('.hud-feedback');
    const empty = this.message === 'Empty' && w.active !== 'spear';
    let hint = this.message;
    if (empty) {
      hint = 'Empty • R to reload';
      if (w.active === 'rifle' && !w.plans.rifle.manualReload) hint = 'Empty · move near loose rounds';
      if (w.active === 'revolver' && w.ammo.revolver.reserve < w.plans.revolver.reservePerRound) {
        hint = 'Empty · walk over a blue pistol box';
      }
    }
    const notice = jam || w.reloadTicks || w.fit ? status : this.feedbackUntil > s.tick ? hint : '';
    feedback.classList.toggle('beside-loot', !!a?.loot.focus);
    feedback.classList.toggle('visible', !!notice);
    feedback.classList.toggle('warn', jam);
    label(feedback, notice);
  }

  dispose() { this.root.remove(); }
}
