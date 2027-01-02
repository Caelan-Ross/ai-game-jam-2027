import {
  BENCH_SOCKETS, catalogRevision, FIXED_HZ, listParts, PARTS, resolveWeapon, SOCKETS,
  type Part, type SimSnapshot, type WeaponId, type WeaponPlan,
} from '../sim';
import { consolePanel, visePanel } from './annexHud';
import { origin, safe, seal, slots, stencil, tab, weaponNames } from './hardware';
import { icon, socketIcon, weaponDiagram, type IconName } from './icons';
import '../styles/workshop.css';

export type Overlay = 'field' | 'vise' | 'pause' | 'console' | 'admin' | null;

function pausePanel(s: SimSnapshot, muted: boolean) {
  const { annex, reducedShake, weapon: { active } } = s;
  const keys = [
    ['WASD', 'Move'], ['Shift', 'Sprint'], ['Space', 'Jump'], ['Mouse / ↑↓←→', 'Look'],
    ['LMB / Enter', 'Fire · thrust'], ['RMB', 'Aim · guard'], ['F', 'Tool'], ['R', 'Reload'],
    ['1 2 3', 'Weapon'], ['Q', 'Field fit'], ['E', 'Use · salvage'], ['T', annex ? 'Clear pit' : 'Reset cans'],
    ['G', annex ? 'Firing range' : 'Combat Annex'], ...(annex ? [['N', 'Pit console'], ['I', 'Toggle enemy AI']] : []),
    ['M', 'Mute'], ['P / Esc', 'Pause'], ['H', 'Controls'],
  ];
  const toggle = (id: string, glyph: IconName, name: string, on: boolean) =>
    `<button class="btn toggle" data-action="${id}" aria-pressed="${on}">${icon(glyph)}${name}</button>`;
  return `<header class="board-head">
      <h2 id="menu-title" class="overlay-title">${icon('pause')}${stencil(annex ? 'Annex paused' : 'Range paused')}</h2>
      <span class="paused-kit">${icon(active)}${weaponNames[active]}</span>
    </header>
    <div class="switch-row">${toggle('mute', muted ? 'mute' : 'sound', 'Mute', muted)}
      ${toggle('shake', 'shake', 'Reduced shake', reducedShake)}</div>
    <div class="legend-title">${icon('controls')} Controls</div>
    <div class="key-grid">${keys.map(([key,action]) => `<div><kbd>${key}</kbd>${action}</div>`).join('')}</div>
    <footer class="overlay-actions">
      <button class="btn" data-action="reset">${icon('reset')}${annex ? 'Clear Pit' : 'Reset Range'}</button>
      <button class="btn primary" data-action="resume">${icon('play')}Resume</button>
    </footer>`;
}

const mechanics: Record<string,string> = {
  gate_six:'Single load', fan_wheel:'Hold to fan', slag_three:'Double cost', flash_drum:'Scorch',
  stub_iron:'Sprint fire', ticket_punch:'Interrupt', scrap_bell:'Triple lane', counterweight:'Steady aim',
  rag_grip:'Quick draw', knuckle_bow:'Shove', palm_brake:'Less kick', ripcord_grip:'Sidestep',
  track_haft:'Long jab', piston_haft:'Lunge', slide_pole:'Rooted heavy', dock_haft:'Step back',
  rusted_spike:'Rust', stove_fork:'Twin hit', crook_barb:'Hook · pin', breaker_wedge:'Break guard',
};
const stamps = { Pipe:'pipe', Flame:'flame', Rail:'rail', Salvage:'satchel', Roll:'fit', Loan:'swap' } as const;

function fittingPanel(s: SimSnapshot, active: WeaponId, vise: boolean) {
  const { fit, plans } = s.weapon;
  const rows = SOCKETS[active].map((name, i) => {
    const socket = i + 1;
    const core = socket <= BENCH_SOCKETS[active];
    const locked = core && !vise;
    const choices = listParts({ weapon: active, socket }).map(part => {
      const { id, name, summary } = part;
      const selected = id === plans[active].partIds[i];
      const source = s.annex && !core ? s.annex.loot.roll.includes(id) ? 'Roll' : 'Loan' : part.origin;
      const short = id === 'magnet_mag' ? 'Magnet Mag' : id === 'sawblade_sight' ? 'Sawblade Sight' :
        id === 'rusted_harpoon' ? 'Harpoon' : name;
      return `<button type="button" class="btn ${core ? 'core' : 'fit'}${selected ? ' active' : ''}"
        data-part="${safe(id)}" data-action="fit:${safe(id)}" aria-label="${safe(name)}"
        aria-describedby="detail-${safe(id)}" aria-pressed="${selected}" aria-busy="${fit?.partId === id}"
        ${locked || selected || fit ? 'disabled' : ''}>
        <span class="origin ${source.toLowerCase()}">${icon(stamps[source])}<span class="sr-only">${source}</span></span>
        <span class="part-title">${safe(short)}</span>
        ${mechanics[id] ? `<span class="part-tagline">${mechanics[id]}</span>` : ''}
        ${selected ? icon('check') : fit?.partId === id ? icon('swap') : ''}
        <small class="sr-only" id="detail-${safe(id)}">${safe(summary)}</small>
      </button>`;
    }).join('');
    return `<div class="swap-group ${core ? 'core' : 'fit'}${locked ? ' locked' : ''}" data-socket="${socket}">
      <div class="swap-group-title">${locked ? icon('lock') : `<kbd>${socket}</kbd>`}${socketIcon(active,socket)}
        <span>${name}${locked ? '<small>AT VISE ONLY</small>' : ''}</span></div>
      <div class="swap-buttons">${choices}</div>
    </div>`;
  }).join('');
  const first = vise ? 1 : BENCH_SOCKETS[active] + 1, last = SOCKETS[active].length;
  return `<header class="board-head">
      <h2 class="overlay-title" id="menu-title">${icon(vise ? 'carry' : 'fit')}${stencil(vise ? 'Vise bench' : 'Field fit')}</h2>
      <div class="kit-tabs">${slots.map(w => tab(w,w === active)).join('')}</div>
      <button class="btn close" data-action="close"><kbd>${vise ? 'E' : 'Q'}</kbd>${vise ? 'Undock' : 'Close'}</button>
    </header>
    <div class="work-area">
      <aside class="inspection"></aside>
      <div class="swap-grid${active === 'rifle' ? '' : ' short'}">${rows}</div>
    </div>
    <footer class="board-foot">
      ${seal(true)} Vise only <i></i> ${seal(false)} Field ready
      <span class="cycle-tip"><kbd>${first === last ? first : first+'–'+last}</kbd> Cycle socket</span>
    </footer>`;
}

// Preview the same resolved values that the weapon would use after a swap.
function stats(plan: WeaponPlan): [string, number, number, string][] {
  return plan.weapon === 'spear' ? [
    ['Jab', plan.lightDamage, 100, ''], ['Heavy', plan.heavyDamage, 100, ''],
    ['Reach', plan.heavyRange ?? plan.range, 6, ' m'],
  ] : [
    ['Damage', plan.damage, 100, ''], ['Range', plan.range, 100, ' m'],
    ['Load', plan.capacity, 48, ''], ['Rate', +(FIXED_HZ / plan.cycleTicks).toFixed(1), 20, '/s'],
  ];
}

function inspection(part: Part, plan: WeaponPlan) {
  const ids = [...plan.partIds];
  const seated = ids[part.socket-1] === part.id;
  ids[part.socket-1] = part.id;
  const result = resolveWeapon(part.weapon, ids);
  const before = stats(plan);
  const meters = stats(result.ok ? result.value : plan).map(([label, n, max, unit], i) => {
    const change = Math.sign(n - before[i][1]);
    return `<div class="stat"><span>${label}</span>
      <i><i style="width:${Math.min(100, n * 100 / max)}%"></i></i>
      <b>${change > 0 ? '↑' : change < 0 ? '↓' : ''}${n}${unit}</b></div>`;
  }).join('');
  return `<div class="blueprint ${part.mode === 'bench' ? 'core' : 'fit'}">
      ${weaponDiagram(part.weapon,part.socket)}<span>${socketIcon(part.weapon,part.socket)}</span></div>
    <div class="sample">
      <div>${origin(part)}<span>${seated ? 'Equipped' : 'Preview'}</span></div>
      <strong>${safe(part.name)}</strong><small>${safe(part.summary)}</small>
    </div><div class="stat-rails">${meters}</div>`;
}

export class Workshop {
  private readonly backdrop = document.createElement('div');
  private readonly panel = document.createElement('section');
  private key = '';
  private plan?: WeaponPlan;
  private sample = '';
  private refocus = '';
  selected: WeaponId = 'rifle';

  constructor(root: HTMLElement, action: (name: string) => void) {
    this.backdrop.className = 'overlay-backdrop';
    this.panel.setAttribute('role','dialog');
    this.panel.setAttribute('aria-modal','true');
    this.panel.setAttribute('aria-labelledby','menu-title');
    this.panel.tabIndex = -1;
    this.backdrop.append(this.panel);
    root.append(this.backdrop);
    this.panel.addEventListener('click', e => {
      const button = (e.target as Element).closest('button');
      if (button?.dataset.action && !button.disabled) action(button.dataset.action);
    });
    const preview = (e: Event) => {
      const id = (e.target as Element).closest<HTMLButtonElement>('[data-part]')?.dataset.part;
      if (id && id !== this.sample) this.inspect(id);
    };
    // Replacing the grid under a stationary pointer generates pointerover.
    // Only actual movement may take the preview away from the keyboard.
    this.panel.addEventListener('pointermove', preview);
    this.panel.addEventListener('focusin', preview);
    this.panel.addEventListener('keydown', e => this.navigate(e));
  }

  private inspect(id: string) {
    const part = PARTS[id];
    if (!this.plan || !part || part.weapon !== this.plan.weapon) return;
    this.sample = id;
    this.panel.querySelector('.inspection')!.innerHTML = inspection(part, this.plan);
  }

  private navigate(e: KeyboardEvent) {
    if (e.code.startsWith('Digit') && this.plan) {
      this.refocus = '';
      this.panel.focus({ preventScroll:true });
      return;
    }
    if (e.code !== 'Tab' && !e.code.startsWith('Arrow')) return;
    e.preventDefault();
    const choices = [...this.panel.querySelectorAll<HTMLButtonElement>('button:enabled')];
    const current = choices.indexOf(document.activeElement as HTMLButtonElement);
    if (e.code === 'Tab' || current < 0) {
      const step = e.shiftKey ? -1 : 1;
      choices[current < 0 ? (step < 0 ? choices.length - 1 : 0) : (current + step + choices.length) % choices.length]?.focus();
      return;
    }
    // Spatial arrows also work for rows that have different numbers of parts.
    const rect = choices[current].getBoundingClientRect();
    const horizontal = e.code === 'ArrowLeft' || e.code === 'ArrowRight';
    const direction = e.code === 'ArrowLeft' || e.code === 'ArrowUp' ? -1 : 1;
    let best: HTMLButtonElement | undefined;
    let distance = Infinity;
    for (const item of choices) {
      const next = item.getBoundingClientRect();
      const dx = next.left + next.right - rect.left - rect.right;
      const dy = next.top + next.bottom - rect.top - rect.bottom;
      const along = (horizontal ? dx : dy) * direction;
      const across = Math.abs(horizontal ? dy : dx);
      if (along > 1 && along + 3 * across < distance) {
        distance = along + 3 * across;
        best = item;
      }
    }
    best?.focus();
  }

  update(s: SimSnapshot, mode: Overlay, muted: boolean) {
    const { selected, panel } = this;
    const { annex: a, weapon: { plans, fit } } = s;
    const key = mode ? JSON.stringify([mode, selected, catalogRevision(), muted, s.reducedShake,
      plans[selected].partIds, fit?.partId, a && [a.preset,a.role,a.settings,a.loot.kills,
        a.loot.partsDropped,a.loot.pity,a.loot.satchel,a.loot.roll]]) : '';
    if (this.key === key) return;
    const opening = !this.key;
    this.key = key;
    this.backdrop.classList.toggle('open', !!mode);
    if (!mode) {
      this.sample = this.refocus = '';
      this.plan = undefined;
      panel.replaceChildren();
      return;
    }
    const active = document.activeElement;
    if (active instanceof HTMLButtonElement && panel.contains(active)) {
      this.refocus = active.matches(':focus-visible') ? active.dataset.action ?? '' : '';
    }
    const annexVise = mode === 'vise' && a;
    panel.className = 'overlay-panel plate ' + (annexVise ? 'annex-vise' : mode);
    panel.innerHTML = (mode === 'console' && a ? consolePanel(a)
      : annexVise ? visePanel(annexVise,s)
      : mode === 'pause' ? pausePanel(s,muted)
      : fittingPanel(s,selected,mode === 'vise'));
    if (panel.querySelector('.inspection')) {
      const plan = plans[selected];
      const previous = this.plan?.weapon === selected ? this.plan : undefined;
      const changed = previous && plan.partIds.find((id,i) => previous.partIds[i] !== id);
      const first = mode === 'field' ? BENCH_SOCKETS[selected] : 0;
      this.plan = plan;
      const fitting = fit && PARTS[fit.partId].weapon === selected ? fit.partId : undefined;
      this.inspect(fitting ?? changed ?? (previous ? this.sample : plan.partIds[first]));
    } else this.plan = undefined;
    // Preserve keyboard position across switches and the 18-tick field fit.
    const buttons = [...panel.querySelectorAll('button')];
    const previous = buttons.findIndex(b => b.dataset.action === this.refocus);
    const target = previous < 0 ? null : buttons.slice(previous).find(b => !b.disabled);
    (opening || fit ? panel : target ?? panel).focus({ preventScroll:true });
  }
}
