import { catalogRevision, FIELD_SWAP_TICKS, PARTS, SOCKETS, type SimSnapshot } from '../sim';
import { safe, slots, stencil, weaponNames } from './hardware';
import { icon, socketIcon, type IconName } from './icons';
import { sack, silhouette, swipe, tallies } from './paint';

type Weapon = SimSnapshot['weapon'];

export const chassis = `<div class="hud-bottom-right">
  <div class="ammo-card">
    ${swipe}
    <div class="weapon-slots">${slots.map((weapon, i) => `<button type="button" class="weapon-slot"
      aria-label="${i+1} ${weaponNames[weapon]}"><kbd>${i+1}</kbd>${silhouette(weapon)}</button>`).join('')}</div>
    <div class="tallies"></div>
    <div class="tool-state" data-testid="tool-state"></div>
    <div class="ammo-count" data-testid="ammo-counter"><span class="loaded"></span><span class="reserve"></span></div>
    <div class="ammo-mark"></div>
    <div class="status-bar-track" role="meter" aria-valuemin="0" aria-valuemax="100"><div class="status-bar-fill"></div></div>
    <div class="part-tags"></div>
    <div class="hud-feedback" role="status"></div>
  </div>
</div>`;

// Give secondary signals their own physical socket. This leaves room above
// the rail for a clamp or fuel readout alongside the magnet indicator.
function socketChips(s: SimSnapshot) {
  const { weapon: w, range } = s;
  const { plan } = w;
  return plan.partIds.map(id => {
    const p = PARTS[id];
    let title = SOCKETS[p.weapon][p.socket-1] + ' · ' + p.name;
    let detail = '';
    let glyph = socketIcon(p.weapon,p.socket);
    let lit = false;
    if (p.socket === 2 && plan.weapon !== 'spear' &&
        (plan.settleTicks || plan.weapon === 'revolver' && plan.interruptWindupRange)) {
      detail = w.effectiveRange+'m';
      title += ' · ' + detail;
    } else if (plan.weapon === 'rifle' && p.socket === 4 && w.planted) {
      glyph = icon('pierce');
      title += ' · Planted, extra pierce';
      lit = true;
    } else if (plan.weapon === 'rifle' && p.socket === 5 && range.mirror) {
      glyph = icon('mirror');
      detail = range.mirror === 'left' ? '◀' : '▶';
      title += ' · Rear ' + range.mirror;
      lit = true;
    }
    return `<span role="img" aria-label="${safe(title)}"
      class="part-chip ${p.mode === 'bench' ? 'core' : 'fit'}${lit ? ' lit' : ''}">
      ${glyph}${icon(p.mode === 'bench' ? 'carry' : 'fit')}${detail ? `<b>${detail}</b>` : ''}</span>`;
  }).join('');
}

function instruments(w: Weapon) {
  const { plan } = w;
  const badges: string[] = [];
  const badge = (glyph: IconName, description: string, detail = '') =>
    badges.push(`<span class="instrument">${icon(glyph)}<span class="sr-only">${description}</span>${detail}</span>`);
  if (plan.weapon === 'rifle') {
    if (w.clamped && !w.ripTicks) badge('clamp','Clamped · F to release','<kbd>F</kbd>');
    if (!plan.manualReload) badge('magnet','Move to collect');
    if (plan.alt.action === 'flameCone') badge('fuel','Fuel', String(w.fuel));
  }
  if (w.palmLatched) badge('guard','Brake latched');
  if (w.rooted) badge('ground','Braced');
  return badges.join('');
}

function gauge(w: Weapon) {
  const { plan } = w;
  const heat = plan.weapon === 'rifle' && plan.heat;
  const ammo = plan.weapon !== 'spear' && w.ammo[plan.weapon];
  const low = ammo && ammo.loaded <= plan.capacity * 0.2;
  let glyph: IconName = 'ammo', state = 'loaded', progress = 0;
  if (heat && w.jamTicks) {
    glyph = 'heat';
    state = 'jammed';
    progress = w.jamTicks / heat.jamTicks;
  } else if (w.fit) {
    glyph = 'fit';
    state = 'fitting';
    progress = 1 - w.fit.ticks / FIELD_SWAP_TICKS;
  } else if (w.reloadTicks && plan.weapon !== 'spear') {
    glyph = 'reload';
    state = 'reloading';
    progress = 1 - w.reloadTicks / plan.reloadTicks;
  } else if (plan.weapon === 'spear') {
    glyph = w.guarding ? 'guard' : 'charge';
    state = w.guarding ? 'guard' : w.heavy ? 'heavy' : 'charge';
    progress = w.guarding ? 1 : Math.min(1, w.chargeTicks / plan.chargeTicks);
  } else if (heat) {
    glyph = 'heat';
    state = w.ventTicks ? 'venting' : w.warning ? 'warning' : 'heat';
    progress = w.heat / heat.jam;
  } else if (ammo) {
    state = low ? 'low' : 'loaded';
    progress = ammo.loaded / plan.capacity;
    if (low) glyph = plan.manualReload ? 'reload' : 'magnet';
  }
  return { ammo, glyph, state, low, progress };
}

export class WeaponHud {
  private readonly card: HTMLElement;
  private readonly meter: HTMLElement;
  private readonly loaded: HTMLElement;
  private readonly reserve: HTMLElement;
  private readonly tools: HTMLElement;
  private readonly parts: HTMLElement;
  private readonly strokes: HTMLElement;
  private magazine = '';
  private spare = '';
  private current = '';
  private instrumentKey = '';
  private readout = '';
  private state = '';

  constructor(root: HTMLElement) {
    this.card = root.querySelector('.ammo-card')!;
    this.strokes = this.card.querySelector('.tallies')!;
    this.card.querySelectorAll<HTMLButtonElement>('.weapon-slot').forEach((button,i) => {
      // Route unlocked pointer selections through the same binding and draw locks as 1–3.
      button.addEventListener('click', () => {
        button.blur();
        const code = 'Digit'+(i+1);
        window.dispatchEvent(new KeyboardEvent('keydown',{ code }));
        window.dispatchEvent(new KeyboardEvent('keyup',{ code }));
      });
    });
    this.loaded = this.card.querySelector('.loaded')!;
    this.reserve = this.card.querySelector('.reserve')!;
    this.meter = this.card.querySelector('.status-bar-track')!;
    this.tools = this.card.querySelector('.tool-state')!;
    this.parts = this.card.querySelector('.part-tags')!;
  }

  update(s: SimSnapshot) {
    const w = s.weapon, { plan } = w;
    const key = JSON.stringify([catalogRevision(),w.effectiveRange,w.planted,s.range.mirror,...plan.partIds]);
    if (this.current !== key) {
      this.current = key;
      this.card.dataset.weapon = w.active;
      this.card.querySelectorAll('.weapon-slot').forEach((slot,i) => {
        slot.classList.toggle('active', w.active === slots[i]);
        slot.setAttribute('aria-current',String(w.active === slots[i]));
      });
      this.parts.innerHTML = socketChips(s);
    }

    const tools = [w.active, w.clamped, !!w.ripTicks, w.palmLatched, w.rooted, w.fuel,
      plan.weapon === 'rifle' && plan.alt.action, plan.weapon !== 'spear' && plan.manualReload].join();
    if (tools !== this.instrumentKey) {
      this.instrumentKey = tools;
      this.tools.innerHTML = instruments(w);
    }
    const { ammo, glyph, state, low, progress } = gauge(w);
    const readout = ammo ? String(ammo.loaded) : w.guarding ? '' : String(Math.round(progress * 100));
    if (this.readout !== readout) {
      this.readout = readout;
      this.loaded.innerHTML = readout ? stencil(readout) : icon('shield');
    }
    const spare = ammo ? String(ammo.reserve) : w.guarding ? '' : '%';
    if (this.spare !== spare) {
      this.spare = spare;
      this.reserve.innerHTML = ammo ? `<span class="sr-only"> / </span>${sack}${stencil(spare)}` : spare;
      this.reserve.classList.toggle('empty',spare === '0');
    }
    const capacity = plan.weapon === 'spear' ? 0 : plan.capacity;
    const magazine = capacity + '/' + (ammo ? ammo.loaded : 0);
    if (magazine !== this.magazine) {
      this.magazine = magazine;
      this.strokes.innerHTML = ammo ? tallies(capacity,ammo.loaded) : '';
    }
    this.card.classList.toggle('low', !!low);
    if (state + glyph !== this.state) {
      this.state = state + glyph;
      this.card.dataset.state = state;
      this.card.querySelector('.ammo-mark')!.innerHTML = icon(glyph);
      this.meter.setAttribute('aria-label',state);
    }
    const percent = String(Math.round(Math.max(0,Math.min(1,progress))*100));
    if (this.meter.getAttribute('aria-valuenow') !== percent) {
      this.meter.setAttribute('aria-valuenow',percent);
      this.meter.style.setProperty('--level',percent+'%');
    }
    const valve = plan.weapon === 'rifle' && plan.alt.action === 'flameCone' ? plan.alt : null;
    this.parts.classList.toggle('has-fuel', !!valve);
    if (valve) this.parts.style.setProperty('--fuel', (100*w.fuel/valve.maxFuel)+'%');
  }
}
