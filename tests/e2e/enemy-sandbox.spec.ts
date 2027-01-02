import { mkdirSync, writeFileSync } from 'node:fs';
import { expect, test as base, type Page } from '@playwright/test';
import type { GameApp } from '../../src/app/GameApp';
import { ROLES, type Role } from '../../src/sim/enemies/types';
import type { Vec3 } from '../../src/sim';
import { checkLayout, expectClearView, hudSizes } from './hudLayout';
import { monitorPage, rangeURL, restrictOrigin } from './helpers';

type State = ReturnType<GameApp['debug']['getSnapshot']>;
const test = base.extend<{ fixed: boolean }>({
  fixed: [false, { option: true }],
  page: async ({ page, baseURL, fixed }, use) => {
    const verify = monitorPage(page);
    if (!baseURL) throw new Error('Build the game before testing the Combat Annex');
    const blocked = await restrictOrigin(page,new URL(baseURL).origin);
    try {
      if (fixed) await page.clock.install();
      await page.goto(rangeURL(baseURL).href);
      await expect(page.locator('#game-canvas')).toHaveAttribute('data-ready','true',{ timeout: 30_000 });
      await page.mouse.click(640,360);
      await expect.poll(() => page.evaluate(() => window.__RANGE_DEBUG__.getSnapshot().engaged)).toBe(true);
      await use(page);
    } finally {
      expect.soft(blocked).toEqual([]);
      verify();
    }
  },
});
test.setTimeout(process.env.CI ? 180_000 : 90_000);

const snapshot = (page: Page) => page.evaluate(() => window.__RANGE_DEBUG__.getSnapshot());
const pit = async (page: Page) => (await snapshot(page)).annex!;
const key = (page: Page, key: string) => page.keyboard.press(key);
const action = (page: Page, id: string) => page.locator('[data-action="annex:'+id+'"]').click();
const place = (page: Page, x: number, z: number, yaw = 0, pitch = 0, y = 0) =>
  page.evaluate(({ position,yaw,pitch }) => window.__RANGE_DEBUG__.setAnnexPose(position,yaw,pitch),
    { position:{ x,y,z }, yaw,pitch });
const spawn = (page: Page, role: Role) => page.evaluate(id => window.__RANGE_DEBUG__.deploy('single',id),role);

async function until(page: Page, predicate: (s: State) => boolean, message: string) {
  await expect.poll(async () => predicate(await snapshot(page)), {
    intervals: [15,25,40], timeout: 30_000, message,
  }).toBe(true);
}

async function enter(page: Page) {
  await key(page,'KeyG');
  await expect(page.getByTestId('cans-counter')).toContainText('PIT CONSOLE');
  await until(page,s => !!s.annex && s.tick > 1,'annex simulation running');
}

async function aim(page: Page, target: Vec3) {
  const yaw = await page.evaluate(p => {
    const d = window.__RANGE_DEBUG__, eye = d.getSnapshot().player.eye;
    const x = p.x-eye.x, z = p.z-eye.z, yaw = Math.atan2(-x,-z);
    d.setLook(yaw,Math.atan2(p.y-eye.y,Math.hypot(x,z)));
    return yaw;
  },target);
  await until(page,s => Math.abs(s.player.yaw-yaw)<1e-6,'align with the exposed fastener');
}

test('the firing range stays empty, with all five can states and its kit intact across G', async ({ page }) => {
  const original = await snapshot(page);
  expect(original.player.position).toEqual({ x:0, y:0, z:0 });
  expect(original.annex).toBeUndefined();
  expect(await page.evaluate(() => window.__RANGE_DEBUG__.getAnnex())).toBeNull();
  expect(original.range.cans).toHaveLength(5);
  await key(page,'KeyN');
  expect((await snapshot(page)).overlay).toBeNull();
  await key(page,'Enter');
  await until(page,s => s.range.knockedCount === 1,'one can down');
  await enter(page);
  const start = await snapshot(page);
  expect(start.detailTier).toBe('10x');
  expect(start.annex).toMatchObject({ enemies: [], settings: { liveDamage: false }, hp:100 });
  expect(start.range.cans).toHaveLength(0);
  await key(page,'KeyN');
  await expect(page.getByRole('dialog')).toContainText('Combat Annex');
  await action(page,'mode:passive');
  await action(page,'preset:rail');
  await action(page,'drops');
  await action(page,'damage');
  await action(page,'deploy');
  await until(page,s => s.annex?.enemies.length === 3 && !s.overlay,'deploy the Rail trio');
  const rail = await pit(page);
  expect(rail.enemies.map(e => e.role)).toEqual(ROLES.slice(6));
  expect(rail.enemies[1].position.y).toBeCloseTo(2.35);
  expect(rail.settings).toEqual({ mode:'passive',liveDamage:true,guaranteed:true });
  await key(page,'KeyG');
  await expect(page.getByTestId('cans-counter')).toHaveText('CANS: 1 / 5');
  const restored = await snapshot(page);
  expect(restored.range.cans.filter(c=>c.standing)).toHaveLength(4);
  expect(restored.weapon.ammo.rifle.loaded).toBe(17);
  expect(restored.player.position).toEqual(original.player.position);
  expect(restored.annex).toBeUndefined();
  await enter(page);
  expect((await pit(page)).enemies.map(e => e.hp)).toEqual(rail.enemies.map(e => e.hp));
  await place(page,35,2.45,Math.PI);
  await expect(page.locator('.annex-interact')).toContainText('Pit console');
  await key(page,'KeyE');
  await action(page,'clear');
  await expect(page.getByTestId('loot-totals')).toContainText('0 Kills');
  await key(page,'KeyN');
  expect((await pit(page)).enemies).toHaveLength(0);
});

test('the annex switchboard and live instruments fit all four viewports', async ({ page }) => {
  await enter(page);
  await page.evaluate(() => document.fonts.ready);
  for (const [width,height] of hudSizes) {
    await page.setViewportSize({ width,height });
    await expect.poll(() => page.evaluate(() => window.__RANGE_DEBUG__.getCanvasMetrics().width)).toBe(width);
    await expectClearView(page);
    await key(page,'KeyN');
    const panel = page.getByRole('dialog');
    await expect(panel).toHaveAccessibleName('Combat Annex');
    await checkLayout(page,'.overlay-panel');
    await checkLayout(page,'.board-head,.preset-row,.crew,.annex-filters,.overlay-actions');
    await checkLayout(page,'.overlay-panel button');
    const shield = panel.getByRole('button',{ name:'Invulnerable' });
    await expect(shield).toHaveAttribute('aria-pressed','true');
    await shield.click();
    await expect(shield).toHaveAttribute('aria-pressed','false');
    await key(page,'KeyN');
    await expect(page.locator('.hud-value')).toHaveText('100 HP');
    await expectClearView(page);
    await key(page,'KeyN');
    await shield.click();
    await key(page,'KeyN');
    await expect(page.locator('.hud-bottom-left .glyph-shield')).toBeVisible();
  }
});

test('all nine role choices, captain duel, three factions and two rigs are live console options', async ({ page }) => {
  await enter(page);
  await key(page,'KeyN');
  const panel = page.getByRole('dialog');
  await expect(panel.locator('.role-choice')).toHaveCount(9);
  const { width, height } = await panel.evaluate(p => ({ width: p.scrollWidth-p.clientWidth,height: p.scrollHeight-p.clientHeight }));
  expect({ width,height }).toEqual({ width:0,height:0 });
  await action(page,'mode:passive');
  for (const [i,role] of ROLES.entries()) {
    await action(page,'role:'+role);
    await key(page,'Enter');
    await expect(panel).toBeHidden();
    await until(page,s => s.annex?.enemies[0]?.role === role && s.annex.tick > 0,role);
    const [e] = (await pit(page)).enemies;
    expect(e).toMatchObject({ faction:['Pipe','Flame','Rail'][Math.floor(i/3)],
      rig:i%3===2?'Heavy':'Light',state:'idle',targetId:null });
    expect(e.weakRadius).toBeGreaterThan(0);
    await key(page,'KeyN');
  }
  await action(page,'role:sweeper');
  await action(page,'preset:captain');
  await action(page,'deploy');
  expect((await pit(page)).enemies.map(e=>e.role)).toEqual(['flame_captain']);
});

test('live Rail fire drains HP, the console pauses combat and defeat restores the player inside the pit', async ({ page }) => {
  await enter(page);
  await place(page,32,2.9);
  await key(page,'KeyN');
  await action(page,'preset:rail');
  await action(page,'damage');
  await action(page,'deploy');
  await until(page,s => s.annex!.hp < 100,'take damage from the squad');
  await key(page,'KeyN');
  await expect(page.getByRole('dialog')).toBeVisible();
  const paused = await pit(page);
  expect(paused.hp).toBeGreaterThan(0);
  await page.evaluate(() => new Promise<void>(resolve => {
    let left = 8;
    const next = () => { if (--left) requestAnimationFrame(next); else resolve(); };
    requestAnimationFrame(next);
  }));
  expect((await pit(page)).tick).toEqual(paused.tick);
  await key(page,'KeyN');
  await expect.poll(async () => (await pit(page)).deaths,{
    intervals:[60,120,150], timeout:75_000, message:'Rail squad defeats the player',
  }).toBe(1);
  const restored = await snapshot(page);
  expect(restored.player.position).toEqual({ x:32,y:0,z:3.6 });
  expect(restored.annex).toMatchObject({ hp:100, deaths:1, settings:{ liveDamage:true } });
  expect(restored.annex!.safeUntil).toBeGreaterThan(restored.tick);
  await expect(page.locator('.hud-value')).toContainText('100 HP');
  await key(page,'KeyG');
  const original = await snapshot(page);
  expect(original.player.position).toEqual({ x:0,y:0,z:0 });
  expect(original.range.cans.filter(c => c.standing)).toHaveLength(5);
  expect(original.annex).toBeUndefined();
});

test('a hostile gunner takes cover, peeks, telegraphs, attacks and ducks to reload before a player kill', async ({ page }) => {
  await enter(page);
  await page.evaluate(() => {
    const d = window.__RANGE_DEBUG__;
    d.spawnEnemy('brakeman',{ x:27.5,y:0,z:-6.3 });
  });
  const track = await page.evaluate(async () => {
    const d = window.__RANGE_DEBUG__, seen = new Set<string>();
    let cover = '', hidden = false, up = false, projectile = false;
    const start = d.getAnnex()!.tick;
    while (d.getAnnex()!.tick-start < 480) {
      const a = d.getAnnex()!, e = a.enemies[0];
      seen.add(e.state);
      if (e.coverId) cover = e.coverId;
      if (e.state === 'telegraph' && !e.crouch) up = true;
      if (a.projectiles.length) projectile = true;
      if (e.state === 'reload' && e.crouch) { hidden = true; break; }
      await new Promise(requestAnimationFrame);
    }
    return { seen:[...seen],cover,hidden,up,projectile };
  });
  expect(track.seen).toEqual(expect.arrayContaining(['take_cover','telegraph','attack','reload']));
  expect(track).toMatchObject({ cover:'ballast', hidden:true, up:true, projectile:true });
  const a = await pit(page);
  expect(a.hp).toBe(100);
  expect(a.recent).toContainEqual(expect.objectContaining({ kind:'hurt',victim:0,strike:'punch' }));
  await page.evaluate(() => window.__RANGE_DEBUG__.configureAnnex({ mode:'passive' }));
  await place(page,26,-6.8);
  await until(page,s => s.annex?.enemies[0]?.state==='idle','cease fire');
  const body = (await pit(page)).enemies[0].position;
  await aim(page,{ ...body,y:1.18 });
  await key(page,'Enter');
  await until(page,s => s.annex?.enemies[0]?.state==='stagger','body hit interrupts a Light');
  for (const hp of [96,60,24]) {
    await until(page,s => !s.weapon.cycleTicks && s.annex?.enemies[0].hp===hp,'36 damage and a full bolt cycle');
    await key(page,'Enter');
  }
  await until(page,s => s.annex?.enemies[0]?.state==='dead','fourth body hit kills');
  expect((await pit(page)).loot.kills).toBe(1);
  await key(page,'KeyN');
  await expect(page.getByTestId('loot-totals').locator('div').first()).toHaveText('1 Kill');
});

test('Pipe and Flame attack each other, Rail hunts Pipe, and the player can spectate', async ({ page }) => {
  await enter(page);
  await key(page,'KeyN');
  await action(page,'preset:mixed');
  await expect(page.locator('[data-action="annex:mode:skirmish"]')).toHaveAttribute('aria-pressed','true');
  await action(page,'damage');
  await action(page,'deploy');
  await until(page,s => {
    const a = s.annex!;
    return a.enemies.some(e => e.faction==='Pipe' && a.enemies.find(t=>t.id===e.targetId)?.faction==='Flame') &&
      a.enemies.some(e => e.faction==='Rail' && a.enemies.find(t=>t.id===e.targetId)?.faction==='Pipe');
  },'directional opening targets');
  await until(page,s => {
    const a=s.annex!;
    return a.recent.some(c => c.kind==='impact' && c.faction==='Pipe' && a.enemies.find(e=>e.id===c.victim)?.faction==='Flame') &&
      a.recent.some(c => c.kind==='impact' && c.faction==='Flame' && a.enemies.find(e=>e.id===c.victim)?.faction==='Pipe');
  },'real projectiles land in both directions');
  expect((await pit(page)).hp).toBe(100);
  expect((await pit(page)).recent.some(c=>c.victim===0)).toBe(false);
});

test('three weak hits release two actual attachments and ammo, with Fit pickup and Carry-to-vise exchange', async ({ page }) => {
  await enter(page);
  await key(page,'KeyN');
  await action(page,'mode:passive');
  await action(page,'drops');
  await action(page,'role:fan_gunner');
  await action(page,'deploy');
  const [gunner] = (await pit(page)).enemies;
  await aim(page,gunner.weak);
  // Observe what actually reaches the HUD canvas, including the multiplier
  // glyph. Restore its original paint method on the first critical label.
  const caption = await page.evaluateHandle(() => {
    const ctx = document.querySelector<HTMLCanvasElement>('.fight-captions')!.getContext('2d')!;
    const paint = ctx.fillText, label = { text:'' };
    ctx.fillText = (...args) => {
      if (args[0].includes('×')) {
        label.text = args[0];
        ctx.fillText = paint;
      }
      paint.apply(ctx,args);
    };
    return label;
  });
  for (const hp of [66,12]) {
    await key(page,'Enter');
    await until(page,s=>s.annex?.enemies[0].hp===hp && !s.weapon.cycleTicks,'one 54-damage critical and no early drop');
    expect((await pit(page)).loot.kills).toBe(0);
  }
  expect(await caption.evaluate(label=>label.text)).toBe('54 ×1.5');
  await caption.dispose();
  await key(page,'Enter');
  await until(page,s => s.annex?.loot.kills===1,'third critical bolt hit');
  const a=await pit(page);
  expect(a.recent).toContainEqual(expect.objectContaining({ kind:'impact', zone:'weak', amount:54, critMultiplier:1.5 }));
  expect(a.loot.drops).toHaveLength(3);
  expect(a.loot.drops.some(d => d.velocity.y > 0 || d.bounces > 0 || d.position.y > 0.12)).toBe(true);
  await until(page,s => s.annex!.loot.drops.every(d=>d.settled && d.bounces>0),'hardware bounces and settles');
  const loot=(await pit(page)).loot;
  const card=page.getByTestId('salvage-card');
  for (const [id,label] of [['sawblade_sight','FIT'],['split_chute','CARRY']]) {
    const drop=loot.drops.find(d=>d.kind==='part'&&d.partId===id)!;
    await place(page,drop.position.x,drop.position.z+1.4);
    await aim(page,drop.position);
    await expect(card).toBeVisible();
    await expect(card.locator('b')).toHaveText(label);
    await expect(card.locator('.salvage-stamp .glyph-'+label.toLowerCase())).toBeVisible();
    await expectClearView(page);
    const separated = await card.evaluate(el => el.getBoundingClientRect().right <
      document.querySelector('.hud-feedback')!.getBoundingClientRect().left);
    expect(separated).toBe(true);
    expect((await pit(page)).loot.focus?.partId).toBe(id);
    await key(page,'KeyE');
    await expect(card).toBeHidden();
    await until(page,s=>!s.weapon.fit,'ring seats');
  }
  const result=await snapshot(page);
  expect(result.weapon.plan.partIds[4]).toBe('sawblade_sight');
  expect(result.annex?.loot.roll).toContain('sawblade_sight');
  expect(result.annex?.loot.satchel).toEqual(['split_chute']);
  expect(result.weapon.plan.partIds[1]).toBe('welded_pipe');
  await expect(page.locator('.vise-bearing')).toBeVisible();
  await expect(page.locator('.carry-slot.occupied')).toHaveAccessibleName(/Split Chute/);
  await expectClearView(page);
  await place(page,28.7,2.65,Math.PI);
  await expect(page.getByTestId('vise-prompt')).toBeVisible();
  await key(page,'KeyE');
  await expect(page.getByRole('dialog')).toContainText('Annex vise bench');
  await page.locator('[data-part="split_chute"]').click();
  await expect(page.locator('[data-part="welded_pipe"]')).toBeVisible();
  await key(page,'KeyE');
  await until(page,s=>s.weapon.plan.partIds[1]==='split_chute' && !s.docked,'install salvage');
  expect((await pit(page)).loot.satchel).toEqual(['welded_pipe']);
  await key(page,'KeyG');
  expect((await snapshot(page)).weapon.plan.partIds[1]).toBe('welded_pipe');
});

test('enemy ammunition only feeds a moving Magnet Magazine and cannot cross bays', async ({ page }) => {
  await enter(page);
  await key(page,'KeyQ');
  await page.locator('[data-part="magnet_mag"]').click();
  await until(page,s=>s.weapon.plan.partIds[2]==='magnet_mag' && !s.weapon.fit,'seat magnet');
  await key(page,'KeyQ');
  await page.evaluate(() => window.__RANGE_DEBUG__.configureAnnex({ mode:'passive' }));
  await spawn(page,'reel_hand');
  // The magnet starts empty. Use the sidearm to get the first loose rounds.
  await key(page,'Digit2');
  await until(page,s=>s.weapon.active==='revolver' && !s.weapon.drawTicks,'draw Gate Six');
  await place(page,32,0);
  await aim(page,(await pit(page)).enemies[0].weak);
  for (let i=0; i<4 && !(await pit(page)).loot.kills; i++) {
    await key(page,'Enter');
    await until(page,s=>!!s.weapon.cycleTicks,'fire');
    await until(page,s=>!s.weapon.cycleTicks,'cycle');
  }
  await until(page,s=>!!s.annex?.loot.kills && s.annex.loot.drops.every(d=>d.settled),'ground ammo');
  const ammo = (await pit(page)).loot.drops.find(d=>d.kind==='ammo')!;
  await key(page,'Digit1');
  await until(page,s=>s.weapon.active==='rifle' && !s.weapon.drawTicks,'draw magnet');
  await place(page,ammo.position.x,ammo.position.z+2.5,0,-0.55);
  await until(page,s=>s.player.position.x===ammo.position.x,'stand over ammo');
  expect((await snapshot(page)).weapon.ammo.rifle.loaded).toBe(0);
  await page.keyboard.down('KeyW');
  await until(page,s=>s.weapon.ammo.rifle.loaded===6 && s.fx.vacuum.length === 6 &&
    s.fx.vacuum.every(round => round.destination.every(Number.isFinite)),'six cartridges in flight to the magazine');
  await page.keyboard.up('KeyW');
  expect((await pit(page)).loot.drops.every(d=>d.kind!=='ammo')).toBe(true);
  await until(page,s=>!s.fx.vacuum.length,'finish seating all cartridges');
  await key(page,'KeyG');
  expect((await snapshot(page)).weapon.ammo.rifle.loaded).toBe(18);
  expect((await snapshot(page)).weapon.plan.partIds[2]).toBe('box_mag');
});

test('a marked enemy stays visible behind steel, then a real mirror tracks the nearest rear hostile', async ({ page }) => {
  await enter(page);
  const fit = async (id: string) => {
    await key(page,'KeyQ');
    await page.locator('[data-part="'+id+'"]').click();
    await until(page,s=>s.weapon.plan.partIds[4]===id && !s.weapon.fit,'fit '+id);
    await key(page,'KeyQ');
  };
  await fit('wire_cage');
  await place(page,23.41,-16.37,Math.PI,-0.09);
  await page.evaluate(() => {
    const d = window.__RANGE_DEBUG__;
    d.configureAnnex({ mode:'passive' });
    d.spawnEnemy('bell_runner',{ x:23.41, y:0, z:-13.32 },Math.PI);
  });
  await page.mouse.down({ button:'right' });
  await until(page,s=>s.annex!.enemies[0].markedUntil===s.annex!.tick+180,'18 ticks on the same mask');
  await page.mouse.up({ button:'right' });
  await place(page,23.41,-6.01,0,-0.06);
  await key(page,'Enter');
  await until(page,s=>s.weapon.ammo.rifle.loaded===17,'fire at cover');
  const covered = await pit(page);
  expect(covered.enemies[0].markedUntil).toBeGreaterThan(covered.tick);
  expect(covered.enemies[0].hp).toBe(covered.enemies[0].maxHp);
  await until(page,s=>s.annex!.enemies[0].markedUntil===0,'mark expires behind cover');
  await fit('widows_mirror');
  await place(page,32,-2.1,0,-0.04);
  await page.evaluate(() => {
    const d = window.__RANGE_DEBUG__;
    d.clearPit();
    d.spawnEnemy('flame_captain',{ x:35.31,y:0,z:1.48 },-2.39);
    d.spawnEnemy('surveyor',{ x:27,y:0,z:2.5 },2.3);
    d.configureAnnex({ mode:'hostile' });
  });
  await page.mouse.down({ button:'right' });
  await until(page,s=>{
    if (!s.mirror || s.range.mirror!=='right' || s.annex?.rearTarget!==1) return false;
    const { head } = s.annex.enemies[0], mirror=s.mirror;
    const vector = [head.x,head.y,head.z].map((n,i) => n-mirror.position[i]);
    const dot = vector.reduce((v,n,i) => v+n*mirror.direction[i],0);
    return dot/Math.hypot(...vector)>0.99;
  },'the spoon reflects the rear captain');
  await page.mouse.up({ button:'right' });
  await key(page,'KeyG');
  expect((await snapshot(page)).range.mirror).toBeNull();
});

test.describe('precise physical contacts', () => {
  test.use({ fixed:true });
  const freeze = async (page: Page) => page.clock.pauseAt(new Date(await page.evaluate(() => Date.now()) + 5_000));
  const frames = async (page: Page, ms: number) => {
    if (process.env.CI && ms > 64) {
      // Advance in <=80ms steps (< FixedTimestepLoop's 100ms maxFrameDelta) so
      // 60 Hz physics executes identically with 1/5th the software WebGL renders.
      let left = ms;
      while (left > 80) {
        await page.clock.fastForward(80);
        left -= 80;
      }
      if (left > 0) await page.clock.runFor(left);
    } else {
      await page.clock.runFor(ms);
    }
    return snapshot(page);
  };

  test('the steel shutters open separately, and WASD crosses the blind elbow with the trigger disabled', async ({ page }) => {
    await page.evaluate(() => window.__RANGE_DEBUG__.jumpToGate());
    await freeze(page);
    await page.keyboard.down('KeyW');
    let s = await frames(page,800);
    expect(s.gate).toMatchObject({ near:'outer',opening:false,inner:0,outer:0 });
    expect(s.player.position.x).toBeCloseTo(9.62);
    await key(page,'KeyE');
    s = await frames(page,896);
    expect(s.gate).toMatchObject({ passage:true,inner:0,outer:1 });
    await key(page,'Enter');
    s = await frames(page,992);
    expect(s.player.position.x).toBeCloseTo(14.62);
    expect(s.gate).toMatchObject({ passage:true,outer:0,inner:0 });
    expect(s.annex?.enemies).toHaveLength(0);
    expect(s.weapon.ammo.rifle.loaded).toBe(18);
    await page.keyboard.up('KeyW');
    await page.keyboard.down('KeyD');
    await frames(page,832);
    await page.keyboard.up('KeyD');
    await page.keyboard.down('KeyW');
    s = await frames(page,880);
    expect(s.gate).toMatchObject({ near:'inner',outer:0,inner:0 });
    await key(page,'KeyE');
    s = await frames(page,1328);
    await page.keyboard.up('KeyW');
    expect(s.gate).toMatchObject({ passage:false,outer:0 });
    expect(s.player.position.x).toBeGreaterThan(18);
    expect(s.annex?.shots).toBe(0);
    await key(page,'KeyG');
    s = await frames(page,96);
    expect(s.annex).toBeUndefined();
    expect(s.range.cans.every(c=>c.standing)).toBe(true);
    expect(s.player.position.x).toBeLessThan(10);
  });

  test('a frontal guard stops the bolt and a charged Breaker Wedge defeats it without staggering a Heavy', async ({ page }) => {
    await enter(page);
    await page.evaluate(() => window.__RANGE_DEBUG__.configureAnnex({ mode:'passive' }));
    await spawn(page,'pipe_captain');
    await place(page,32,0,0,-0.16);
    await key(page,'Enter');
    await until(page,s=>s.annex!.recent.some(c=>c.kind==='block'),'guard clang');
    const captain = (await pit(page)).enemies[0];
    expect(captain.hp).toBe(captain.maxHp);
    await key(page,'Digit3');
    await until(page,s=>s.weapon.active==='spear'&&!s.weapon.drawTicks,'draw spear');
    await key(page,'KeyQ');
    await page.locator('[data-part="breaker_wedge"]').click();
    await until(page,s=>s.weapon.plan.partIds[1]==='breaker_wedge','seat wedge');
    await key(page,'KeyQ');
    await freeze(page);
    await page.keyboard.down('Enter');
    expect((await frames(page,480)).weapon.heavy).toBe(true);
    await page.keyboard.up('Enter');
    const s=await frames(page,224);
    expect(s.annex!.recent).toContainEqual(expect.objectContaining({ kind:'break',victim:captain.id }));
    expect(s.annex!.enemies[0]).toMatchObject({ guard:false,guardBroken:true,hp:captain.maxHp-34,state:'idle' });
  });

  test('a lodged harpoon pulses rust, then a tether visibly reels the Light while the Heavy stays planted', async ({ page }) => {
    await enter(page);
    await page.evaluate(() => window.__RANGE_DEBUG__.configureAnnex({ mode:'passive' }));
    await spawn(page,'brakeman');
    await key(page,'KeyF');
    await until(page,s=>s.fx.tools.some(d=>d.latched&&d.enemyId===1&&d.kind==='impale'),'barb lodged in armour');
    await until(page,s=>s.annex!.recent.some(c=>c.kind==='status'&&c.amount===2),'rust ticks');
    const impaled=await snapshot(page);
    expect(impaled.annex!.enemies[0].statuses.rust).toBeTruthy();
    expect(impaled.fx.tools[0].latched).toBe(true);
    await key(page,'KeyQ');
    await page.locator('[data-part="tow_hook"]').click();
    await until(page,s=>s.weapon.plan.partIds[6]==='tow_hook','seat pulley');
    await key(page,'KeyQ');
    await freeze(page);
    await key(page,'KeyF');
    const active=await frames(page,480);
    expect(active.fx.cable?.length).toBeGreaterThan(0.5);
    expect(active.annex!.enemies[0].state).toBe('reeled');
    expect(active.annex!.enemies[0].position.z).toBeGreaterThan(-3.4);
    const end=await frames(page,448), light=end.annex!.enemies[0];
    expect(end.player.position.z-light.position.z).toBeCloseTo(1.5,2);
    expect(end.fx.tools.find(d=>d.kind==='impale')?.latched).toBe(true);
    const hook=end.fx.tools.find(d=>d.kind==='pull')!;
    expect(hook).toMatchObject({ enemyId:light.id,phase:'latched' });
    expect(Math.abs(hook.position[2]-light.position.z)).toBeLessThan(0.55);
    expect(end.fx.cable!.length).toBeLessThan(active.fx.cable!.length);
    const tug=await frames(page,208);
    expect(tug.fx.tools.find(d=>d.kind==='pull')?.phase).toBe('tug');
    const rip=await frames(page,272);
    expect(rip.fx.tools.find(d=>d.kind==='pull')?.phase).toBe('reeling');
    expect(rip.fx.impacts.filter(i=>i.kind==='hookRip'&&i.shotId===hook.shotId)).toHaveLength(1);
    expect(rip.fx.rustFlakes).toBeGreaterThan(0);
    const docked=await frames(page,1872);
    expect(docked.fx.cable).toBeNull();
    expect(docked.instruments).toMatchObject({ loaded:true,reel:0,paidOut:0 });
    await spawn(page,'rail_captain');
    await frames(page,64);
    await key(page,'KeyF');
    const hold=await frames(page,496);
    expect(hold.annex?.recent.some(c=>c.kind==='pull')).toBe(true);
    expect(hold.annex!.enemies[0]).toMatchObject({ state:'idle',position:{ x:32,y:0,z:-3.4 } });
    expect(hold.fx.tools.some(d=>d.kind==='impale')).toBe(false);
    expect(hold.fx.tools[0]).toMatchObject({ enemyId:hold.annex!.enemies[0].id,phase:'latched' });
    const ripHeavy=await frames(page,928);
    expect(ripHeavy.fx.tools[0].phase).toBe('reeling');
    expect(ripHeavy.lastSound).toBe('hookRip');
  });

  test('the winch finishes its return when the hooked enemy despawns before breakaway', async ({ page }) => {
    await enter(page);
    await page.evaluate(() => window.__RANGE_DEBUG__.configureAnnex({ mode:'passive' }));
    await spawn(page,'fan_gunner');
    await key(page,'KeyQ');
    await page.locator('[data-part="tow_hook"]').click();
    await until(page,s=>s.weapon.plan.partIds[6]==='tow_hook','seat pulley');
    await key(page,'KeyQ');
    await aim(page,(await pit(page)).enemies[0].weak);
    // Soften the gunner before launching the hook. The last shot must kill
    // during its flight, leaving the original tug and breakaway windows intact.
    for (const hp of [66,12]) {
      await key(page,'Enter');
      await until(page,s=>s.annex?.enemies[0].hp===hp && !s.weapon.cycleTicks,'prepare the hooked target');
    }
    await freeze(page);
    await key(page,'KeyF');
    expect((await frames(page,64)).fx.tools[0]).toMatchObject({ enemyId:1,phase:'flight' });
    await key(page,'Enter');
    const gone=await frames(page,1104);
    expect(gone.annex!.loot.kills).toBe(1);
    expect(gone.annex!.enemies).toHaveLength(0);
    expect(gone.fx.tools[0]).toMatchObject({ enemyId:null,phase:'tug' });
    expect(gone.fx.cable!.length).toBeLessThan(8);
    const rip=await frames(page,256);
    expect(rip.fx.impacts.filter(i=>i.kind==='hookRip')).toHaveLength(1);
    expect(rip.fx.tools[0].phase).toBe('reeling');
    const docked=await frames(page,1728);
    expect(docked.fx).toMatchObject({ tools:[],cable:null });
    expect(docked.instruments).toMatchObject({ loaded:true,reel:0,paidOut:0 });
  });
});

test('records native 720p frame delivery during a six-fighter skirmish', async ({ page }, info) => {
  await enter(page);
  await page.evaluate(() => {
    const d=window.__RANGE_DEBUG__;
    d.configureAnnex({ mode:'skirmish' });
    d.deploy('mixed');
  });
  const sample = await page.evaluate(async () => {
    const d=window.__RANGE_DEBUG__, gl=document.querySelector<HTMLCanvasElement>('#game-canvas')!.getContext('webgl2')!;
    const ext=gl.getExtension('WEBGL_debug_renderer_info');
    const renderer=ext && gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) as string;
    const frame = () => new Promise<number>(resolve => requestAnimationFrame(resolve));
    for (let i=0; i<90; i++) await frame();
    const start=d.getAnnex()!, intervals:number[]=[];
    let then=await frame();
    for (let i=0; i<180; i++) {
      const now=await frame();
      intervals.push(now-then);
      then=now;
    }
    const end=d.getAnnex()!;
    return { renderer, browser:navigator.userAgent, ...d.getRenderMetrics(), intervals,
      elapsedTicks:end.tick-start.tick, alive:start.enemies.filter(e=>e.hp>0).length,
      attacks:end.recent.filter(c=>c.kind==='attack'&&c.tick>=start.tick).length };
  });
  expect(sample).toMatchObject({ detailTier:'10x',sampleCount:180,alive:6 });
  expect(sample.attacks).toBeGreaterThan(0);
  expect(sample.fps).toBeGreaterThan(0);
  expect(sample.elapsedTicks).toBeGreaterThan(90);
  expect(sample.drawCalls).toBeGreaterThan(15);
  if (!/SwiftShader|llvmpipe|software/i.test(sample.renderer ?? '')) {
    expect([sample.renderWidth,sample.renderHeight]).toEqual([1280,720]);
  }
  console.info('Combat Annex 10× '+sample.renderWidth+'×'+sample.renderHeight+
    ' · '+sample.fps.toFixed(1)+' FPS · p95 '+sample.p95Ms.toFixed(2)+' ms · '+sample.drawCalls+' draws');
  const dir=info.project.outputDir+'/../enemy-sandbox';
  mkdirSync(dir,{ recursive:true });
  writeFileSync(dir+'/perf.json',JSON.stringify(sample,null,2));
});
