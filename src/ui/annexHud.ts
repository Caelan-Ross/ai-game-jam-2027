import * as T from 'three';
import { PARTS, SOCKETS, type SimSnapshot, type Vec3 } from '../sim';
import { ROLES, type Role, type Strike } from '../sim/enemies/types';
import { ENEMY_LABELS, PRESET_NAMES, type AnnexSnapshot } from '../sim/range/combatAnnex';
import { ANNEX_VISE, annexVisible } from '../sim/range/annexGeometry';
import { bolts, hide, label, safe, seal, stencil, weaponNames } from './hardware';
import { icon, socketIcon, statusPaths } from './icons';

const crew = ['pipe', 'flame', 'rail'] as const;
const tactics = { hostile: 'Hostile', skirmish: 'Skirmish', passive: 'Passive' };
const tell: Record<Strike,string> = {
  hook: 'Hook', bell: 'Three lanes', pole: 'Thrust', barb: 'Barb', lance: 'Flame sweep',
  fan: 'Five lanes', choke: 'Choke blast', punch: 'Stopping shot', survey: 'Piercing shot', hammer: 'Hammer volley',
};
const hardware: Record<Role,string> = {
  reel_hand: 'Tow Hook', bell_runner: 'Scrap Bell', pipe_captain: 'Slide Pole',
  sweeper: 'Flame Lance', fan_gunner: 'Split Chute', flame_captain: 'Choke Cone',
  brakeman: 'Ticket Punch', surveyor: 'Survey Barrel', rail_captain: 'Pile Driver',
};

// Recognition at a glance comes from the snorkel, twin respirators and rail crest.
const helmets = {
  pipe: `<path d="M11 32V15L23 8L35 14V30L30 41H17Z"/><path fill="currentColor" d="M6 18L16 8L34 9L38 18L25 16Z
    M33 28H38V13L36 8L43 6L46 14V33L42 36H33Z"/><circle cx="17" cy="24" r="9" fill="var(--ivory)"/>
    <circle cx="17" cy="24" r="5"/><path d="M28 22H33V25H28ZM18 35H28" stroke="var(--worn)"/>`,
  flame: `<path d="M8 33L11 13L17 6H31L37 13L40 33L25 41Z"/>
    <path fill="currentColor" d="M10 15L17 5H31L38 15ZM11 18H37L34 23H14ZM3 27L12 25L16 36L7 39ZM45 27L36 25L32 36L41 39Z"/>
    <path d="M16 30L24 24L32 30L30 40H18Z" fill="var(--steel)"/><path d="M21 29V37M25 29V37M29 29V37"/>`,
  rail: `<path d="M6 10H42V33L33 42H15L6 33Z"/><path fill="currentColor" d="M18 14L20 2H28L30 14Z
    M4 25L12 21L16 37L8 33ZM44 25L36 21L32 37L40 33Z"/>
    <path d="M10 15H38V24H10Z" fill="var(--steel)"/><path d="M14 19H34" stroke="var(--ivory)"/>
    <path d="M15 31L24 28L33 31L30 38H18Z" fill="var(--steel)"/>`,
};
// Keep the crew profile and give the specialists a bell, fan or survey lens.
const fittings: Partial<Record<Role, string>> = {
  bell_runner: '<path fill="currentColor" d="M7 16L11 5L23 3L30 10L33 13L4 20Z"/><path d="M14 6L10 16M21 5L24 14"/>',
  fan_gunner: '<path fill="currentColor" d="M5 22L1 11L9 13L8 5L17 10L12 21ZM43 22L47 11L39 13L40 5L31 10L36 21Z"/>',
  surveyor: '<circle cx="16" cy="20" r="10" fill="currentColor"/><circle cx="16" cy="20" r="6" fill="var(--ivory)"/><path d="M16 14V26M10 20H22"/>',
  pipe_captain: '<path fill="currentColor" d="M9 10L6 4L25 1L28 7L34 10L4 15Z"/>',
  flame_captain: '<path fill="currentColor" d="M6 18L12 4L19 1L16 11ZM42 18L36 4L29 1L32 11Z"/>',
  rail_captain: '<path fill="currentColor" d="M6 15V2L14 4L17 15ZM42 15V2L34 4L31 15Z"/>',
};
function helmet(faction: keyof typeof helmets, role: Role, heavy: boolean) {
  return `<svg class="helmet" aria-hidden="true" viewBox="0 0 48 48" fill="var(--oil)" stroke="#0a1011" stroke-width="2">
    ${heavy ? '<path d="M1 35L9 29H39L47 35V46H1Z" fill="currentColor"/>' : ''}
    ${helmets[faction]}${fittings[role] ?? ''}</svg>`;
}

export function consolePanel(a: AnnexSnapshot) {
  const { settings, preset, role, loot } = a;
  const select = (key: string, text: string, active: boolean, extra = '') =>
    `<button type="button" class="btn ${extra}" data-action="annex:${key}" aria-pressed="${active}">${text}</button>`;
  const grid = crew.map((name,i) => {
    const roles = ROLES.slice(i*3,i*3+3).map((id,j) =>
      select('role:'+id,`${helmet(name,id,j === 2)}<span><b>${ENEMY_LABELS[id]}</b>
        <small>${j === 2 ? 'Heavy' : 'Light'} · ${hardware[id]}</small></span>${icon('check')}`,
        role === id && (preset === 'single' || preset === 'captain' && j === 2),'role-choice')).join('');
    return `<div class="crew ${name}"><strong>${icon(name)}${stencil(name)}</strong>${roles}</div>`;
  }).join('');
  const pip = (count: number, max: number) => `<span class="pips" aria-hidden="true">${
    Array.from({length:max}, (_,i) => `<i class="${i<count ? 'full' : ''}"></i>`).join('')}</span>`;
  const totals = `<div>${icon('skull')}<b>${loot.kills}</b> ${loot.kills === 1 ? 'Kill' : 'Kills'}</div>
    <div>${icon('feed')}<b>${loot.partsDropped}</b> ${loot.partsDropped === 1 ? 'Drop' : 'Drops'}</div>
    <div title="Three dry kills prime the next drop">Dry kills ${pip(loot.pity,3)}<span class="sr-only">${loot.pity}/3</span></div>
    <div>${icon('satchel')}Satchel ${pip(loot.satchel.length,2)}<span class="sr-only">${loot.satchel.length}/2</span></div>`;
  const presets = Object.entries(PRESET_NAMES).map(([id,title]) => select('preset:'+id,title,preset===id)).join('');
  const modes = Object.entries(tactics).map(([id,title]) => select('mode:'+id,title,settings.mode===id)).join('');
  return `<header class="board-head">
      <h2 id="menu-title" class="overlay-title">${icon('console')}${stencil('Combat Annex')}</h2>
      <div class="loot-totals" data-testid="loot-totals">${totals}</div>
    </header>
    <div class="preset-row">${presets}</div>
    <div class="crew-grid">${grid}</div>
    <div class="annex-filters"><div class="annex-mode">${modes}</div>
    ${select('damage',icon(settings.liveDamage ? 'health' : 'shield') + 'Invulnerable',!settings.liveDamage,'toggle')}
    ${select('drops',icon('fit') + 'Guaranteed drops',settings.guaranteed,'toggle')}</div>
    <footer class="overlay-actions">
      <button class="btn reset-pit" data-action="annex:clear">${icon('reset')}Clear pit</button>
      <button class="btn" data-action="close"><kbd>N</kbd>Close</button>
      <button class="btn primary" data-action="annex:deploy"><kbd>Enter</kbd>Deploy ${preset === 'single' || preset === 'captain' ? ENEMY_LABELS[role] : PRESET_NAMES[preset]}</button>
    </footer>`;
}

export function visePanel(a: AnnexSnapshot, s: SimSnapshot) {
  const slots = [0,1].map(i => {
    const p = PARTS[a.loot.satchel[i]];
    if (!p) return `<div class="core-tray vacant">${icon('carry')}Empty slot</div>`;
    const installed = s.weapon.plans[p.weapon].partIds[p.socket-1];
    return `<div class="core-tray">
      <div class="tray-head">${socketIcon(p.weapon,p.socket)}${weaponNames[p.weapon]} · ${p.socket} / ${SOCKETS[p.weapon][p.socket-1]}</div>
      <strong>${safe(p.name)}</strong><span>${safe(p.summary)}</span>
      <div class="exchange">${icon('swap')} Returns ${safe(PARTS[installed].name)}</div>
      <button class="btn primary" data-action="fit:${safe(p.id)}" data-part="${safe(p.id)}">${icon('carry')} Install ${safe(p.name)}</button></div>`;
  }).join('');
  return `<header class="board-head">
    <h2 id="menu-title" class="overlay-title">${icon('carry')}${stencil('Annex vise bench')}</h2>
    <button class="btn close" data-action="close"><kbd>E</kbd> Undock</button></header>
    <div class="core-trays">${slots}</div><footer class="board-foot">
    ${seal(true)} ${a.loot.satchel.length}/2 <i></i>${a.loot.satchel.length ? 'Swap a core' : 'Collect cyan cores'}</footer>`;
}
function drawText(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, fill: string, size: number) {
  ctx.font = '700 '+size+'px "Space Grotesk", sans-serif';
  ctx.strokeStyle = '#111d20';
  ctx.lineWidth = Math.max(3,size*0.19);
  ctx.strokeText(text,x,y);
  ctx.fillStyle = fill;
  ctx.fillText(text,x,y);
}

// Long registry descriptions are available at the bench. A loose tag fits
// one line for the mechanic, even with the full-satchel exchange warning.
const tagDetails: Record<string, string> = {
  magnet_mag: 'Move within 3 m · auto-feed',
  piston_haft: 'Heavy lunges 2 m · 4 m reach',
  breaker_wedge: 'Cleave · heavy breaks guard',
};

const statusColors = { rust:'#ff9554', scorch:'#ffca65', shear:'#c2edff' };

/** Depth-tested combat marks sit above the graded image, below the instruments. */
export class AnnexHud {
  private readonly layer = document.createElement('canvas');
  private readonly ctx = this.layer.getContext('2d')!;
  private readonly prompt = document.createElement('div');
  private readonly card = document.createElement('div');
  private readonly bearing = document.createElement('div');
  private readonly point = new T.Vector3();
  private readonly marks = (Object.keys(statusPaths) as (keyof typeof statusPaths)[]).map(id => ({
    id, face:new Path2D(statusPaths[id][0]), cut:new Path2D(statusPaths[id][1] ?? ''),
  }));
  private cardKey = '';
  private width = 0;
  private height = 0;

  constructor(root: HTMLElement) {
    this.layer.className = 'fight-captions';
    this.prompt.className = 'annex-interact use-prompt plate';
    this.card.className = 'salvage-card';
    this.card.dataset.testid = 'salvage-card';
    this.card.setAttribute('role','status');
    this.bearing.className = 'vise-bearing plate';
    this.bearing.innerHTML = icon('carry') + '<b></b>' + icon('arrow') + '<span></span>';
    this.layer.hidden = this.card.hidden = this.bearing.hidden = this.prompt.hidden = true;
    root.prepend(this.layer);
    root.append(this.card,this.prompt,this.bearing);
  }

  resize(w: number, h: number) {
    this.width = w;
    this.height = h;
    this.layer.width = Math.round(w * devicePixelRatio);
    this.layer.height = Math.round(h * devicePixelRatio);
  }

  update(s: SimSnapshot, menu: boolean) {
    const { annex:a, gate } = s;
    const focus = a?.loot.focus;
    const interaction = gate?.near ? (gate.opening ? 'Lower shutter' : 'Open shutter') :
      !gate?.passage && !focus && a?.nearConsole ? 'Pit console' : '';
    hide(this.prompt,menu || !interaction);
    if (interaction && this.prompt.dataset.actionName !== interaction) {
      this.prompt.dataset.actionName = interaction;
      this.prompt.innerHTML = `${bolts}<kbd>E</kbd>${icon(gate?.near ? 'door' : 'console')}
        <span class="sr-only">${interaction}</span>${gate?.near ? icon('arrow') : ''}`;
      this.prompt.classList.toggle('lower', !!gate?.opening);
    }
    hide(this.layer,!a || menu || !!gate?.passage);
    hide(this.card,!!this.layer.hidden || !focus || !!gate?.near);
    const cores = a?.loot.satchel;
    hide(this.bearing,!!this.layer.hidden || !cores?.length || s.nearVise);
    if (cores && !this.bearing.hidden) {
      const { position, yaw } = s.player;
      const x = (ANNEX_VISE.min.x+ANNEX_VISE.max.x)/2-position.x;
      const z = (ANNEX_VISE.min.z+ANNEX_VISE.max.z)/2-position.z;
      const angle = yaw-Math.atan2(-x,-z)-Math.PI/2;
      this.bearing.style.setProperty('--angle',angle.toFixed(2)+'rad');
      label(this.bearing.querySelector('b')!,cores.length+'/2');
      label(this.bearing.querySelector('span')!,Math.ceil(Math.hypot(x,z))+' m');
    }
    if (!focus || this.card.hidden) return;
    const key = [focus.partId,focus.owned,cores?.length,s.weapon.clamped].join();
    if (key === this.cardKey) return;
    this.cardKey = key;
    const part = PARTS[focus.partId], fit = part.mode === 'field';
    const action = focus.owned ? 'Owned' : s.weapon.clamped ? icon('lock') :
      `<kbd>E</kbd>${!fit && cores?.length === 2 ? '<small>Drop oldest</small>' : ''}`;
    this.card.className = 'salvage-card plate '+(fit ? 'fit' : 'core');
    this.card.innerHTML = `${bolts}<div class="salvage-stamp">${icon(fit ? 'fit' : 'carry')}<b>${fit ? 'FIT' : 'CARRY'}</b></div>
      <div class="salvage-info"><small>${socketIcon(part.weapon,part.socket)} ${weaponNames[part.weapon]} · ${part.socket} / ${SOCKETS[part.weapon][part.socket-1]}</small>
      <strong>${part.id === 'magnet_mag' ? 'Magnet Magazine' : safe(part.name)}</strong>
      <span>${safe(tagDetails[part.id] ?? part.summary)}</span></div><em>${action}</em>`;
  }

  draw(a: AnnexSnapshot, camera: T.Camera, reduced: boolean) {
    if (this.layer.hidden) return;
    const ctx = this.ctx;
    const scale = Math.min(this.width/1280, this.height/720);
    const ratio = Math.max(0.86, Math.min(2.1, scale));
    const w = this.width/ratio, h = this.height/ratio;
    ctx.setTransform(this.layer.width/w,0,0,this.layer.height/h,0,0);
    ctx.clearRect(0,0,w,h);
    ctx.lineJoin = 'round';
    ctx.textAlign = 'center';
    const project = (p: Vec3) => {
      this.point.copy(p).project(camera);
      const { x,y,z } = this.point;
      if (z > 1 || z < -1 || Math.abs(x) > 1 || Math.abs(y) > 1) return null;
      return { x: (1+x)*w/2, y: (1-y)*h/2 };
    };
    const now = a.tick;
    if (now-a.hurtAt < 16 && a.settings.liveDamage) {
      ctx.strokeStyle = 'rgba(255,73,110,'+(1-(now-a.hurtAt)/16)*0.7+')';
      ctx.lineWidth = reduced ? 7 : 23;
      ctx.strokeRect(0,0,w,h);
    }
    let warnings = 0;
    const spans: { x: number; y: number }[] = [];
    for (const e of a.enemies) {
      if (e.state === 'dead') continue;
      const visible = annexVisible(camera.position,e.head);
      const head = project(e.head);
      const warning = e.state === 'telegraph';
      if (warning && e.targetId === 0 && (!head || !visible) && warnings < 2) {
        this.point.copy(e.head).applyMatrix4(camera.matrixWorldInverse);
        const left = this.point.x < 0, behind = this.point.z > Math.abs(this.point.x);
        const side = behind ? '↓' : left ? '◀' : '▶';
        const threat = tell[e.strike].toUpperCase();
        drawText(ctx,left ? side+' '+threat : threat+' '+side,left ? 86 : w-86,78+warnings++*22,'#ff8298',15);
      }
      if (!head || !visible) continue;
      const top = project({ ...e.head,y: e.head.y+(e.rig === 'Heavy' ? 0.52 : 0.41) });
      const x = Math.max(35,Math.min(w-35,head.x));
      let y = Math.max(36,(top?.y ?? 16)-7);
      if (warning) {
        const wind = Math.max(0,Math.min(1,(e.stateUntil-now)/Math.max(1,e.stateUntil-e.stateSince)));
        const d = 7 + 17*wind;
        ctx.beginPath();
        for (const side of [-1,1]) {
          ctx.moveTo(x+side*(d+6),y-8);
          ctx.lineTo(x+side*d,y);
          ctx.lineTo(x+side*(d+6),y+8);
        }
        ctx.lineWidth = 7;
        ctx.strokeStyle = '#172124';
        ctx.stroke();
        ctx.lineWidth = 3.6;
        ctx.strokeStyle = '#ff496e';
        ctx.stroke();
        y -= 17;
      }
      const badges = this.marks.filter(mark => e.statuses[mark.id]);
      const stagger = ['pinned','reeled','stagger','shoved'].includes(e.state);
      if (e.hp >= e.maxHp && !badges.length && !stagger) continue;
      while (y > 52 && spans.some(p => Math.abs(x-p.x)<72 && Math.abs(y-p.y)<28)) y -= 28;
      spans.push({ x,y });
      ctx.fillStyle = '#142022';
      ctx.fillRect(x-34,y-5,68,7);
      ctx.fillStyle = stagger ? '#8dd4dc' : '#f4dfb8';
      ctx.fillRect(x-32,y-3,64*e.hp/e.maxHp,3);
      badges.forEach(({ id,face,cut },i) => {
        ctx.save();
        ctx.translate(x+(i-badges.length/2)*20, y-25);
        ctx.scale(0.78,0.78);
        ctx.strokeStyle = '#162125';
        ctx.lineWidth = 4;
        ctx.stroke(face);
        ctx.fillStyle = statusColors[id];
        ctx.fill(face);
        ctx.fillStyle = ctx.strokeStyle;
        ctx.fill(cut);
        ctx.restore();
      });
    }
    const printed = new Set<number>(), announced = new Set<number>();
    for (let i=a.recent.length-1; i>=0; i--) {
      const cue = a.recent[i], age = now-cue.tick;
      if (age >= 43) break;
      if (cue.actor !== 0) continue;
      const special = cue.kind === 'block' ? 'BLOCK' : cue.kind === 'break' ? 'GUARD BROKEN' :
        cue.kind === 'interrupt' ? 'INTERRUPTED' : '';
      const labels = special ? announced : printed;
      if (labels.has(cue.victim)) continue;
      if (!special && (cue.kind !== 'impact' && cue.kind !== 'status' || !cue.amount)) continue;
      const pos = project(cue.point);
      if (!pos || !annexVisible(camera.position,cue.point)) continue;
      const crit = cue.critMultiplier, t = Math.max(0,age/43);
      const amount = Math.round((cue.amount ?? 0)*10)/10;
      const text = special || (crit ? amount+' ×'+crit : String(amount));
      const color = special ? '#c2edff' : crit ? '#ffda7b' : cue.kind === 'status' ? '#ff9554' : '#fff6e5';
      ctx.globalAlpha = Math.min(1,3.5*(1-t));
      drawText(ctx,text,pos.x+47+(reduced ? 0 : 19*t),pos.y-(special ? 41 : 13)-(reduced ? 0 : 48*t),color,special ? 15 : crit ? 25 : 19);
      ctx.globalAlpha = 1;
      labels.add(cue.victim);
    }
  }
}
