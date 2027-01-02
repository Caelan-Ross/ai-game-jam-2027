import * as T from 'three';
import { PARTS, SOCKETS, type SimSnapshot, type Vec3 } from '../sim';
import { ROLES, type Role, type Strike } from '../sim/enemies/types';
import { ENEMY_LABELS, PRESET_NAMES, type AnnexSnapshot } from '../sim/range/combatAnnex';
import { ANNEX_VISE, annexVisible } from '../sim/range/annexGeometry';

const crew = ['Pipe', 'Flame', 'Rail'] as const;
const tactics = { hostile: 'Hostile to player', skirmish: 'Faction skirmish', passive: 'Passive dummy' };
const tell: Record<Strike,string> = {
  hook: 'Hook', bell: 'Three lanes', pole: 'Thrust', barb: 'Barb', lance: 'Flame sweep',
  fan: 'Five lanes', choke: 'Choke blast', punch: 'Stopping shot', survey: 'Piercing shot', hammer: 'Hammer volley',
};
const hardware: Record<Role,string> = {
  reel_hand: 'Tow Hook', bell_runner: 'Scrap Bell', pipe_captain: 'Slide Pole',
  sweeper: 'Flame Lance', fan_gunner: 'Split Chute', flame_captain: 'Choke Cone',
  brakeman: 'Ticket Punch', surveyor: 'Survey Barrel', rail_captain: 'Pile Driver',
};
const weaponNames = { rifle: 'Rifle', revolver: 'Six-shooter', spear: 'Spear' };
export const safe = (s: string) => s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('"', '&quot;');

export function consolePanel(a: AnnexSnapshot) {
  const { settings, preset, role, loot } = a;
  const select = (key: string, label: string, active: boolean, extra = '') =>
    `<button type="button" class="btn ${extra}" data-action="annex:${key}" aria-pressed="${active}">${label}</button>`;
  const grid = crew.map((name,i) => {
    const roles = ROLES.slice(i*3,i*3+3).map((id,j) =>
      select('role:'+id,`<b>${ENEMY_LABELS[id]}</b><small>${j === 2 ? 'Heavy' : 'Light'} · ${hardware[id]}</small>`,
        role === id && (preset === 'single' || preset === 'captain' && j === 2),'role-choice')).join('');
    return `<div class="crew" style="--stripe:var(--${name.toLowerCase()})"><strong>${name}</strong>${roles}</div>`;
  }).join('');
  const totals = [
    ['Kills',loot.kills], ['Parts dropped',loot.partsDropped], ['Dry kills',loot.pity+'/3'],
    ['Satchel',loot.satchel.length+'/2'],
  ].map(([name,n]) => `<div><b>${n}</b> ${name}</div>`).join('');
  const presets = Object.entries(PRESET_NAMES).map(([id,title]) =>
    select('preset:'+id,title,preset===id)).join('');
  const modes = Object.entries(tactics).map(([id,title]) => select('mode:'+id,title,settings.mode===id)).join('');
  return `<div class="pit-head"><div><small>EAST SPUR &nbsp; / &nbsp; 09</small>
    <h2 id="menu-title" class="overlay-title">Combat Annex</h2></div>
    <div class="loot-totals" data-testid="loot-totals">${totals}</div></div>
    <div class="preset-row">${presets}</div>
    <div class="crew-grid">${grid}</div>
    <div class="annex-filters"><div class="annex-mode">${modes}</div>
    ${select('damage',settings.liveDamage ? 'Live HP' : 'Invulnerable',settings.liveDamage,'toggle')}
    ${select('drops','Guaranteed drops',settings.guaranteed,'toggle')}</div>
    <p class="console-note">${settings.guaranteed ? 'A Fit part and a Carry core drop when available.' :
      'First kill guarantees salvage. Three dry kills prime the next drop.'} &nbsp; Deploy replaces the squad and keeps loot.</p>
    <div class="overlay-actions"><button class="btn reset-pit" data-action="annex:clear">Clear pit</button>
      <button class="btn" data-action="close">[N] Close</button>
      <button class="btn primary" data-action="annex:deploy">[Enter] Deploy ${preset === 'single' || preset === 'captain' ? ENEMY_LABELS[role] : PRESET_NAMES[preset]}</button>
    </div>`;
}

export function visePanel(a: AnnexSnapshot, s: SimSnapshot) {
  const rows = a.loot.satchel.map(id => {
    const p = PARTS[id], installed = s.weapon.plans[p.weapon].partIds[p.socket-1];
    return `<div class="core-tray"><small>${weaponNames[p.weapon]} · [${p.socket}] ${SOCKETS[p.weapon][p.socket-1]}</small>
      <strong>${safe(p.name)}</strong><span>${safe(p.summary)}</span>
      <p>Return ${safe(PARTS[installed].name)} to this slot</p>
      <button class="btn primary" data-action="fit:${safe(id)}" data-part="${safe(id)}">Install ${safe(p.name)}</button></div>`;
  }).join('');
  return `<div class="pit-head"><div><small>BENCH &nbsp; / &nbsp; ${a.loot.satchel.length} OF 2 CORES</small>
    <h2 id="menu-title" class="overlay-title">Annex vise bench</h2></div>
    <button class="btn" data-action="close">[E] Undock</button></div>
    <div class="core-trays">${rows || '<p>Satchel empty. Look for a cyan pair of vise jaws on the ground.</p>'}</div>`;
}

function drawText(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, fill: string, size: number) {
  ctx.font = '700 '+size+'px "Space Grotesk", sans-serif';
  ctx.strokeStyle = '#111d20';
  ctx.lineWidth = Math.max(3,size*0.19);
  ctx.strokeText(text,x,y);
  ctx.fillStyle = fill;
  ctx.fillText(text,x,y);
}

/** Depth-aware combat captions are composited at HUD resolution, after ink and grading. */
export class AnnexHud {
  private readonly layer = document.createElement('canvas');
  private readonly ctx = this.layer.getContext('2d')!;
  private readonly prompt = document.createElement('div');
  private readonly card = document.createElement('div');
  private readonly bearing = document.createElement('div');
  private readonly point = new T.Vector3();
  private cardKey = '';
  private width = 0;
  private height = 0;

  constructor(root: HTMLElement) {
    this.layer.className = 'fight-captions';
    this.prompt.className = 'annex-interact';
    this.card.className = 'salvage-card';
    this.card.dataset.testid = 'salvage-card';
    this.bearing.className = 'vise-bearing';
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
    const a = s.annex, gate = s.gate;
    const focus = a?.loot.focus;
    const interaction = gate?.near ? (gate.opening ? '[E] Lower shutter' : '[E] Open shutter') :
      gate?.passage ? 'Airlock · weapons safe' :
      !focus && a?.nearConsole ? '[E] Pit console' : '';
    this.prompt.hidden = menu || !interaction;
    if (this.prompt.textContent !== interaction) this.prompt.textContent = interaction;
    this.layer.hidden = !a || menu || !!gate?.passage;
    this.card.hidden = this.layer.hidden || !focus;
    const cores = a?.loot.satchel;
    this.bearing.hidden = this.layer.hidden || !cores?.length || s.nearVise;
    if (!this.bearing.hidden) {
      const { position, yaw } = s.player;
      const x = (ANNEX_VISE.min.x+ANNEX_VISE.max.x)/2-position.x;
      const z = (ANNEX_VISE.min.z+ANNEX_VISE.max.z)/2-position.z;
      const angle = yaw-Math.atan2(-x,-z);
      const dir = ['↑','↗','→','↘','↓','↙','←','↖'][(Math.round(angle*4/Math.PI)%8+8)%8];
      const label = dir+'  Vise · '+Math.ceil(Math.hypot(x,z))+' m · '+cores!.length+'/2';
      if (this.bearing.textContent !== label) this.bearing.textContent = label;
    }
    if (!focus || this.card.hidden) return;
    const key = [focus.partId,focus.owned,cores?.length].join();
    if (key === this.cardKey) return;
    this.cardKey = key;
    const part = PARTS[focus.partId], fit = part.mode === 'field';
    const action = focus.owned ? 'Owned' : fit ? '[E] Fit' : cores?.length === 2 ? '[E] Carry · drop oldest core' : '[E] Carry to vise';
    this.card.className = 'salvage-card '+(fit ? 'fit' : 'carry');
    this.card.innerHTML = `<small><b>${fit ? 'FIT' : 'CARRY'}</b> ${weaponNames[part.weapon]} [${part.socket}] · ${SOCKETS[part.weapon][part.socket-1]}</small>
      <strong>${safe(part.name)}</strong><span>${safe(part.summary)}</span><em>${action}</em>`;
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
        const side = this.point.z > Math.abs(this.point.x) ? '↓ BEHIND' : this.point.x < 0 ? '◀ LEFT' : 'RIGHT ▶';
        drawText(ctx,tell[e.strike].toUpperCase()+'  '+side,w/2,h*0.24+warnings++*24,'#ff8298',17);
      }
      if (!head || !visible) continue;
      const top = project({ ...e.head,y: e.head.y+(e.rig === 'Heavy' ? 0.52 : 0.41) });
      const x = head.x;
      let y = Math.max(19,(top?.y ?? 16)-7);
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
        drawText(ctx,tell[e.strike].toUpperCase(),x,y-14,'#ff869a',14);
        y -= 38;
      }
      const badges = Object.keys(e.statuses).map(k => k.toUpperCase());
      if (['pinned','reeled','stagger','shoved'].includes(e.state)) badges.push(e.state.toUpperCase());
      if (e.hp >= e.maxHp && !badges.length) continue;
      if (spans.some(p => Math.abs(x-p.x)<81 && Math.abs(y-p.y)<22)) y -= 23;
      spans.push({ x,y });
      ctx.fillStyle = '#142022';
      ctx.fillRect(x-34,y-5,68,7);
      ctx.fillStyle = '#f4dfb8';
      ctx.fillRect(x-32,y-3,64*e.hp/e.maxHp,3);
      if (badges.length) drawText(ctx,badges.join(' · '),x,y-10,e.statuses.shear ? '#c2edff' : '#ffbf7a',13);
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
