import {
  CAN_OFFSETS, catalogRevision, FIXED_HZ, listParts, PARTS, type SimEvent, type SimSnapshot, type WeaponId,
} from '../sim';
import type { Camera } from 'three';
import { AnnexHud } from './annexHud';
import { bolts, hide, label, safe, weaponNames } from './hardware';
import { icon, socketIcon } from './icons';
import { chassis, WeaponHud } from './weaponHud';
import { Workshop, type Overlay } from './workshop';
import '../styles/annex.css';

export type { Overlay };
export { slots } from './hardware';

export function choices(weapon: WeaponId, socket: number) {
  return listParts({ weapon, socket }).map(p => p.id);
}

const reticle = `<div class="reticle"><div class="reticle-dot"></div>
  ${['top','right','bottom','left'].map(d => `<i class="reticle-tick ${d}"></i>`).join('')}
  </div><div class="optic-mark" aria-hidden="true" hidden></div>`;

// The bolted crossing sign caps the left end of a ten-sleeper health rail.
const crossing = `<div class="crossing">
  <svg aria-hidden="true" viewBox="0 0 72 72">
    <path fill="#162125" stroke="#101618" stroke-width="2" d="M35 1H38L71 34V38L38 71H34L1 38V34Z"/>
    <path fill="currentColor" d="M36 3L69 36L54 51L50 52L51 54L36 69L3 36L12 27L15 26L15 24Z"/>
    <path fill="none" stroke="var(--oil)" stroke-width="2" d="M36 7L65 36L36 65L7 36Z"/>
    <path fill="#fff4c5" d="M8 33L35 5L18 25ZM46 17L56 25L54 25Z"/>
    <path fill="var(--oxide)" d="M16 46L26 53L23 54ZM53 49L64 38L62 43ZM30 59L34 62L32 62Z"/>
    ${[12,60].map(y => `<g transform="translate(36 ${y})"><circle r="3.5" fill="var(--steel)" stroke="var(--oil)" stroke-width="2"/><path d="M-2 1L2 -1" stroke="var(--ivory)"/></g>`).join('')}
  </svg>${icon('health')}${icon('shield')}</div>`;

const left = `<div class="hud-bottom-left">
  <div class="condition plate">${bolts}
    <div class="vitals"><div class="health-rail"><i></i></div><b class="hud-value"></b></div>
    <div class="stance"><span class="stance-mark"></span><span class="speed"></span></div>
    <div class="satchel"></div>
  </div>${crossing}
</div>`;

const canStrip = `<span class="sr-only can-count"></span>${CAN_OFFSETS.map((_,i) =>
  `<span class="can-pip" data-can="${i}">${icon('can')}<svg aria-hidden="true" viewBox="0 0 26 26">
    <path stroke="var(--oil)" stroke-width="2" paint-order="stroke" fill="#fa594b"
      d="M2 4L6 2L13 10L21 1L24 4L16 13L25 22L21 24L13 17L4 25L1 22L10 13Z"/></svg></span>`
).join('')}<span hidden class="badge-tag"></span>`;

export class RangeHud {
  private readonly root = document.createElement('div');
  private readonly annexHud: AnnexHud;
  private readonly workshop: Workshop;
  private readonly weapons: WeaponHud;
  private readonly pips: NodeListOf<HTMLElement>;
  private feedbackUntil = 0;
  private message = '';
  private station = '';
  private stance = '';
  private carried = '';

  get selected() { return this.workshop.selected; }
  set selected(weapon: WeaponId) { this.workshop.selected = weapon; }

  private node(selector: string) {
    return this.root.querySelector<HTMLElement>(selector)!;
  }

  constructor(parent: HTMLElement, action: (name: string) => void) {
    this.root.className = 'hud-layer';
    this.root.innerHTML = `
      <button class="hud-controls plate" type="button" aria-label="Controls and pause (H)">${bolts}
        <kbd>H</kbd>${icon('controls')}${icon('mute')}</button>
      <div class="hud-top">
        <div class="hud-pill plate" data-testid="cans-counter" role="status">${bolts}
          <div class="can-strip">${canStrip}</div><div class="pit-score" hidden></div>
        </div>
      </div>
      <div class="vise-near use-prompt plate" data-testid="vise-prompt" hidden>
        ${bolts}<kbd>E</kbd>${icon('carry')}<span class="sr-only">Dock vise</span>
      </div>
      <div class="lock-hint plate">${bolts}${icon('mouse')}CLICK VIEWPORT TO LOCK AIM</div>
      ${reticle}${left}${chassis}`;
    parent.appendChild(this.root);
    this.annexHud = new AnnexHud(this.root);
    this.workshop = new Workshop(this.root,action);
    this.weapons = new WeaponHud(this.root);
    this.pips = this.root.querySelectorAll('.can-pip');
    this.node('.hud-controls').addEventListener('click', () => action('help'));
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
    hide(this.node('.optic-mark'),!tube || blend < 1);
  }

  notify(events: SimEvent[]) {
    const show = (tick: number, duration: number, message: string) => {
      this.feedbackUntil = tick + duration;
      this.message = message;
    };
    for (const e of events) {
      switch (e.type) {
        case 'salvage':
          show(e.tick,75,PARTS[e.partId].name + (PARTS[e.partId].mode === 'bench' ? ' · satchel' : ' · roll'));
          break;
        case 'respawn': show(e.tick,75,'Protected · 2s'); break;
        case 'pitReset': show(e.tick,75,'Pit cleared'); break;
        case 'shot': case 'altFire': case 'spearThrust': this.clearFeedback(); break;
        case 'guardHit': show(e.tick,42,'Guarded · hold to pierce'); break;
        case 'canHit':
          if (e.interrupted || e.guardBroken) show(e.tick,36,e.interrupted ? 'Interrupted' : 'Guard broken');
          break;
        case 'ammoPickup': show(e.tick,30,'+' + e.rounds + (e.magnet ? ' loaded' : ' reserve')); break;
        case 'anchorChange':
          show(e.tick,30,e.state === 'miss' ? 'Face the striped rail' : e.state === 'released' ? 'Released' : '');
          break;
        case 'pistolPickup': show(e.tick,54,'+' + e.rounds + ' Six-Shooter reserve'); break;
        case 'dryClick': show(e.tick,36,'Empty'); break;
        case 'partSwapped': show(e.tick,36,PARTS[e.partId].name + ' fitted'); break;
        case 'cansReset': show(e.tick,36,'Targets reset'); break;
      }
    }
  }

  drawCombat(s: SimSnapshot, camera: Camera) {
    if (s.annex) this.annexHud.draw(s.annex,camera,s.reducedShake);
  }

  clearFeedback() { this.feedbackUntil = 0; }

  private tally(s: SimSnapshot) {
    const { annex:a, range } = s;
    const live = a?.enemies.filter(e => e.hp > 0).length;
    const station = s.gate?.passage ? 'gate' : a ? 'pit'+live+'/'+a.loot.kills : 'range';
    if (this.station !== station) {
      this.station = station;
      this.node('.can-strip').hidden = station !== 'range';
      const pit = this.node('.pit-score');
      pit.hidden = station === 'range';
      pit.innerHTML = station === 'gate' ? icon('door') + icon('lock') + '<span class="sr-only">Airlock · weapons safe</span>'
        : a ? `${icon('helmet')}<b>${live}</b><span class="sr-only"> live</span>
          ${icon('skull')}<b>${a.loot.kills}</b><span class="sr-only"> ${a.loot.kills === 1 ? 'kill' : 'kills'}</span>
          <span class="pit-key"><kbd>N</kbd>${icon('console')}<span class="sr-only">PIT CONSOLE</span></span>` : '';
    }
    if (station !== 'range') return !!a && a.tick - a.hitAt < 11;
    let knocked = 0, recentHit = false;
    for (const can of range.cans) {
      const down = !can.standing && can.contactTick <= s.tick;
      this.pips[can.id].classList.toggle('down', down);
      if (!down) continue;
      knocked++;
      if (s.tick - can.contactTick < 11) recentHit = true;
    }
    const clear = knocked === range.cans.length;
    label(this.node('.can-count'), `CANS: ${knocked} / ${range.cans.length}`);
    const timer = this.node('.badge-tag');
    hide(timer,!clear);
    label(timer, !clear ? '' : range.autoResetEnabled ? (range.resetTimerTicks / FIXED_HZ).toFixed(1) + 's' : '[T] RESET');
    return recentHit;
  }

  private vitals(s: SimSnapshot) {
    const { player:p, annex:a, weapon:w } = s;
    const stance = w.clamped ? 'clamp' : !p.grounded ? 'air' : p.sprinting ? 'sprint' : 'ground';
    if (stance !== this.stance) {
      this.stance = stance;
      this.node('.stance-mark').innerHTML = icon(stance) + `<span class="sr-only">${stance}</span>`;
    }
    label(this.node('.speed'), Math.hypot(p.velocity.x,p.velocity.z).toFixed(1) + ' m/s');
    const shield = !a?.settings.liveDamage || a.safeUntil > a.tick;
    const hp = a?.hp ?? 100;
    const gauge = this.node('.hud-bottom-left');
    gauge.classList.toggle('invulnerable',shield);
    gauge.classList.toggle('critical',hp <= 25);
    this.node('.health-rail i').style.width = hp+'%';
    label(this.node('.hud-value'), a?.settings.liveDamage ? Math.ceil(hp)+' HP' : '∞');
    const bag = a?.loot.satchel ?? [];
    const key = JSON.stringify([catalogRevision(),...bag]);
    if (key === this.carried) return;
    this.carried = key;
    this.node('.satchel').innerHTML = [0,1].map(i => {
      const part = PARTS[bag[i]];
      const name = part ? weaponNames[part.weapon] + ' · ' + part.name : 'Empty core slot';
      return `<span class="carry-slot ${part ? 'occupied' : ''}" role="img" aria-label="${safe(name)}">
        ${part ? socketIcon(part.weapon,part.socket) : icon('carry')}</span>`;
    }).join('') + `<b>${bag.length}/2</b>`;
  }

  update(s: SimSnapshot, mode: Overlay, locked: boolean, muted: boolean) {
    const { weapon:w, annex:a } = s;
    this.root.classList.toggle('menu', !!mode);
    this.root.classList.toggle('muted', muted);
    this.root.classList.toggle('locked', locked);
    this.annexHud.update(s,!!mode);
    this.workshop.update(s,mode,muted);
    hide(this.node('.lock-hint'),locked || !!mode);
    hide(this.node('.vise-near'),!s.nearVise || !!mode || !!a?.loot.focus || w.clamped ||
      !!s.gate?.near || !!w.fit || !!w.drawTicks || !!w.lockTicks);
    const reticle = this.node('.reticle');
    reticle.classList.toggle('hit',this.tally(s));
    reticle.classList.toggle('spread-fan', w.plan.weapon !== 'spear' &&
      (w.plan.lanesDeg.length > 1 || (w.plan.weapon === 'rifle' && !!w.plan.guideDeg)));
    this.vitals(s);
    this.weapons.update(s);
    if (a?.enemies.length && this.message === 'Pit cleared') this.clearFeedback();
    let notice = this.feedbackUntil > s.tick ? this.message : '';
    if (notice === 'Empty') {
      notice = 'Empty · R to reload';
      if (w.active === 'rifle' && !w.plans.rifle.manualReload) notice = 'Move near loose rounds';
      if (w.active === 'revolver' && w.ammo.revolver.reserve < w.plans.revolver.reservePerRound)
        notice = 'Find a blue pistol box';
    }
    label(this.node('.hud-feedback'),notice);
  }

  dispose() { this.root.remove(); }
}
