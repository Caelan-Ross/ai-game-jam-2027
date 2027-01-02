import { expect, test as base, type Page } from '@playwright/test';
import type { GameApp } from '../../src/app/GameApp';
import { listParts, type Preset, type WeaponId } from '../../src/sim';
import { monitorPage, rangeURL, restrictOrigin } from './helpers';
import { checkLayout, expectClearView, hudSizes } from './hudLayout';
import { checkContrast } from './rangeContrast';

type State = ReturnType<GameApp['debug']['getSnapshot']>;
const test = base.extend<{ captureImpact: boolean }>({
  captureImpact: [false, { option: true }],
  page: async ({ page, baseURL, captureImpact }, use) => {
    const verify = monitorPage(page);
    if (!baseURL) throw new Error('Build the shooting range before running browser tests');
    const blocked = await restrictOrigin(page, new URL(baseURL).origin);
    try {
      if (captureImpact) await page.clock.install();
      await page.goto(rangeURL(baseURL).href);
      await expect(page.locator('#game-canvas')).toHaveAttribute('data-ready', 'true', { timeout: 30_000 });
      await use(page);
    } finally {
      expect.soft(blocked).toEqual([]);
      verify();
    }
  },
});
test.setTimeout(process.env.CI ? 300_000 : 60_000);

const snapshot = (page: Page) => page.evaluate(() => window.__RANGE_DEBUG__.getSnapshot());
const key = (page: Page, code: string) => page.keyboard.press(code);
const jump = (page: Page, preset: Preset) => page.evaluate(p => window.__RANGE_DEBUG__.jumpToState(p), preset);
const fire = (page: Page) => page.mouse.click(640, 360);
const ammo = (page: Page) => page.getByTestId('ammo-counter');
const score = (page: Page) => page.getByTestId('cans-counter');
const capture = (page: Page, name: string) => page.screenshot({ path: 'test-results/range-audit/' + name + '.png' });

async function until(page: Page, predicate: (s: State) => boolean, message: string) {
  await expect.poll(async () => predicate(await snapshot(page)), {
    intervals: [15, 25, 40], timeout: 30_000, message,
  }).toBe(true);
}

async function engage(page: Page) {
  await fire(page);
  await until(page, s => s.engaged && s.tick > 1, 'focus click engages controls');
}

async function equip(page: Page, slot: number) {
  await key(page, 'Digit' + slot);
  await until(page, s => s.weapon.active === ['rifle', 'revolver', 'spear'][slot - 1] && !s.weapon.drawTicks,
    'draw weapon ' + slot);
}

async function dock(page: Page) {
  await jump(page, 'at-vise');
  await expect(page.getByTestId('vise-prompt')).toBeVisible();
  expect((await snapshot(page)).nearVise).toBe(true);
  await key(page, 'KeyE');
  await expect(page.getByRole('dialog')).toContainText('Vise bench');
  expect((await snapshot(page)).docked).toBe(true);
}

async function undock(page: Page) {
  await key(page, 'KeyE');
  await expect(page.getByRole('dialog')).toBeHidden();
  await jump(page, 'firing-line');
  await until(page, s => !s.docked && s.player.pitch < -0.06 && !s.nearVise, 'return to target');
}

test('WebGL renders a textured range at both aspect ratios and keeps HUD clear', async ({ page }) => {
  for (const [width, height] of [[1280, 720], [1024, 768]]) {
    await page.setViewportSize({ width, height });
    await expect.poll(() => page.evaluate(() => window.__RANGE_DEBUG__.getCanvasMetrics().width)).toBe(width);
    const samples = await page.evaluate(async () => {
      await document.fonts.ready;
      // Request a fresh frame even when the range is completely stationary.
      window.dispatchEvent(new Event('resize'));
      return new Promise<number>(resolve => requestAnimationFrame(() => {
        // Sample before browser compositing clears the default WebGL drawing buffer.
        const gl = document.querySelector<HTMLCanvasElement>('#game-canvas')!.getContext('webgl2')!;
        const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight;
        const pixels = new Uint8Array(w * h * 4);
        gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
        const values: number[] = [];
        for (let i = 0; i < pixels.length; i += 4 * 101) values.push(pixels[i]);
        const mean = values.reduce((a,b) => a + b) / values.length;
        resolve(values.reduce((sum, n) => sum + (n - mean) ** 2, 0) / values.length);
      }));
    });
    expect(samples).toBeGreaterThan(500);
    const hud = await page.locator('.hud-top,.hud-controls,.hud-bottom-left,.hud-bottom-right,.lock-hint,.reticle')
      .evaluateAll(elements => elements.map(el => el.getBoundingClientRect().toJSON()));
    for (const [i, box] of hud.entries()) {
      expect(box.x >= 0 && box.y >= 0 && box.right <= width && box.bottom <= height).toBe(true);
      for (const b of hud.slice(i+1)) {
        expect(box.right <= b.left || b.right <= box.left || box.bottom <= b.top || b.bottom <= box.top).toBe(true);
      }
    }
    const center = await page.locator('.reticle').boundingBox();
    expect(center!.x + center!.width / 2).toBe(width / 2);
    expect(center!.y + center!.height / 2).toBe(height / 2);
    await expect(score(page)).toHaveText('CANS: 0 / 5');
    await expect(ammo(page)).toHaveText('18 / 54');
    expect((await snapshot(page)).range.cans.filter(c => c.standing)).toHaveLength(5);
    if (width === 1280) await capture(page, '01-firing-line');
  }
});

test('HUD and menus scale from 720p to 1440p without clipping or collisions', async ({ page }) => {
  const measurements: number[][] = [];
  await engage(page);
  await expect(page.locator('.lock-hint')).toBeHidden();
  await page.evaluate(() => document.fonts.ready);
  for (const [width, height] of hudSizes) {
    await page.setViewportSize({ width, height });
    await expect.poll(() => page.evaluate(() => window.__RANGE_DEBUG__.getCanvasMetrics().width)).toBe(width);
    await jump(page, 'firing-line');
    await expect(page.getByTestId('vise-prompt')).toBeHidden();
    await expectClearView(page);
    const sizes = await page.locator('.hud-top,.hud-controls,.hud-bottom-left,.hud-bottom-right,.ammo-count,.part-chip:first-child')
      .evaluateAll(nodes => nodes.map(n => n.getBoundingClientRect().height));
    if (height === 720 || height === 1440) await capture(page, 'wave2-' + height + 'p');
    await jump(page, 'at-vise');
    await expect(page.getByTestId('vise-prompt')).toBeVisible();
    await expectClearView(page);
    for (const code of ['KeyE', 'KeyQ', 'KeyP']) {
      await key(page, code);
      const panel = page.getByRole('dialog');
      await expect(panel).toBeVisible();
      await checkLayout(page, '.overlay-panel');
      await checkLayout(page, '.board-head,.inspection,.swap-group,.overlay-actions,.board-foot,.switch-row,.key-grid');
      await checkLayout(page, '.overlay-panel button');
      sizes.push((await panel.boundingBox())!.width);
      await key(page, code);
      await expect(panel).toBeHidden();
    }
    measurements.push(sizes);
  }
  const [base, large, medium, small] = measurements;
  for (const [i, value] of base.entries()) {
    expect(large[i] / value).toBeGreaterThan(1.7);
    expect(large[i] / value).toBeLessThan(1.96);
    expect(medium[i]).toBeGreaterThan(value);
    expect(medium[i]).toBeLessThan(large[i]);
    expect(small[i]).toBeLessThanOrEqual(value);
  }
});

test('the H plate opens a keyboard reference and restores aim without spending a shot', async ({ page }) => {
  const controls = page.getByRole('button', { name:'Controls and pause (H)' });
  await controls.click();
  const menu = page.getByRole('dialog');
  await expect(menu).toHaveAccessibleName('Range paused');
  await expect(menu.locator('.key-grid')).toContainText('Field fit');
  await expect(controls).toBeHidden();
  await key(page, 'Tab');
  const mute = menu.locator('[data-action=mute]');
  await expect(mute).toBeFocused();
  const before = await mute.getAttribute('aria-pressed');
  await key(page, 'Space');
  await expect(mute).toHaveAttribute('aria-pressed', String(before !== 'true'));
  await expect(mute).toBeFocused();
  await key(page, 'ArrowRight');
  await expect(menu.locator('[data-action=shake]')).toBeFocused();
  await key(page, 'KeyH');
  await until(page, s => s.locked && !s.paused, 'return from help');
  await key(page, 'KeyH');
  await expect(menu).toBeVisible();
  await key(page, 'KeyP');
  await until(page, s => s.locked && !s.paused, 'return from pause');
  expect((await snapshot(page)).range.totalShots).toBe(0);
  await expectClearView(page);
});

test('the workbench previews socket changes on hover and keyboard focus before fitting', async ({ page }) => {
  await engage(page);
  await dock(page);
  const sample = page.locator('.inspection');
  await page.locator('[data-part=magnet_mag]').hover();
  await expect(sample.locator('strong')).toHaveText('Open-Bottom Magnet Magazine');
  await expect(sample.locator('.stat')).toHaveCount(4);
  await page.locator('[data-part=ratchet]').focus();
  await expect(sample.locator('strong')).toHaveText('Ratchet Core');
  await key(page, 'ArrowRight');
  await expect(sample.locator('strong')).toHaveText('Pile Driver');
  expect((await snapshot(page)).weapon.plan.partIds[0]).toBe('bolt');
  await key(page, 'Enter');
  await until(page, s => s.weapon.plan.partIds[0] === 'pile_driver', 'keyboard fit');
  await key(page, 'Digit2');
  await until(page, s => s.weapon.plan.partIds[1] === 'split_chute', 'cycle barrel');
  await expect(sample.locator('strong')).toHaveText('Split Chute');
  await undock(page);
  await expect(page.locator('.part-chip.core').nth(1)).toHaveAccessibleName(/Split Chute/);
});

test('a blocked overlay return retries pointer lock on each click without spending a shot', async ({ page }) => {
  await engage(page);
  await until(page, s => s.locked, 'native lock acquired');
  await dock(page);
  await fit(page, 'split_chute');
  for (const code of ['KeyE', 'KeyQ', 'KeyP']) {
    if (code !== 'KeyE') await key(page, code);
    await expect(page.getByRole('dialog')).toBeVisible();
    const canvas = page.locator('#game-canvas');
    // Deny the automatic request and one click as if still in cooldown, then
    // let Chrome handle the next real user gesture without a synthetic lock.
    await canvas.evaluate(el => {
      let attempts = 0;
      el.requestPointerLock = () => {
        el.dataset.attempts = String(++attempts);
        if (attempts <= 2) return Promise.reject(new DOMException('Cooldown', 'NotAllowedError'));
        Reflect.deleteProperty(el, 'requestPointerLock');
        return el.requestPointerLock();
      };
    });
    await key(page, code);
    await expect(canvas).toHaveAttribute('data-attempts', '1');
    await expect(page.locator('.lock-hint')).toBeVisible();
    const count = Number(await canvas.getAttribute('data-input-count'));
    await fire(page);
    await expect(canvas).toHaveAttribute('data-attempts', '2');
    await expect(canvas).toHaveAttribute('data-input-count', String(count + 1));
    await expect(page.locator('.lock-hint')).toHaveText('CLICK VIEWPORT TO LOCK AIM');
    await fire(page);
    await expect(canvas).toHaveAttribute('data-attempts', '3');
    await until(page, s => s.locked && s.engaged, 'click restores native lock');
    await expect(page.locator('.lock-hint')).toBeHidden();
    expect((await snapshot(page)).range.totalShots).toBe(0);
    await expect(ammo(page)).toHaveText('18 / 54');
  }
  await jump(page, 'firing-line');
  await until(page, s => s.player.pitch < -0.06, 'aim at center can');
  await fire(page);
  await expect(score(page)).toContainText('CANS: 5 / 5');
  expect((await snapshot(page)).range.totalShots).toBe(1);
});

test('first click spends nothing and the next bolt hits only can 2', async ({ page }) => {
  await engage(page);
  await expect(ammo(page)).toHaveText('18 / 54');
  expect((await snapshot(page)).range.totalShots).toBe(0);
  await fire(page);
  await expect(score(page)).toHaveText('CANS: 1 / 5');
  await expect(ammo(page)).toHaveText('17 / 54');
  const s = await snapshot(page);
  expect(s.range.cans.map(c => c.standing)).toEqual([true, true, false, true, true]);
  await expect(score(page).locator('.glyph-can')).toHaveCount(5);
  await expect(score(page).locator('.can-pip.down')).toHaveAttribute('data-can','2');
  expect(s.range.totalShots).toBe(1);
  expect(s.lastShot).toBe('boltShot');
  expect(['canHit', 'brassClink']).toContain(s.lastSound);
});

test('a bolt rings against the steel backstop and stays dry in the sand', async ({ page }) => {
  await engage(page);
  for (const [pitch, cue] of [[0, 'metalHit'], [-0.9, 'boltShot']] as const) {
    await page.evaluate(pitch => window.__RANGE_DEBUG__.setLook(0, pitch), pitch);
    await until(page, s => !s.weapon.cycleTicks && (cue === 'metalHit' || !s.fx.cases.length) &&
      Math.abs(s.player.pitch - pitch) < 0.001, 'settle on the surface');
    const shots = (await snapshot(page)).range.totalShots;
    await key(page, 'Enter');
    await until(page, s => s.range.totalShots > shots && !s.fx.bullets.length, 'reach the surface');
    const s = await snapshot(page);
    if (cue === 'metalHit') expect(s.lastSound).toBe('metalHit');
    else expect(['boltShot', 'brassClink']).toContain(s.lastSound);
    expect(s.lastShot).toBe('boltShot');
    expect(s.range.knockedCount).toBe(0);
  }
});

test('reload seats one missing round and switching cancels a second reload without losing ammo', async ({ page }) => {
  await engage(page);
  await fire(page);
  await expect(ammo(page)).toHaveText('17 / 54');
  await until(page, s => !s.weapon.cycleTicks && !s.fx.bullets.length && !s.fx.cases.length, 'shot and brass settle');
  await key(page, 'KeyR');
  await until(page, s => s.weapon.reloadTicks > 0 && s.lastSound === 'reloadStart', 'reload begins with eject');
  await expect(page.getByRole('meter', { name: 'reloading' })).toBeVisible();
  await expect(page.locator('.ammo-card .glyph-reload')).toBeVisible();
  await expectClearView(page);
  await expect(ammo(page)).toHaveText('18 / 53');
  expect((await snapshot(page)).lastSound).toBe('reloadSeat');
  await fire(page);
  await expect(ammo(page)).toHaveText('17 / 53');
  await key(page, 'KeyR');
  await until(page, s => s.weapon.reloadTicks > 0, 'second reload begins');
  await equip(page, 2);
  const s = await snapshot(page);
  expect(s.weapon.reloadTicks).toBe(0);
  await until(page, state => state.tick >= s.tick + 72, 'original reload deadline passes');
  expect((await snapshot(page)).weapon.ammo).toEqual({
    rifle: { loaded: 17, reserve: 53 }, revolver: { loaded: 6, reserve: 24 },
  });
});

test.describe('split chute', () => {
  test.use({ captureImpact: true });

  test('vise preserves fittings, Split Chute knocks all five down, manual and timed resets restore them', async ({ page }) => {
    await engage(page);
    await dock(page);
    const original = (await snapshot(page)).weapon.plan.partIds;
    await key(page, 'Digit2');
    expect((await snapshot(page)).weapon.plan.partIds).toEqual([original[0], 'split_chute', ...original.slice(2)]);
    await undock(page);
    // Stop first in flight, then advance through the last pellet's arrival.
    await page.clock.pauseAt(new Date(await page.evaluate(() => Date.now()) + 5_000));
    await fire(page);
    await page.clock.runFor(48);
    expect((await snapshot(page)).fx.bullets).toHaveLength(5);
    await expect(score(page)).toHaveText('CANS: 0 / 5');
    await capture(page, '02-split-chute-flight');
    await page.clock.runFor(128);
    await expect(score(page)).toContainText('CANS: 5 / 5');
    const sweep = await snapshot(page);
    expect(sweep.range.cans.every(c => !c.standing)).toBe(true);
    expect(sweep.range.totalShots).toBe(1);
    expect(sweep.weapon.ammo.rifle.loaded).toBe(17);
    await capture(page, '02-split-chute-sweep');
    await page.clock.resume();
    await key(page, 'KeyT');
    await expect(score(page)).toHaveText('CANS: 0 / 5');
    expect((await snapshot(page)).range.resetTimerTicks).toBe(0);
    await until(page, s => !s.weapon.cycleTicks, 'bolt ready');
    await fire(page);
    await expect(score(page)).toContainText('CANS: 5 / 5');
    const timed = await snapshot(page);
    expect(timed.range.resetTimerTicks).toBeGreaterThan(0);
    await until(page, s => !s.range.knockedCount, 'automatic reset');
    const reset = await snapshot(page);
    expect(reset.tick).toBeGreaterThanOrEqual(timed.tick + timed.range.resetTimerTicks);
    expect(reset.range.cans.every(c => c.standing)).toBe(true);
    expect(reset.range.totalHits).toBe(10);
    // Re-enabling auto-reset after a disabled sweep must arm a fresh deadline.
    await page.evaluate(() => window.__RANGE_DEBUG__.setAutoReset(false));
    await fire(page);
    await expect(score(page)).toContainText('[T] RESET');
    expect((await snapshot(page)).range.resetTimerTicks).toBe(0);
    await page.evaluate(() => window.__RANGE_DEBUG__.setAutoReset(true));
    await until(page, s => s.range.resetTimerTicks > 0, 'resume reset after disabled sweep');
    await until(page, s => !s.range.knockedCount, 'resumed timer resets cans');
  });
});

test('field menu locks cores, fits Sawblade and Scrap Brake, which pushes the player back', async ({ page }) => {
  await engage(page);
  await key(page, 'KeyQ');
  await expect(page.getByRole('dialog')).toHaveAccessibleName('Field fit');
  for (const n of [1, 2]) {
    const group = page.locator(`[data-socket="${n}"]`);
    await expect(group).toContainText('AT VISE ONLY');
    await expect(group.locator('button:disabled')).toHaveCount(3);
    await key(page, 'Digit' + n);
  }
  await key(page, 'Digit6');
  await until(page, s => s.weapon.plan.partIds[5] === 'scrap_brake', 'brake installed');
  await key(page, 'Digit5');
  await until(page, s => s.weapon.plan.partIds[4] === 'sawblade_sight', 'sight installed');
  await key(page, 'KeyQ');
  const before = await snapshot(page);
  expect(before.weapon.plan.partIds.slice(0, 2)).toEqual(['bolt', 'welded_pipe']);
  await fire(page);
  await until(page, s => s.player.position.z > before.player.position.z + 0.59, 'physical brake recoil');
  await expect(page.locator('.reticle')).toHaveClass(/spread-fan/);
  await capture(page, '03-sawblade-brake');
});

test('Gate Six reload can be interrupted after one seat and a close spear strike knocks down a can', async ({ page }) => {
  await engage(page);
  await equip(page, 2);
  await fire(page);
  await until(page, s => s.weapon.ammo.revolver.loaded === 5 && !s.weapon.cycleTicks && s.lastShot === 'gate_six', 'first shot cycles');
  await fire(page);
  await expect(ammo(page)).toHaveText('4 / 24');
  await key(page, 'KeyR');
  await until(page, s => s.weapon.ammo.revolver.loaded === 5 && s.weapon.reloadTicks > 0 && s.lastSound === 'roundSeat',
    'one round seated without the final rack');
  await fire(page);
  await expect(ammo(page)).toHaveText('4 / 23');
  expect((await snapshot(page)).weapon.reloadTicks).toBe(0);
  await equip(page, 3);
  await key(page, 'KeyT');
  await expect(score(page)).toHaveText('CANS: 0 / 5');
  await jump(page, 'close-to-table');
  await until(page, s => s.player.pitch < -0.3, 'close aim');
  await fire(page);
  await until(page, s => s.range.cans[2].rust && !s.range.cans[2].standing, 'spike hits can');
});

test('starter spear light thrust hits the center can from 3.5 m away', async ({ page }) => {
  await engage(page);
  await equip(page, 3);
  await jump(page, 'spear-line');
  await until(page, s => s.player.pitch < -0.15, 'line up the table');
  const before = await snapshot(page);
  expect(before.weapon.plan.partIds[0]).toBe('track_haft');
  expect(before.player.position.z - before.range.cans[2].position.z).toBeCloseTo(3.5);
  await fire(page);
  await until(page, s => !s.range.cans[2].standing && s.range.totalShots === 1, 'strike from a stand-off');
  expect((await snapshot(page)).player.position).toEqual(before.player.position);
  await expect(score(page)).toHaveText('CANS: 1 / 5');
});

test('forward sprint widens FOV and yields to rifle fire, reload and ADS', async ({ page }) => {
  await engage(page);
  expect((await snapshot(page)).fov).toBeCloseTo(82);
  await page.keyboard.down('ShiftLeft');
  await page.keyboard.down('KeyW');
  await until(page, s => s.player.sprinting && s.player.velocity.z === -6.1 && s.fov > 85.8, 'full sprint');
  await page.mouse.down();
  await until(page, s => s.range.totalShots === 1 && !s.player.sprinting, 'fire cancels sprint');
  await page.mouse.up();
  await until(page, s => s.player.sprinting, 'resume sprint');
  await key(page, 'KeyR');
  await until(page, s => s.weapon.reloadTicks > 0 && !s.player.sprinting, 'reload cancels sprint');
  await until(page, s => !s.weapon.reloadTicks && s.player.sprinting, 'resume after reload');
  await page.mouse.down({ button: 'right' });
  await until(page, s => s.weapon.ads && !s.player.sprinting && s.player.velocity.z === -3.1 && s.fov < 28,
    'Tubular Stock aiming pace and zoom');
  await page.mouse.up({ button: 'right' });
  await page.keyboard.up('KeyW');
  await page.keyboard.up('ShiftLeft');
  await key(page, 'KeyP');
  await page.getByRole('button', { name: /Reduced shake/i }).click();
  await key(page, 'KeyP');
  await jump(page, 'firing-line');
  await page.keyboard.down('ShiftLeft');
  await page.keyboard.down('KeyW');
  await until(page, s => s.reducedShake && s.player.sprinting && s.player.position.z < -2, 'reduced shake sprint');
  expect((await snapshot(page)).fov).toBeCloseTo(82, 0);
});

test('sprint, strafe, jump, land, collide with table, climb 25° and reject 55°', async ({ page }) => {
  await engage(page);
  const kb = page.keyboard;
  await kb.down('ShiftLeft');
  await kb.down('KeyA');
  await until(page, s => s.player.position.x < -0.35 && s.player.velocity.x === -4.1, 'walk left with Shift');
  expect((await snapshot(page)).player.sprinting).toBe(false);
  await kb.up('KeyA');
  await kb.down('KeyS');
  await until(page, s => s.player.position.z > 0.3 && s.player.velocity.z === 4.1, 'reverse with Shift');
  expect((await snapshot(page)).player.sprinting).toBe(false);
  await kb.up('KeyS');
  await kb.up('ShiftLeft');
  await kb.down('Space');
  await until(page, s => !s.player.grounded && s.player.position.y > 0.55, 'jump');
  await kb.up('Space');
  await until(page, s => s.player.grounded && s.player.position.y === 0, 'land');
  await jump(page, 'firing-line');
  await kb.down('KeyW');
  await until(page, s => s.player.position.z < -7.1, 'reach table');
  const atTable = await snapshot(page);
  await until(page, s => s.tick >= atTable.tick + 25, 'continue walking against table');
  await kb.up('KeyW');
  expect((await snapshot(page)).player.position.z).toBeGreaterThanOrEqual(-7.2);
  await jump(page, 'at-ramp');
  await kb.down('KeyW');
  await until(page, s => s.player.position.y > 0.4 && s.player.grounded, 'walkable slope');
  await until(page, s => s.player.position.y === 1 && s.player.position.z < -4.2, 'platform');
  await kb.up('KeyW');
  await jump(page, 'at-ramp');
  await kb.down('KeyD');
  await until(page, s => s.player.position.x > 7.45, 'align with steep wedge');
  await kb.up('KeyD');
  await kb.down('KeyW');
  await until(page, s => s.player.position.z <= -1.6, 'reach steep slope');
  const atWedge = await snapshot(page);
  await until(page, s => s.tick >= atWedge.tick + 30, 'push against wedge');
  await kb.up('KeyW');
  const { position } = (await snapshot(page)).player;
  expect(position.x).toBeGreaterThan(7);
  expect(position.x).toBeLessThan(9);
  expect(position.y).toBe(0);
  expect(position.z).toBeCloseTo(-1.62);
});

test('blur and hidden tab pause, resume consumes no shot, keys clear and resizing tracks DPR', async ({ page }) => {
  await engage(page);
  await page.keyboard.down('KeyW');
  await until(page, s => s.player.position.z < -0.25, 'walk forward');
  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  const paused = await snapshot(page);
  expect(paused.paused).toBe(true);
  await expect(page.getByRole('button', { name: 'Resume' })).toBeVisible();
  await page.getByRole('button', { name: /Reduced shake/i }).click();
  await page.getByRole('button', { name: /Mute/i }).click();
  const frozen = await snapshot(page);
  expect(frozen.tick).toBe(paused.tick);
  expect(frozen.muted).toBe(true);
  expect(frozen.reducedShake).toBe(!paused.reducedShake);
  await page.getByRole('button', { name: 'Resume' }).click();
  await until(page, s => !s.paused && s.tick > paused.tick + 15, 'resume after blur');
  expect((await snapshot(page)).player.velocity.z).toBe(0);
  await page.keyboard.up('KeyW');
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { value: true, configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  const hidden = await snapshot(page);
  expect(hidden.paused).toBe(true);
  await page.evaluate(() => {
    Reflect.deleteProperty(document, 'hidden');
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await expect(page.getByRole('dialog')).toContainText('Range paused');
  expect((await snapshot(page)).tick).toBe(hidden.tick);
  await page.getByRole('button', { name: 'Resume' }).click();
  await until(page, s => s.tick >= hidden.tick + 10, 'resume after visibility');
  expect((await snapshot(page)).range.totalShots).toBe(0);
  for (const [width, height] of [[1280,720], [1024,768]]) {
    await page.setViewportSize({ width, height });
    await expect.poll(() => page.evaluate(() => window.__RANGE_DEBUG__.getCanvasMetrics())).toEqual({
      width, height, cssWidth: width, cssHeight: height, dpr: 1, aspect: width / height,
    });
  }
});

test('ADS, arrow look, wheel, guard and auxiliary tools respond to real inputs', async ({ page }) => {
  await engage(page);
  await page.mouse.down({ button: 'right' });
  await until(page, s => s.weapon.ads && s.fov < 30 && s.fov >= 25, '3× ADS');
  await expect(page.locator('.reticle')).toHaveCSS('opacity', '0');
  await page.keyboard.down('ArrowLeft');
  await until(page, s => s.player.yaw > 0.02, 'arrow look');
  await page.keyboard.up('ArrowLeft');
  await page.mouse.up({ button: 'right' });
  await page.evaluate(() => window.__RANGE_DEBUG__.setLook(0, -0.07));
  await until(page, s => s.player.yaw === 0 && s.fov > 70, 'return to hip');
  await expect(page.locator('.reticle')).toHaveCSS('opacity', '1');
  await key(page, 'KeyF');
  await until(page, s => s.range.cans[2].rust, 'harpoon');
  await dock(page);
  await page.getByRole('button', { name: 'Tow Hook' }).click();
  await until(page, s => s.docked && s.weapon.plan.partIds[6] === 'tow_hook', 'refit field hardware at bench');
  await undock(page);
  await key(page, 'KeyT');
  await expect(score(page)).toHaveText('CANS: 0 / 5');
  await key(page, 'KeyF');
  await until(page, s => s.range.cans[2].position.z > -6 && !s.range.cans[2].rust, 'pull can');
  await page.mouse.wheel(0, -120);
  await until(page, s => s.weapon.active === 'spear' && !s.weapon.drawTicks, 'scroll to spear');
  await page.mouse.down({ button: 'right' });
  await until(page, s => s.weapon.guarding && s.lastSound === 'spearGuard', 'guard clanks');
  await expect(page.locator('.weapon-slot[aria-current=true] .glyph-spear')).toBeVisible();
  await expect(page.getByRole('meter', { name: 'guard' })).toHaveAttribute('aria-valuenow','100');
  await page.mouse.up({ button: 'right' });
  await key(page, 'KeyQ');
  await expect(page.getByRole('dialog')).toBeVisible();
  await key(page, 'Digit2');
  await until(page, s => s.weapon.plan.partIds[1] === 'stove_fork', 'fork');
  await key(page, 'KeyQ');
  await equip(page, 2);
  await key(page, 'KeyQ');
  await key(page, 'Digit3');
  await until(page, s => s.weapon.plan.partIds[2] === 'knuckle_bow', 'knuckle bow');
});

test('denied pointer lock keeps drag aiming, pause hotkeys and range reset usable', async ({ page }) => {
  await page.locator('#game-canvas').evaluate(canvas => {
    canvas.requestPointerLock = () => Promise.reject(new DOMException('Lock denied', 'SecurityError'));
  });
  await engage(page);
  await fire(page);
  await expect(page.locator('.lock-hint')).toBeVisible();
  expect((await snapshot(page)).range.totalShots).toBe(0);
  await key(page, 'Enter');
  await expect(score(page)).toHaveText('CANS: 1 / 5');
  await page.mouse.down({ button: 'right' });
  await page.mouse.move(680, 380);
  await until(page, s => s.player.yaw < 0 && s.weapon.ads, 'right-button drag looks right');
  await page.mouse.up({ button: 'right' });
  await key(page, 'Escape');
  await page.getByRole('button', { name: 'Reset Range' }).click();
  expect((await snapshot(page)).range.knockedCount).toBe(0);
  await key(page, 'KeyP');
  await until(page, s => !s.paused && !s.weapon.ads, 'resume clears ADS');
  expect((await snapshot(page)).weapon.ammo.rifle.loaded).toBe(17);
});

const tab = (page: Page, weapon: WeaponId) => page.locator('[data-action="kit:' + weapon + '"]').click();
async function fit(page: Page, id: string) {
  const button = page.locator('[data-part="' + id + '"]');
  await button.click();
  await expect(button).toHaveAttribute('aria-pressed', 'true');
  await until(page, s => !s.weapon.fit && Object.values(s.weapon.plans).some(p => p.partIds.includes(id)),
    id + ' seated');
}

test('vise and field tabs list the registry and fit all 43 parts, including holstered weapons', async ({ page }) => {
  test.setTimeout(process.env.CI ? 300_000 : 120_000);
  await engage(page);
  await dock(page);
  const seen = new Set<string>();
  for (const mode of ['vise', 'field']) {
    if (mode === 'field') {
      await undock(page);
      await key(page, 'KeyQ');
    }
    for (const weapon of ['rifle', 'revolver', 'spear'] as const) {
      await tab(page, weapon);
      const parts = listParts({ weapon });
      const buttons = page.locator('[data-part]');
      expect(await buttons.evaluateAll(nodes => nodes.map(n => n.getAttribute('data-part')))).toEqual(parts.map(p => p.id));
      await expect(buttons.locator('small')).toHaveText(parts.map(p => p.summary));
      await expect(buttons.locator('.origin')).toHaveText(parts.map(p => p.origin));
      if (mode === 'field') {
        await expect(page.locator('.swap-buttons .core:enabled')).toHaveCount(0);
        const originalIds = (await snapshot(page)).weapon.plans[weapon].partIds;
        const ring = parts.find(p => p.mode === 'field' && !originalIds.includes(p.id));
        if (ring) await fit(page, ring.id);
        continue;
      }
      // All starters are initially seated. Cycle every socket through all its alternatives and back.
      const original = (await snapshot(page)).weapon.plans[weapon].partIds;
      for (const part of parts.filter(p => !original.includes(p.id))) {
        await fit(page, part.id);
        seen.add(part.id);
      }
      for (const id of original) {
        await fit(page, id);
        seen.add(id);
      }
      expect((await snapshot(page)).docked).toBe(true);
    }
    expect(seen.size).toBe(43);
  }
  await key(page, 'KeyQ');
});

test('Magnet loads from loose rounds in motion, ignores R and refills without spending reserve', async ({ page }) => {
  await engage(page);
  await key(page, 'KeyQ');
  await fit(page, 'magnet_mag');
  await key(page, 'KeyQ');
  await expect(ammo(page)).toHaveText('0 / 54');
  await page.keyboard.down('KeyW');
  await expect(ammo(page)).toHaveText('18 / 54');
  await page.keyboard.up('KeyW');
  await until(page, s => !s.player.velocity.z, 'stopped with full magnet');
  for (let n = 1; n <= 3; n++) {
    await fire(page);
    await until(page, s => s.range.totalShots === n && !s.weapon.cycleTicks, 'cycle rifle');
  }
  await key(page, 'KeyR');
  const before = await snapshot(page);
  await until(page, s => s.tick > before.tick + 72, 'manual reload window elapsed');
  await expect(ammo(page)).toHaveText('15 / 54');
  expect((await snapshot(page)).weapon.reloadTicks).toBe(0);
  await page.keyboard.down('KeyW');
  await page.keyboard.down('KeyA');
  await expect(ammo(page)).toHaveText('18 / 54');
  await page.keyboard.up('KeyA');
  await page.keyboard.up('KeyW');
  expect((await snapshot(page)).range.pickups.reduce((sum, n) => sum + n, 0)).toBe(15);
  await key(page, 'KeyT');
  await until(page, s => s.range.pickups.every(n => n === 6), 'restore loose rounds');
});

test('Widow’s Mirror shows a live rear view inside the etched glass as the player turns', async ({ page }) => {
  await engage(page);
  expect((await snapshot(page)).mirror).toBeNull();
  await key(page,'KeyQ');
  await fit(page,'widows_mirror');
  await key(page,'KeyQ');
  await until(page,s => !!s.mirror && s.mirror.updates > 1,'live rear camera');
  const hip = (await snapshot(page)).mirror!;
  expect(hip.direction[2]).toBeGreaterThan(0.4);
  await page.mouse.down({button:'right'});
  await until(page,s => s.adsBlend === 1,'hold the mirror still at the eye');
  // Sample the glass itself using its projected centre, above the lettering
  // and well inside the rim. Exclude the yard pixels surrounding the scope.
  const glass = () => page.evaluate(() => new Promise<number[]>(resolve => {
    requestAnimationFrame(() => {
      const gl = document.querySelector<HTMLCanvasElement>('#game-canvas')!.getContext('webgl2')!;
      const { center, radius } = window.__RANGE_DEBUG__.getSnapshot().mirror!;
      const r = radius*gl.drawingBufferWidth/2;
      const x = Math.round((center[0]+1)*gl.drawingBufferWidth/2-r*0.62);
      const y = Math.round((center[1]+1)*gl.drawingBufferHeight/2);
      const side = Math.floor(r*0.46);
      const pixels = new Uint8Array(side*side*4);
      gl.readPixels(x,y,side,side,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
      resolve(Array.from(pixels.filter((_,i) => i%4 === 1)));
    });
  }));
  const before = await glass();
  const still = (await snapshot(page)).mirror!;
  await page.evaluate(() => window.__RANGE_DEBUG__.setLook(-1.4,-0.03));
  await until(page,s => s.player.yaw < -1.3 && (s.mirror?.updates ?? 0) > still.updates+2,'reflect the side wall');
  const after = await glass();
  expect(before.length).toBeGreaterThan(80);
  expect(before.length).toBe(after.length);
  expect(before.reduce((sum,n,i) => sum + Math.abs(n-after[i]),0)/before.length).toBeGreaterThan(5);
  await page.mouse.up({button:'right'});
  await equip(page,2);
  expect((await snapshot(page)).mirror).toBeNull();
});

test.describe('attachment impact frames', () => {
  test.use({ captureImpact: true });
  async function freeze(page: Page) {
    await page.clock.pauseAt(new Date(await page.evaluate(() => Date.now()) + 5_000));
  }

  const distance = (a: number[], b: number[]) => Math.hypot(...a.map((x,i) => x-b[i]));
  const timed = async (page: Page, ms: number) => {
    await page.clock.runFor(ms);
    return snapshot(page);
  };
  // Compare projected locations from the weapon and world lenses, not just
  // the presence of an effect. The start must land on the hardware pixel.
  function onSocket(p: { startNdc: number[]; originNdc: number[] }) {
    expect(distance(p.startNdc,p.originNdc)).toBeLessThan(1e-6);
    expect(Math.hypot(...p.startNdc)).toBeGreaterThan(0.04);
  }

  test('rifle and Six-Shooter fade the reticle both ways on the same sight travel', async ({ page }) => {
    await engage(page);
    await freeze(page);
    const opacity = () => page.locator('.reticle').evaluate(node => Number(getComputedStyle(node).opacity));
    for (const slot of [1,2]) {
      await key(page, 'Digit'+slot);
      const hip = await timed(page,320);
      expect(hip.weapon.active).toBe(slot === 1 ? 'rifle' : 'revolver');
      expect(hip.pose.yaw*180/Math.PI).toBeGreaterThan(4);
      expect(hip.pose.yaw*180/Math.PI).toBeLessThan(9);
      expect(await opacity()).toBe(1);
      await page.mouse.down({button:'right'});
      const mid = await timed(page,80);
      expect(mid.lastSound).toBe('adsIn');
      expect(mid.adsBlend).toBeGreaterThan(0.15);
      expect(mid.adsBlend).toBeLessThan(0.85);
      expect(await opacity()).toBeCloseTo(1-mid.adsBlend,5);
      expect(Math.abs(mid.pose.yaw)).toBeLessThan(Math.abs(hip.pose.yaw));
      expect((await timed(page,96)).adsBlend).toBe(1);
      expect(await opacity()).toBe(0);
      await page.mouse.up({button:'right'});
      const reverse = await timed(page,64);
      expect(reverse.lastSound).toBe('adsOut');
      expect(reverse.adsBlend).toBeGreaterThan(0);
      expect(reverse.adsBlend).toBeLessThan(1);
      expect(await opacity()).toBeCloseTo(1-reverse.adsBlend,5);
      await timed(page,128);
      expect(await opacity()).toBe(1);
    }
  });

  test('spear grips keep their handedness and arm lengths through a sliding charge and solo carry', async ({ page }) => {
    await engage(page);
    await equip(page,3);
    await freeze(page);
    const grab = (s: State) => {
      const grip = s.spearGrip!;
      const { left, right } = grip;
      expect(left.palm.y).toBeLessThan(-0.1);
      expect(left.indexTip.y).toBeGreaterThan(0.06);
      expect(left.thumbTip.x).toBeLessThan(-0.035);
      expect(right.thumbTip.z).toBeLessThan(right.thumbBase.z-0.1);
      expect(right.thumbTip.z).toBeLessThan(right.indexTip.z-0.025);
      for (const h of [left,right].filter(h => h.visible)) {
        expect(h.wrist.z-h.palm.z).toBeGreaterThan(0.06);
        expect(Math.abs(h.wrist.x-h.palm.x)).toBeGreaterThan(0.1);
        expect(h.upperLength).toBeCloseTo(0.795,6);
        expect(h.forearmLength).toBeCloseTo(0.68,6);
        expect(h.elbowWorld.y).toBeLessThan(h.wristWorld.y);
        expect(h.wristWorld.z).toBeLessThan(-0.02);
      }
      return grip;
    };
    const idle = grab(await snapshot(page));
    expect(idle.left.visible).toBe(true);
    await page.mouse.down({button:'right'});
    const guarded = await timed(page,240);
    expect(guarded.weapon.guarding).toBe(true);
    grab(guarded);
    await page.mouse.up({button:'right'});
    await timed(page,288);
    await page.mouse.down();
    const coiled = grab(await timed(page,480));
    await page.mouse.up();
    const strike = await timed(page,160);
    const peak = grab(strike);
    expect(strike.weapon.thrust?.heavy).toBe(true);
    expect(peak.guideSlide).toBeGreaterThan(0.21);
    for (const side of ['left','right'] as const) {
      for (const axis of ['x','y','z'] as const) {
        expect(peak[side].shoulderWorld[axis]).toBeCloseTo(coiled[side].shoulderWorld[axis],7);
      }
    }
    expect(coiled.right.wristWorld.z-peak.right.wristWorld.z).toBeGreaterThan(0.25);
    expect(coiled.left.wristWorld.z-peak.left.wristWorld.z).toBeGreaterThan(0.14);
    expect(coiled.left.wristWorld.z-peak.left.wristWorld.z).toBeLessThan(0.22);
    await timed(page,700);
    await page.evaluate(() => window.__RANGE_DEBUG__.setDualWield(true));
    const solo = grab(await timed(page,320));
    expect(solo.left.visible).toBe(false);
    expect(solo.right.visible).toBe(true);
    expect(solo.guideSlide).toBe(0);
  });

  test('all four spear handles follow the underarm line to the reticle with or without the guide hand', async ({ page }) => {
    test.setTimeout(process.env.CI ? 300_000 : 120_000);
    await engage(page);
    await equip(page,3);
    await freeze(page);
    for (const haft of ['track_haft','piston_haft','slide_pole','dock_haft']) {
      if (haft !== 'track_haft') {
        await jump(page,'at-vise');
        await timed(page,48);
        await key(page,'KeyE');
        await key(page,'Digit1');
        await key(page,'KeyE');
      }
      for (const solo of [false,true]) {
        await jump(page,'firing-line');
        await page.evaluate(on => window.__RANGE_DEBUG__.setDualWield(on),solo);
        const ready = await timed(page,160);
        expect(ready.weapon.plan.partIds[0]).toBe(haft);
        const { yaw,pitch,tipNdc } = ready.pose;
        expect(tipNdc[0]).toBeGreaterThan(0);
        expect(tipNdc[0]).toBeLessThan(0.16);
        expect(tipNdc[1]).toBeLessThan(-0.05);
        const cos = Math.cos(pitch)*Math.cos(yaw);
        expect(cos).toBeGreaterThan(0.96);
        const rest = ready.spearGrip!.right.wristWorld;
        expect(rest.x).toBeGreaterThan(0.32);
        // Compare each live wrist position to the carried shaft's +Z axis.
        // Allow the small independent breathing displacement in normal mode.
        const travel = (s: State) => {
          const grip = s.spearGrip!, r = grip.right;
          expect(grip.left.visible).toBe(!solo);
          expect(r.upperLength).toBeCloseTo(0.795,6);
          expect(r.forearmLength).toBeCloseTo(0.68,6);
          const { x,y,z } = r.wristWorld;
          const along = (z-rest.z)/cos;
          expect(Math.hypot(x-rest.x-along*Math.sin(yaw)*Math.cos(pitch),
            y-rest.y+along*Math.sin(pitch))).toBeLessThan(0.014);
          return along;
        };
        await page.keyboard.down('Enter');
        const coiled = await timed(page,464);
        expect(travel(coiled)).toBeGreaterThan(0.12);
        await page.keyboard.up('Enter');
        const contact = ready.weapon.plans.spear.contactTicks;
        const mid = await timed(page,Math.ceil(contact*1000/120));
        expect(travel(mid)).toBeLessThan(travel(coiled));
        const peak = await timed(page,Math.ceil(contact*1000/120)+32);
        expect(travel(peak)).toBeLessThan(-0.24);
        expect(peak.weapon.thrust?.heavy).toBe(true);
        expect(Math.hypot(...peak.pose.tipNdc)).toBeLessThan(0.01);
        expect(peak.spearGrip!.guideSlide).toBeCloseTo(solo ? 0 : 0.238,2);
        expect(peak.pose.sleeveTravel).toBeCloseTo(haft === 'slide_pole' ? 0.7 : 0,1);
        for (let remaining=peak.weapon.lockTicks; remaining>0; remaining-=4) await page.clock.fastForward(80);
        expect((await snapshot(page)).weapon.lockTicks).toBe(0);
      }
    }
  });

  test('off-center 12° and 18° jabs launch a can once, a shield rings and a charged thrust breaks it', async ({ page }) => {
    await engage(page);
    await equip(page,3);
    await jump(page,'close-to-table');
    await freeze(page);
    for (const angle of [-12,18]) {
      await key(page,'KeyT');
      await page.evaluate(a => window.__RANGE_DEBUG__.setLook(a*Math.PI/180,Math.atan2(-0.56,1.5)),angle);
      const before = await timed(page,48);
      expect(before.player.yaw*180/Math.PI).toBeCloseTo(angle,3);
      await fire(page);
      const peak = await timed(page,160);
      expect(peak.pose.contactNdc.some(axis => Math.abs(axis)>0.08)).toBe(true);
      expect(distance(peak.pose.tipNdc,peak.pose.contactNdc)).toBeLessThan(0.025);
      const hit = await timed(page,80);
      expect(hit.camera.orientation).toEqual(before.camera.orientation);
      expect(hit.range.totalShots).toBe(before.range.totalShots+1);
      const cans = hit.range.cans.filter(c => !c.standing);
      expect(cans).toHaveLength(1);
      expect(cans[0].hitCount).toBe(1);
      expect(cans[0].position.z).toBeLessThan(-8);
      await timed(page,320);
    }
    await key(page,'KeyT');
    await page.evaluate(() => window.__RANGE_DEBUG__.setLook(-Math.atan2(1.7,1.5),-0.23));
    await timed(page,48);
    await fire(page);
    const guard = await timed(page,192);
    expect(guard.range.cans[4]).toMatchObject({ guard:true, standing:true });
    await expect(page.getByText('Guarded · hold to pierce')).toBeVisible();
    await timed(page,360);
    await page.mouse.down();
    await timed(page,480);
    await page.mouse.up();
    const heavy = await timed(page,192);
    expect(heavy.range.cans[4]).toMatchObject({ guard:false, standing:false, hitCount:1 });
    await expect(page.getByText('Guard broken')).toBeVisible();
  });

  test('a 3D rifle slug leaves the bore, brass arcs from the right port and the magazine is physically swapped', async ({ page }) => {
    await engage(page);
    await freeze(page);
    const start = await snapshot(page);
    await fire(page);
    const shot = await timed(page,48);
    expect(shot.camera).toEqual(start.camera);
    expect(shot.pose.z-start.pose.z).toBeGreaterThan(0.035);
    expect(shot.fx.ejected).toBe(0);
    expect(shot.fx.impacts).toHaveLength(0);
    expect(shot.range.cans[2].position).toEqual(start.range.cans[2].position);
    await expect(score(page)).toHaveText('CANS: 0 / 5');
    const slug = shot.fx.bullets[0];
    onSocket(slug);
    expect(slug.position[2]).toBeLessThan(slug.start[2]);
    expect(slug.position[2]).toBeGreaterThan(slug.end[2]);
    expect(distance(slug.trail[0],slug.trail[1])).toBeGreaterThan(0.1);
    const air = (await timed(page,192)).fx;
    expect(air.bullets).toHaveLength(0);
    expect(air.impacts).toContainEqual(expect.objectContaining({kind:'can',canId:2}));
    await expect(score(page)).toHaveText('CANS: 1 / 5');
    expect(air.cases).toHaveLength(0);
    const rear = await timed(page,176);
    expect(rear.fx.ejected).toBe(1);
    const shell = rear.fx.cases[0];
    onSocket(shell);
    expect(shell.startNdc[0]).toBeGreaterThan(slug.startNdc[0]+0.1);
    expect(shell.velocity[0]).toBeGreaterThan(0);
    expect(shell.velocity[1]).toBeGreaterThan(0);
    const spin = (await timed(page,128)).fx.cases[0];
    expect(spin.rotation).not.toEqual(shell.rotation);
    expect(spin.velocity[1]).toBeLessThan(shell.velocity[1]);
    // The first floor contact is about 0.8 s after ejection. Sample the
    // actual bounce, allowing for the render phase relative to the 60 Hz tick.
    let bounced = (await timed(page,512)).fx;
    for (let i=0; i<5 && !bounced.clinks; i++) bounced = (await timed(page,64)).fx;
    expect(bounced.cases[0].bounces).toBe(1);
    expect(bounced.cases[0].velocity[1]).toBeGreaterThan(0);
    expect(bounced.clinks).toBe(1);
    await timed(page,128);
    await key(page,'KeyR');
    const pull = await timed(page,368);
    expect(pull.reload).toMatchObject({ feed:'box_mag', contact:'spent' });
    expect(pull.reload.spentMagazine![1]).toBeLessThan(-0.15);
    expect(pull.reload.contactError).toBeLessThan(1e-5);
    const fresh = await timed(page,560);
    expect(fresh.reload).toMatchObject({ contact:'fresh', spentMagazine:null });
    expect(fresh.reload.freshMagazine![1]).toBeLessThan(-0.15);
    expect(fresh.weapon.ammo.rifle.loaded).toBe(17);
    const rack = await timed(page,544);
    expect(rack.reload).toMatchObject({ phase:'rack', contact:'action' });
    expect(rack.reload.actionTravel).toBeGreaterThan(0.1);
    expect(rack.weapon.ammo.rifle.loaded).toBe(18);
    expect((await timed(page,384)).reload.active).toBe(false);
  });

  test('Six-Shooter keeps its brass on discharge, drops three cases on the open yoke and indexes after loading', async ({ page }) => {
    await engage(page);
    await equip(page,2);
    await freeze(page);
    for (let i=1;i<=3;i++) {
      const start = await snapshot(page);
      await fire(page);
      const shot = await timed(page,48);
      expect(shot.camera).toEqual(start.camera);
      onSocket(shot.fx.bullets[0]);
      expect(shot.fx.ejected).toBe(0);
      expect(shot.fx.cases).toHaveLength(0);
      expect(shot.reload).toMatchObject({ spentCases:i, fallingCasings:[], cylinderOpen:0 });
      await timed(page,352);
    }
    await key(page,'KeyR');
    const dump = (await timed(page,256)).reload;
    expect(dump).toMatchObject({ cylinderOpen:1, dumped:3, emptyChambers:3 });
    expect(dump.fallingCasings).toHaveLength(3);
    const tumble = (await timed(page,64)).reload;
    expect(tumble.fallingCasings[0].position[1]).toBeLessThan(dump.fallingCasings[0].position[1]);
    expect(tumble.fallingCasings[0].rotation).not.toEqual(dump.fallingCasings[0].rotation);
    expect((await timed(page,48)).reload.incomingRounds).toBe(1);
    const seat = await timed(page,496);
    expect(seat.weapon.ammo.revolver.loaded).toBe(5);
    expect(seat.reload.cylinderOpen).toBe(1);
    const closing = await timed(page,592);
    expect(closing.reload.cylinderOpen).toBeGreaterThan(0);
    expect(closing.reload.cylinderOpen).toBeLessThan(1);
    expect(closing.weapon.ammo.revolver.loaded).toBe(6);
    expect((await timed(page,320)).reload).toMatchObject({ active:false, cylinderOpen:0, spentCases:0 });
  });

  test('a dry Six-Shooter recovers from a brass box, restocks, caps the reserve and resets with T', async ({ page }) => {
    await engage(page);
    await equip(page,2);
    await freeze(page);
    const start = await snapshot(page);
    // Sample long waits in chunks below the game's 100 ms frame cap. All
    // simulation ticks, drawn seats and real keyboard edges still run.
    const advance = async (steps: number) => {
      for (let i=0; i<steps; i++) await page.clock.fastForward(80);
    };
    for (let drum=0; drum<5; drum++) {
      if (drum) {
        await key(page,'KeyR');
        await advance(31);
      }
      expect((await snapshot(page)).weapon.ammo.revolver).toEqual({loaded:6,reserve:24-6*drum});
      for (let i=0; i<6; i++) {
        await key(page,'Enter');
        await advance(5);
      }
    }
    await key(page,'Enter');
    const dry = await timed(page,48);
    expect(dry.lastSound).toBe('dryClick');
    expect(dry.range.totalShots).toBe(30);
    expect(dry.weapon.ammo.revolver).toEqual({loaded:0,reserve:0});
    await expect(page.locator('.hud-feedback')).toContainText('blue pistol box');
    const walk = async () => {
      await page.keyboard.down('KeyW');
      const hit = await timed(page,224);
      await page.keyboard.up('KeyW');
      return hit;
    };
    const first = await walk();
    expect(first.lastSound).toBe('pistolPickup');
    expect(first.weapon.ammo.revolver).toEqual({loaded:0,reserve:18});
    expect(first.weapon.ammo.rifle).toEqual(start.weapon.ammo.rifle);
    expect(first.range.pistolBoxes[0].respawnTicks).toBeGreaterThan(230);
    expect(first.range.pistolBoxes[1].respawnTicks).toBe(0);
    await expect(page.locator('.hud-feedback')).toHaveText('+18 Six-Shooter reserve');
    await page.keyboard.down('KeyS');
    await timed(page,448);
    await page.keyboard.up('KeyS');
    await advance(46);
    expect((await snapshot(page)).range.pistolBoxes).toEqual(start.range.pistolBoxes);
    await jump(page,'firing-line');
    const second = await walk();
    expect(second.weapon.ammo.revolver.reserve).toBe(24);
    expect(second.range.pistolBoxes[0].respawnTicks).toBeGreaterThan(0);
    await expect(page.locator('.hud-feedback')).toHaveText('+6 Six-Shooter reserve');
    await key(page,'KeyT');
    expect((await timed(page,48)).range.pistolBoxes).toEqual(start.range.pistolBoxes);
    await page.keyboard.down('KeyS');
    await timed(page,448);
    await page.keyboard.up('KeyS');
    await key(page,'KeyR');
    expect((await timed(page,448)).weapon.ammo.revolver).toEqual({loaded:1,reserve:23});
    await key(page,'Enter');
    const fired = await timed(page,48);
    expect(fired.lastShot).toBe('gate_six');
    expect(fired.weapon.ammo.revolver).toEqual({loaded:0,reserve:23});
  });

  test('a mounted spike flies from the empty rail, embeds in a moving can, reloads and sticks in the backstop', async ({ page }) => {
    await engage(page);
    await freeze(page);
    const ready = await snapshot(page);
    expect(ready.instruments).toMatchObject({ loaded:true, needle:1, progress:0 });
    await key(page,'KeyF');
    const flight = await timed(page,80);
    const dart = flight.fx.tools[0];
    expect(flight.camera).toEqual(ready.camera);
    expect(dart).toMatchObject({ kind:'impale', phase:'flight', canId:2 });
    onSocket(dart);
    expect(distance(dart.startNdc,ready.instruments!.tip!.slice(0,2))).toBeLessThan(0.005);
    expect(flight.instruments!.loaded).toBe(false);
    expect(flight.instruments!.needle).toBeLessThan(0.1);
    expect(flight.fx.impacts).toHaveLength(0);
    await expect(score(page)).toHaveText('CANS: 0 / 5');
    await expect(page.locator('.reticle')).not.toHaveClass(/\bhit\b/);
    expect(dart.position[1]).toBeGreaterThan(dart.start[1]+(dart.end[1]-dart.start[1])*dart.age/dart.duration);
    const contact = await timed(page,240);
    expect(contact.fx.tools[0].latched).toBe(true);
    await expect(score(page)).toHaveText('CANS: 1 / 5');
    await expect(page.locator('.reticle')).toHaveClass(/\bhit\b/);
    expect(contact.fx.impacts).toContainEqual(expect.objectContaining({ kind:'impale', canId:2 }));
    const follow = await timed(page,144);
    const can = follow.range.cans[2].position;
    expect(distance(follow.fx.tools[0].position,[can.x,can.y+0.2,can.z])).toBeLessThan(0.25);
    expect(distance(follow.fx.tools[0].position,contact.fx.tools[0].position)).toBeGreaterThan(0.05);
    const feeding = await timed(page,2160);
    expect(feeding.reload).toMatchObject({ active:true, phase:'lift', contact:'harpoon' });
    expect(feeding.reload.contactError).toBeLessThan(1e-6);
    expect(feeding.instruments!.loaded).toBe(false);
    expect(feeding.instruments!.latch).toBeLessThan(-1);
    expect(feeding.instruments!.grip).not.toBeNull();
    expect(feeding.instruments!.progress).toBeGreaterThan(0.2);
    expect(feeding.instruments!.needle).toBeGreaterThan(0.55);
    const press = await timed(page,704);
    expect(press.reload).toMatchObject({ phase:'press', contact:'harpoon' });
    expect(press.instruments!.progress).toBeCloseTo(-0.018);
    const seat = await timed(page,208);
    expect(seat.lastSound).toBe('harpoonSeat');
    expect(seat.instruments).toMatchObject({ loaded:true, progress:0 });
    expect(seat.instruments!.latch).toBeCloseTo(0);
    const recovered = await timed(page,592);
    expect(recovered.instruments).toMatchObject({ loaded:true, needle:1, progress:0 });
    expect(recovered.reload.hand).toEqual(ready.reload.hand);
    expect(recovered.weapon.ammo).toEqual(ready.weapon.ammo);
    await key(page,'KeyT');
    await page.evaluate(() => window.__RANGE_DEBUG__.setLook(0.034,0.004));
    expect((await timed(page,64)).fx.tools).toHaveLength(0);
    await key(page,'KeyF');
    const wall = (await timed(page,720)).fx.tools[0];
    expect(wall).toMatchObject({ latched:true, canId:null });
    expect(wall.position[2]).toBeLessThan(-13);
    expect((await timed(page,320)).fx.tools[0].position).toEqual(wall.position);
  });

  test('switching weapons and both fitting menus cancel a hand-carried spare', async ({ page }) => {
    await engage(page);
    await freeze(page);
    const home = (await snapshot(page)).reload.hand;
    for (const keyCode of ['Digit2','KeyQ','KeyE']) {
      await key(page,'KeyF');
      for (let i=0; i<33; i++) await page.clock.fastForward(80);
      expect((await snapshot(page)).reload.contact).toBe('harpoon');
      if (keyCode === 'KeyE') await jump(page,'at-vise');
      await key(page,keyCode);
      const interrupted = await timed(page,48);
      expect(interrupted.reload.contact).toBeNull();
      if (keyCode === 'Digit2') {
        expect(interrupted.weapon.active).toBe('revolver');
        expect(interrupted.lastSound).toBe('weaponSwitch');
        await timed(page,240);
        await key(page,'Digit1');
      } else {
        expect(interrupted.overlay).toBe(keyCode === 'KeyQ' ? 'field' : 'vise');
        expect(interrupted.instruments!.grip).toBeNull();
        await key(page,keyCode);
      }
      const back = await timed(page,352);
      expect(back.weapon.active).toBe('rifle');
      expect(back.instruments!.loaded).toBe(false);
      expect(back.reload.hand).toEqual(home);
      for (let i=0; i<15; i++) await page.clock.fastForward(80);
      const ready = await snapshot(page);
      expect(ready.lastSound).not.toBe('harpoonSeat');
      expect(ready.instruments).toMatchObject({ loaded:true, needle:1, progress:0 });
    }
  });

  test('the winch plays out cable between the guide and hook, latches a can and winds back onto the spool', async ({ page }) => {
    await engage(page);
    await key(page,'KeyQ');
    await fit(page,'tow_hook');
    await key(page,'KeyQ');
    await freeze(page);
    const ready = await snapshot(page);
    expect(ready.instruments).toMatchObject({ loaded:true, reel:0, paidOut:0 });
    await key(page,'KeyF');
    const flight = await timed(page,112);
    const hook = flight.fx.tools[0];
    onSocket(hook);
    expect(hook).toMatchObject({ kind:'pull', phase:'flight', canId:2 });
    expect(flight.camera).toEqual(ready.camera);
    expect(flight.instruments!.loaded).toBe(false);
    expect(flight.instruments!.paidOut).toBeGreaterThan(0);
    const cable = flight.fx.cable!;
    expect(cable.length).toBeCloseTo(distance(cable.start,cable.end),5);
    expect(cable.length).toBeGreaterThan(1);
    const hit = await timed(page,288);
    expect(hit.fx.tools[0].phase).toBe('latched');
    expect(hit.fx.cable!.length).toBeGreaterThan(cable.length);
    const pull = await timed(page,304);
    expect(pull.fx.cable!.length).toBeLessThan(hit.fx.cable!.length-1);
    expect(pull.instruments!.reel).toBeLessThan(hit.instruments!.reel!);
    expect(pull.range.cans[2].position.z).toBeGreaterThan(hit.range.cans[2].position.z+1);
    const tug = await timed(page,416);
    expect(tug.fx.tools[0]).toMatchObject({phase:'tug',latched:true});
    expect(tug.fx.cable!.links).toBeGreaterThan(3);
    expect(tug.lastSound).toBe('hookTug');
    const strain = await timed(page,96);
    expect(distance(strain.fx.tools[0].rotation,tug.fx.tools[0].rotation)).toBeGreaterThan(0.01);
    const tear = await timed(page,176);
    expect(tear.fx.tools[0]).toMatchObject({phase:'reeling',latched:false});
    expect(tear.fx.impacts.filter(i => i.kind === 'hookRip' && i.shotId === hook.shotId)).toHaveLength(1);
    expect(tear.fx.rustFlakes).toBeGreaterThan(0);
    expect(tear.lastSound).toBe('hookRip');
    expect(tear.camera).toEqual(ready.camera);
    const back = await timed(page,848);
    const seating = await timed(page,464);
    for (const [a,b] of [[tear,back],[back,seating]]) {
      expect(b.fx.tools[0].phase).toBe('reeling');
      expect(b.fx.cable!.links).toBeLessThan(a.fx.cable!.links);
      expect(b.fx.cable!.length).toBeLessThan(a.fx.cable!.length);
      expect(b.instruments!.reel).toBeLessThan(a.instruments!.reel!);
      expect(b.instruments!.paidOut).toBeLessThan(a.instruments!.paidOut!);
      expect(b.instruments!.loaded).toBe(false);
    }
    expect(seating.fx.cable!.length).toBeLessThan(0.16);
    const docked = await timed(page,384);
    expect(docked.fx).toMatchObject({tools:[],cable:null,rustFlakes:0});
    expect(docked.instruments).toMatchObject({loaded:true,reel:0,paidOut:0});
    expect(docked.soundsPlayed).toBe(tug.soundsPlayed+1);
  });

  test('the Tow Hook rips free from wood and fixed steel and returns to the same guide', async ({ page }) => {
    await engage(page);
    await key(page,'KeyQ');
    await fit(page,'tow_hook');
    await key(page,'KeyQ');
    await freeze(page);
    for (const pitch of [-0.09,0]) {
      await page.evaluate(p => window.__RANGE_DEBUG__.setLook(0,p),pitch);
      await timed(page,64);
      await key(page,'KeyF');
      const fixed = await timed(page,784);
      const barb = fixed.fx.tools[0];
      expect(barb).toMatchObject({phase:'latched',canId:null,trayId:null});
      if (pitch) expect(barb.end[2]).toBeGreaterThan(-9);
      else expect(barb.end[2]).toBeCloseTo(-13.8645,3);
      const tug = await timed(page,368);
      expect(tug.fx.tools[0].phase).toBe('tug');
      expect(distance(tug.fx.tools[0].position,barb.position)).toBeLessThan(0.02);
      const torn = await timed(page,256);
      expect(torn.fx.rustFlakes).toBeGreaterThan(0);
      expect(torn.fx.tools[0].phase).toBe('reeling');
      expect(distance(torn.fx.tools[0].position,barb.position)).toBeGreaterThan(0.5);
      expect(torn.lastSound).toBe('hookRip');
      const wound = await timed(page,1664);
      expect(wound.fx.cable).toBeNull();
      expect(wound.instruments).toMatchObject({loaded:true,reel:0});
      expect(wound.range.knockedCount).toBe(0);
    }
  });

  test('the hook hauls a loose cartridge tray across the dirt and leaves the rounds for pickup', async ({ page }) => {
    await engage(page);
    await key(page,'KeyQ');
    await fit(page,'tow_hook');
    await key(page,'KeyQ');
    await freeze(page);
    const { range,player,weapon } = await snapshot(page);
    const tray = range.trays[2];
    await page.evaluate(({tray,eye}) => window.__RANGE_DEBUG__.setLook(
      Math.atan2(eye.x-tray.x,eye.z-tray.z),Math.atan2(tray.y-eye.y,Math.hypot(eye.x-tray.x,eye.z-tray.z))),
    {tray,eye:player.eye});
    await timed(page,64);
    await key(page,'KeyF');
    const flight = await timed(page,80);
    expect(flight.fx.tools[0]).toMatchObject({kind:'pull',phase:'flight',trayId:2,canId:null});
    expect(flight.range.trays[2]).toEqual(tray);
    const haul = await timed(page,320);
    expect(haul.fx.tools[0].phase).toBe('latched');
    expect(haul.fx.cable!.length).toBeGreaterThan(0);
    expect(haul.range.trays[2].z).toBeGreaterThan(tray.z+0.4);
    expect(haul.range.knockedCount).toBe(0);
    const settled = await timed(page,928);
    const moved = settled.range.trays[2];
    expect(Math.hypot(moved.x,moved.z)).toBeCloseTo(1.5,5);
    expect(settled.fx.tools[0].phase).toBe('reeling');
    expect(settled.fx.cable!.length).toBeLessThan(haul.fx.cable!.length);
    expect(settled.weapon.ammo.rifle).toEqual(weapon.ammo.rifle);
    await page.keyboard.down('KeyW');
    const collected = await timed(page,400);
    await page.keyboard.up('KeyW');
    expect(collected.range.pickups[2]).toBe(0);
    expect(collected.weapon.ammo.rifle.reserve).toBe(weapon.ammo.rifle.reserve+6);
    await key(page,'KeyT');
    expect((await timed(page,64)).range.trays).toEqual(range.trays);
  });

  test('the outfit stays grounded below the eye, strides with the weapon and tucks on a jump', async ({ page }) => {
    await engage(page);
    await freeze(page);
    const projection = () => page.evaluate(() => window.__RANGE_DEBUG__.getBodyProjection());
    await page.evaluate(() => window.__RANGE_DEBUG__.setLook(0,0));
    await timed(page,64);
    expect(await projection()).toEqual({});
    await page.mouse.down({button:'right'});
    expect((await timed(page,320)).adsBlend).toBe(1);
    expect(await projection()).toEqual({});
    await page.mouse.up({button:'right'});
    await page.evaluate(() => window.__RANGE_DEBUG__.setLook(0,-85*Math.PI/180));
    const still = await timed(page,448);
    const spans = await projection();
    const belt = spans['cartridge-belt'], bib = spans['work-jacket'];
    expect(belt.top).toBeGreaterThan(0.62);
    expect(belt.top).toBeLessThan(0.72);
    expect(bib.top).toBeGreaterThan(0.64);
    expect(bib.top).toBeLessThan(belt.bottom);
    expect(bib.bottom).toBeGreaterThan(0.99);
    for (const side of ['left','right']) {
      expect(spans[side+'-boot'].top).toBeLessThan(spans[side+'-shin'].top);
      expect(spans[side+'-shin'].top).toBeLessThan(spans[side+'-thigh'].top);
      expect(spans[side+'-thigh'].top).toBeLessThan(belt.top-0.08);
    }
    const [left,right] = still.body.legs;
    expect(still.body.hips[1]).toBeLessThan(still.camera.position[1]-0.4);
    expect(left.ankle[0]).toBeLessThan(0);
    expect(right.ankle[0]).toBeGreaterThan(0);
    expect(right.ankle[1]).toBeCloseTo(left.ankle[1]);
    await page.keyboard.down('KeyW');
    const walk = await timed(page,368);
    expect(walk.body.walk).toBeGreaterThan(0.6);
    expect(walk.pose.walk).toBeGreaterThan(0.6);
    expect(distance(walk.body.legs[0].knee,left.knee)).toBeGreaterThan(0.1);
    await page.keyboard.down('ShiftLeft');
    const run = await timed(page,368);
    expect(run.pose.sprint).toBeGreaterThan(0.8);
    expect(run.body.sprint).toBeGreaterThan(0.8);
    expect(run.body.lean).toBeLessThan(walk.body.lean-0.05);
    await key(page,'Space');
    expect((await timed(page,176)).body.jump).toBeGreaterThan(0.8);
    await page.keyboard.up('ShiftLeft');
    await page.keyboard.up('KeyW');
  });

  test('a single-tick command interrupts a flourish and the first legal tick still fires', async ({ page }) => {
    await engage(page);
    await freeze(page);
    await page.clock.runFor(64);
    for (const code of ['KeyR', 'KeyA', 'Enter']) {
      await page.evaluate(() => window.__RANGE_DEBUG__.triggerIdleFlourish());
      await page.clock.runFor(608);
      const peak = await snapshot(page);
      expect(peak.idle.weight).toBeGreaterThan(0.99);
      // Press and release between ticks, including a rejected full-mag reload.
      await key(page, code);
      await page.clock.runFor(16);
      if ((await snapshot(page)).tick === peak.tick) await page.clock.runFor(16);
      const accepted = await snapshot(page);
      expect(accepted.tick).toBe(peak.tick + 1);
      expect(accepted.idle.phase).toBe('cancelling');
      expect(accepted.idle.weight).toBeGreaterThan(0);
      expect(accepted.weapon.reloadTicks).toBe(0);
      expect(accepted.range.totalShots).toBe(code === 'Enter' ? 1 : 0);
      await page.clock.runFor(160);
      expect((await snapshot(page)).idle.weight).toBe(0);
    }
    expect((await snapshot(page)).range.cans[2].standing).toBe(false);
  });

  test('Ratchet jams on shot 12 and both switches preserve the jam', async ({ page }) => {
    await engage(page);
    await dock(page);
    await key(page, 'Digit1');
    await undock(page);
    expect((await snapshot(page)).weapon.plan.partIds[0]).toBe('ratchet');
    // Keep both switches within the 48-tick jam, even on software WebGL.
    await freeze(page);
    const rest = await snapshot(page);
    await page.mouse.down();
    await page.clock.runFor(640);
    await page.mouse.up();
    const jam = await snapshot(page);
    expect(jam.range.totalShots).toBe(12);
    expect(jam.lastShot).toBe('ratchetShot');
    expect(jam.weapon.jamTicks).toBeGreaterThan(0);
    expect(jam.camera).toEqual(rest.camera);
    expect(jam.fx.ejected).toBe(12);
    await expect(page.getByRole('meter',{ name:'jammed' })).toBeVisible();
    await expect(page.locator('.ammo-mark .glyph-heat')).toBeVisible();
    expect(jam.fx.bursts.some(b => b.kind === 'jam')).toBe(true);
    expect(jam.instruments!.wheel).not.toBe(rest.instruments!.wheel);
    expect(rest.instruments!.pawl).toBeLessThan(-0.4);
    expect(jam.instruments!.pawl).toBe(0);
    const [x,y,z] = jam.instruments!.tooth!;
    expect(Math.hypot(x,y)).toBeGreaterThan(0.087);
    expect(Math.hypot(x,y)).toBeLessThan(0.108);
    expect(Math.abs(z)).toBeLessThan(0.025);
    const pitch = Math.atan2(x,y)/(Math.PI/5);
    expect(Math.abs(pitch-Math.round(pitch))).toBeCloseTo(0.5,1);
    const seized = await timed(page,48);
    expect(seized.instruments!.wheel).toBe(jam.instruments!.wheel);
    expect(seized.instruments!.shudder).not.toBe(jam.instruments!.shudder);
    expect(distance(seized.instruments!.tooth!,jam.instruments!.tooth!)).toBeLessThan(1e-6);
    await key(page, 'Digit2');
    await page.clock.runFor(200);
    const drawn = await snapshot(page);
    expect(drawn.weapon).toMatchObject({ active: 'revolver', drawTicks: 0 });
    expect(drawn.weapon.jamTicks).toBeGreaterThan(0);
    await key(page, 'Digit1');
    await page.clock.runFor(48);
    const back = await snapshot(page);
    expect(back.weapon.active).toBe('rifle');
    expect(back.weapon.jamTicks).toBeGreaterThan(0);
    expect(back.weapon.jamTicks).toBe(jam.weapon.jamTicks - (back.tick - jam.tick));
  });

  test('Pile Driver locks to the bite rail and blocks inputs through the full rip', async ({ page }) => {
    await engage(page);
    await dock(page);
    await fit(page, 'pile_driver');
    await fit(page, 'barrier_clamp');
    await undock(page);
    await jump(page, 'at-bite-rail');
    await until(page, s => s.player.yaw > 0.2, 'face the center can from the rail');
    await key(page, 'KeyF');
    await until(page, s => s.weapon.clamped && s.player.brace === 1, 'jaws locked at rail height');
    const braced = await snapshot(page);
    expect(braced.camera.position[1]).toBeCloseTo(1.355,3);
    expect(braced.player.railContact!.y).toBeCloseTo(1.05,3);
    expect(braced.instruments!.needle).toBe(1);
    expect(braced.instruments!.gap).toBeCloseTo(-0.048,3);
    expect(braced.instruments!.jaw!.slice(0,2).every(n => Math.abs(n)<1)).toBe(true);
    const swivel = async (offset: number, pitch: number) => {
      const yaw = braced.player.yaw;
      await page.evaluate(([y,p]) => window.__RANGE_DEBUG__.setLook(y,p),[yaw+offset,pitch]);
      const expected = yaw+Math.max(-Math.PI/4,Math.min(Math.PI/4,offset));
      await until(page,s => Math.abs(s.player.yaw-expected)<1e-6 && Math.abs(s.player.pitch-pitch)<1e-6,
        'swivel around the planted jaws');
      const pose = await snapshot(page);
      expect(pose.player.railContact).toEqual(braced.player.railContact);
      expect(pose.camera.position).toEqual(braced.camera.position);
      const mechanism = pose.instruments!;
      expect(Math.max(...mechanism.seams!)).toBeLessThan(1e-6);
      expect(mechanism.joint!.slice(0,2).every(n => Math.abs(n)<1)).toBe(true);
      return mechanism;
    };
    const left = await swivel(0.86,braced.player.pitch);
    const right = await swivel(-0.86,braced.player.pitch);
    expect(distance(left.jointRotation!,right.jointRotation!)).toBeGreaterThan(0.6);
    const down = await swivel(0,-0.45);
    const up = await swivel(0,0.27);
    expect(down.socketPitch!-up.socketPitch!).toBeGreaterThan(0.8);
    // Realign the lowered eye with the original target.
    await page.evaluate(() => window.__RANGE_DEBUG__.setLook(Math.atan2(2,7.6),Math.atan2(-0.265,Math.hypot(2,7.6))));
    await until(page,s => s.player.pitch > -0.04 && s.player.pitch < 0,'aim from the rail');
    const pos = braced.player.position;
    await page.keyboard.down('KeyW');
    await freeze(page);
    await page.mouse.down();
    await page.mouse.up();
    await page.clock.runFor(48);
    const impact = await snapshot(page);
    expect(impact.range.knockedCount).toBe(1);
    expect(impact.lastShot).toBe('pileShot');
    expect(impact.fx.ejected).toBe(1);
    expect(impact.instruments!.engagement).toBeCloseTo(0.071,4);
    expect(impact.player.position).toEqual(pos);
    expect(impact.weapon.recoil.pitch * 180 / Math.PI).toBeGreaterThan(0.3);
    expect(impact.weapon.recoil.pitch * 180 / Math.PI).toBeLessThanOrEqual(0.5);
    await expect(page.getByTestId('tool-state')).toContainText('Clamped');
    await expect(page.locator('.ammo-card .glyph-clamp')).toBeVisible();
    await expectClearView(page);
    await capture(page, '04-barrier-clamp-pile-driver');
    await key(page, 'KeyF');
    await page.clock.runFor(48);
    const ripping = await snapshot(page);
    expect(ripping.weapon.ripTicks).toBeGreaterThan(110);
    await expect(page.getByTestId('tool-state')).toHaveText('');
    await expect(page.locator('.hud-feedback')).toHaveText('');
    const wrench = await timed(page,1104);
    expect(wrench.player.railContact).toEqual(braced.player.railContact);
    expect(wrench.camera.position[1]).toBeCloseTo(1.355,3);
    expect(wrench.instruments!.lever).toBeLessThan(braced.instruments!.lever!-0.4);
    expect(wrench.instruments!.needle).toBeLessThan(0.7);
    expect(wrench.instruments!.sparks).toBe(true);
    expect(Math.abs(wrench.pose.roll-braced.pose.roll)).toBeGreaterThan(0.04);
    await expect(page.getByTestId('tool-state')).toHaveText('');
    await expect(page.locator('.hud-feedback')).toHaveText('');
    await key(page, 'Digit2');
    await key(page, 'KeyR');
    await fire(page);
    const mid = await timed(page,48);
    expect(mid.weapon).toMatchObject({ clamped: true, active: 'rifle', reloadTicks: 0 });
    expect(mid.range.totalShots).toBe(1);
    expect(mid.player.position).toEqual(pos);
    await page.clock.resume();
    await until(page, s => !s.weapon.clamped && s.player.position.z < pos.z, 'move after release');
    await page.keyboard.up('KeyW');
    expect((await snapshot(page)).tick).toBeGreaterThanOrEqual(ripping.tick + ripping.weapon.ripTicks);
    await until(page,s => !s.player.brace && s.camera.position[1] === 1.65,'return to standing height');
  });

  test('Flame Lance renders pulses, scorches visible targets and regenerates while idle', async ({ page }) => {
    await engage(page);
    await key(page, 'KeyQ');
    await fit(page, 'flame_lance');
    await key(page, 'KeyQ');
    await jump(page, 'fan-line');
    await until(page, s => s.player.pitch < -0.09, 'stand 5.3 m from cans');
    await freeze(page);
    const idle = await snapshot(page);
    expect(idle.instruments!.pilot).toBeGreaterThan(0.7);
    expect(idle.instruments!.column).toBe(1);
    await page.keyboard.down('KeyF');
    await page.clock.runFor(160);
    const s = await snapshot(page);
    expect(s.flameActive).toBe(true);
    expect(s.weapon.fuel).toBe(18);
    expect(s.flameParticles).toBeGreaterThan(0);
    const flame = s.fx.bursts.find(b => b.kind === 'flameCone')!;
    onSocket(flame);
    expect(distance(flame.startNdc,idle.instruments!.tip!.slice(0,2))).toBeLessThan(0.005);
    expect(s.camera).toEqual(idle.camera);
    expect(s.instruments!.column).toBeCloseTo(0.9);
    expect(s.instruments!.needle).toBeCloseTo(0.9);
    expect(s.instruments!.heat).toBeGreaterThan(0.5);
    expect(s.range.cans.filter(c => c.scorch && !c.standing)).toHaveLength(3);
    await capture(page, '05-flame-lance');
    await page.keyboard.up('KeyF');
    expect(await timed(page,32)).toMatchObject({flameActive:false,lastSound:'flameOff'});
    await page.clock.resume();
    await until(page, state => state.weapon.fuel === 20 && state.instruments?.column === 1, 'regenerate both pulses');
  });

  test('Flame Lance holds one audible, unclipped jet until exhaustion, release or a weapon swap', async ({ page }) => {
    // Tap the actual sound output without changing the live path to the speakers.
    const meter = await page.evaluateHandle(() => {
      const create = AudioContext.prototype.createWaveShaper;
      let analyser: AnalyserNode;
      AudioContext.prototype.createWaveShaper = function () {
        const output = create.call(this);
        analyser = this.createAnalyser();
        analyser.fftSize = 16384;
        output.connect(analyser);
        AudioContext.prototype.createWaveShaper = create;
        return output;
      };
      const samples = new Float32Array(16384);
      return () => {
        analyser.getFloatTimeDomainData(samples);
        return Math.max(...samples, -Math.min(...samples));
      };
    });
    const peak = () => meter.evaluate(read => read());
    await engage(page);
    await key(page,'KeyQ');
    await fit(page,'flame_lance');
    await key(page,'KeyQ');
    await freeze(page);
    const ready = await snapshot(page);
    await page.keyboard.down('KeyF');
    const lit = await timed(page,96);
    expect(lit.lastSound).toBe('flamePulse');
    expect(lit.flameActive).toBe(true);
    await expect.poll(peak).toBeGreaterThan(0.05);
    expect(await peak()).toBeLessThan(1);
    const held = await timed(page,1664);
    expect(held.weapon.fuel).toBe(2);
    expect(held.soundsPlayed).toBe(ready.soundsPlayed+1);
    expect(held.flameActive).toBe(true);
    const level = await peak();
    expect(level).toBeGreaterThan(0.05);
    expect(level).toBeLessThan(1);
    const dry = await timed(page,320);
    expect(dry.weapon.fuel).toBe(0);
    expect(dry.flameActive).toBe(false);
    expect(dry.lastSound).toBe('flameOff');
    expect(dry.soundsPlayed).toBe(ready.soundsPlayed+2);
    await page.keyboard.up('KeyF');
    await timed(page,640);
    await page.keyboard.down('KeyF');
    expect((await timed(page,48)).flameActive).toBe(true);
    await key(page,'Digit2');
    expect((await timed(page,224)).flameActive).toBe(false);
    await page.keyboard.up('KeyF');
    await meter.dispose();
  });

  test('Slag Three fans Scrap Bell, Ripcord steps, Slide Pole reaches and Dock Haft kicks back', async ({ page }) => {
    await engage(page);
    await dock(page);
    await tab(page, 'revolver');
    for (const id of ['slag_three', 'scrap_bell', 'ripcord_grip']) await fit(page, id);
    await tab(page, 'spear');
    await fit(page, 'slide_pole');
    await undock(page);
    await equip(page, 2);
    await key(page, 'KeyR');
    await expect(ammo(page)).toHaveText('3 / 18');
    await jump(page, 'fan-line');
    await until(page, s => s.player.pitch < -0.09, 'line up three cans');
    await freeze(page);
    const raised = await snapshot(page);
    await page.mouse.down();
    await page.mouse.up();
    await page.clock.runFor(48);
    const blast = await snapshot(page);
    expect(blast.range.knockedCount).toBe(3);
    expect(blast.lastShot).toBe('slag_three');
    expect(blast.fx.ejected).toBe(0);
    expect(blast.fx.bullets[0].heavy).toBe(true);
    expect(blast.fx.bursts.map(b => b.kind)).toEqual(expect.arrayContaining(['slag','gap']));
    expect(blast.camera).toEqual(raised.camera);
    expect(blast.pose.pitch-raised.pose.pitch).toBeGreaterThan(0.3);
    await expect(ammo(page)).toHaveText('2 / 18');
    await capture(page, '06-revolver-scrap-bell');
    await page.clock.resume();
    await key(page, 'KeyF');
    await until(page, s => s.player.position.x >= 1.19, 'sidestep right');
    // Travel ends before the Ripcord lock. A switch pressed here can expire in the input buffer.
    await until(page, s => !s.weapon.lockTicks, 'finish Ripcord recovery');
    await equip(page, 3);
    await key(page, 'KeyT');
    await until(page, s => !s.range.knockedCount, 'reset after the fan volley');
    await jump(page, 'fan-line');
    await until(page, s => s.player.pitch < -0.09 && !s.range.knockedCount, 'aim from 5.3 m');
    await page.mouse.down();
    await until(page, s => s.weapon.heavy, 'charge Slide Pole');
    await page.mouse.up();
    await until(page, s => !s.range.cans[2].standing && !s.weapon.lockTicks, 'extended tip hits the center can');
    await dock(page);
    await fit(page, 'dock_haft');
    await undock(page);
    await jump(page, 'close-to-table');
    await page.mouse.down();
    await until(page, s => s.weapon.heavy, 'charge Dock Haft');
    await page.mouse.up();
    await until(page, s => s.player.position.z >= -5.61, 'recoil after contact or miss');
    expect((await snapshot(page)).player.position.z).toBeCloseTo(-5.6);
  });
});

test('sight previews the delayed split on the backstop and the two end cans exercise interrupt and guard break', async ({ page }) => {
  await engage(page);
  await dock(page);
  await fit(page, 'sawblade_sight');
  await fit(page, 'choke_cone');
  await tab(page, 'revolver');
  await fit(page, 'ticket_punch');
  await tab(page, 'spear');
  await fit(page, 'breaker_wedge');
  await undock(page);
  await page.evaluate(() => window.__RANGE_DEBUG__.setLook(0, 0));
  await page.mouse.down({ button: 'right' });
  await until(page, s => s.range.guides.length === 3, 'three fallback paths on the backstop');
  const [left, center, right] = (await snapshot(page)).range.guides;
  expect(center.z).toBeCloseTo(-14);
  expect(right.x - left.x).toBeCloseTo(4 * Math.tan(Math.PI / 45));
  await page.mouse.down();
  await page.mouse.up();
  await page.mouse.up({ button: 'right' });
  await until(page, s => s.range.totalShots === 1, 'fire split shot');
  expect((await snapshot(page)).range.knockedCount).toBe(0);

  await equip(page, 2);
  await page.evaluate(() => window.__RANGE_DEBUG__.setLook(Math.atan2(1.7, 8), Math.atan2(-0.56, Math.hypot(8, 1.7))));
  await page.mouse.down({ button: 'right' });
  await until(page, s => s.weapon.ads && s.weapon.effectiveRange === 45 && s.player.yaw > 0.2, 'aim at flagged can');
  await page.mouse.down();
  await page.mouse.up();
  // Keep aiming until a simulation tick has accepted the shot, even on fast machines.
  await until(page, s => s.range.totalShots === 2, 'fire Ticket Punch while aiming');
  await page.mouse.up({ button: 'right' });
  await until(page, s => s.range.cans[0].interrupted, 'interrupt the left can');
  await equip(page, 3);
  await jump(page, 'close-to-table');
  await until(page, s => s.player.pitch < -0.3, 'close to guard');
  await page.evaluate(() => window.__RANGE_DEBUG__.setLook(-Math.atan2(1.7, 1.5), Math.atan2(-0.56, Math.hypot(1.5, 1.7))));
  await until(page, s => s.player.yaw < -0.8, 'aim at shielded can');
  await page.mouse.down();
  await page.mouse.up();
  await until(page, s => s.range.totalShots === 3 && !s.weapon.lockTicks, 'light thrust blocked');
  expect((await snapshot(page)).range.cans[4]).toMatchObject({ guard: true, standing: true });
  await page.mouse.down();
  await until(page, s => s.weapon.heavy, 'charge Breaker Wedge');
  await page.mouse.up();
  await until(page, s => !s.range.cans[4].guard && !s.range.cans[4].standing, 'break guard and hit');
});

test('inspection hides the reticle and tool indicator while keeping ammunition visible', async ({ page }) => {
  await engage(page);
  await key(page, 'KeyQ');
  await fit(page, 'magnet_mag');
  await key(page, 'KeyQ');
  await expect(page.getByTestId('tool-state')).toContainText('Move to collect');
  await expect(page.locator('.tool-state .glyph-magnet')).toBeVisible();
  await expectClearView(page);
  await page.evaluate(() => window.__RANGE_DEBUG__.setInspection(0.5));
  await expect(page.locator('.reticle')).toBeHidden();
  await expect(page.getByTestId('tool-state')).toBeHidden();
  await expect(ammo(page)).toBeVisible();
  await page.evaluate(() => window.__RANGE_DEBUG__.setInspection(false));
  await expect(page.locator('.reticle')).toBeVisible();
  await expect(page.getByTestId('tool-state')).toBeVisible();
});

test('live detail changes preserve the fitted rifle, aim, ammunition and both five-can sightlines', async ({ page, baseURL }) => {
  test.setTimeout(process.env.CI ? 300_000 : 100_000);
  const url = rangeURL(baseURL!);
  url.searchParams.set('detail','2x');
  // The canvas is interactive before the first HUD finishes loading its fonts.
  // Let that request batch finish before replacing the page with the 2× build.
  await page.evaluate(() => document.fonts.ready);
  await page.goto(url.href);
  await expect(page.locator('#game-canvas')).toHaveAttribute('data-ready','true',{ timeout: 30_000 });
  expect((await snapshot(page)).detailTier).toBe('2x');
  await engage(page);
  const tiers = ['1x','2x','3x','10x'] as const;
  for (const id of ['tube_sight','sawblade_sight']) {
    if (id === 'sawblade_sight') {
      await key(page,'KeyQ');
      await fit(page,id);
      await key(page,'KeyQ');
      await until(page,s => s.locked && !s.overlay,'return from field assembly');
    }
    await page.mouse.down({ button: 'right' });
    const aim = id === 'tube_sight' ? 82/3 : 82;
    await until(page,s => s.weapon.ads && Math.abs(s.fov-aim) < 0.004,'settled ADS world projection');
    const initial = await snapshot(page);
    await until(page,s => s.tick >= initial.tick+26,'settled independent weapon projection');
    if (id === 'tube_sight') await expect(page.locator('.optic-mark')).toBeVisible();
    else await expect(page.locator('.optic-mark')).toBeHidden();
    let geometry = 0, world = 0;
    for (const tier of tiers) {
      await page.evaluate(level => window.__RANGE_DEBUG__.setDetailTier(level),tier);
      await expect.poll(() => page.evaluate(() => window.__RANGE_DEBUG__.getRenderMetrics().sampleCount))
        .toBeGreaterThan(1);
      const s = await snapshot(page);
      expect(s.detailTier).toBe(tier);
      expect(s.weapon.ads).toBe(true);
      expect(s.weapon.plan.partIds).toEqual(initial.weapon.plan.partIds);
      expect(s.weapon.ammo).toEqual(initial.weapon.ammo);
      expect(s.player.position).toEqual(initial.player.position);
      expect(s.player.yaw).toBe(initial.player.yaw);
      expect(s.player.pitch).toBe(initial.player.pitch);
      const { rays, frame } = await page.evaluate(() => ({
        rays: window.__RANGE_DEBUG__.getSightClearance(),
        frame: window.__RANGE_DEBUG__.getRenderMetrics(),
      }));
      expect(rays.map(ray => ray.id)).toEqual([0,1,2,3,4]);
      for (const ray of rays) {
        expect(Math.abs(ray.x)).toBeLessThan(1);
        expect(Math.abs(ray.y)).toBeLessThan(0.0001);
        expect(ray.clear, [tier,id,ray.id].join(' ')).toBe(true);
      }
      expect(frame.detailTier).toBe(tier);
      expect(frame.activeWeaponTriangles).toBeGreaterThan(geometry);
      expect(frame.sceneTriangles - frame.activeWeaponTriangles).toBeGreaterThan(world);
      geometry = frame.activeWeaponTriangles;
      world = frame.sceneTriangles - geometry;
      expect(frame.drawCalls).toBeGreaterThan(0);
      expect(frame.drawCalls).toBeLessThan(120);
      expect(frame.fps).toBeGreaterThan(0);
      expect(frame.p95Ms).toBeGreaterThan(0);
    }
    await page.mouse.up({ button: 'right' });
    await until(page,s => !s.weapon.ads && s.fov > 81.9,'return to hip after tier switch');
  }
  // The last pointer coordinate belongs to the field-menu button. An absolute
  // click at (640,360) would send a real mouse-look delta after re-locking.
  await page.mouse.down();
  await page.mouse.up();
  await until(page,s => !s.range.cans[2].standing,'the actual center shot still hits after switching tiers');
  expect((await snapshot(page)).range.totalShots).toBe(1);
});

test.describe('enamel at distance', () => {
  // Remove airborne dust from the pixel samples and let the world fully
  // resolve at 720p, including on machines using software WebGL.
  test.use({ reducedMotion: 'reduce', viewport: { width: 1280, height: 720 } });
  test('all five 10× stripes clear the backstop, scrap and murals at 8 m and beyond 12 m', async ({ page }) => {
    test.setTimeout(process.env.CI ? 300_000 : 120_000);
    await engage(page);
    await page.evaluate(() => window.__RANGE_DEBUG__.setDetailTier('10x'));
    await checkContrast(page, 'near');
    await page.evaluate(() => window.__RANGE_DEBUG__.setLook(0, -0.04));
    await until(page, s => Math.abs(s.player.yaw) < 0.001, 'face the lane');
    await page.keyboard.down('KeyS');
    await until(page, s => s.player.position.z >= 4.18, 'walk behind the firing line');
    await page.keyboard.up('KeyS');
    await until(page, s => !s.player.velocity.z, 'stop before sampling');
    await checkContrast(page, 'far');
  });
});

test('a stationary player breathes, inspects the rifle automatically and freezes on pause', async ({ page }) => {
  await engage(page);
  const measurements = () => page.evaluate(() => window.__RANGE_DEBUG__.getRenderMetrics());
  const before = (await snapshot(page)).tick;
  await until(page,s => s.tick > before + 45,'wait beyond the last input redraw');
  const first = await measurements();
  expect(first.sampleCount).toBeGreaterThan(1);
  expect(first.drawCalls).toBeGreaterThan(2);
  const stats = await page.evaluate(async () => {
    const gl = document.querySelector<HTMLCanvasElement>('#game-canvas')!.getContext('webgl2')!;
    const read = () => new Promise<Uint8Array>(resolve => requestAnimationFrame(() => {
      const data = new Uint8Array(1100*240*4);
      gl.readPixels(0,90,1100,240,gl.RGBA,gl.UNSIGNED_BYTE,data);
      resolve(data);
    }));
    const a = await read();
    await new Promise(resolve => setTimeout(resolve,480));
    const b = await read();
    let dust = 0, weapon = 0;
    for (let i = 0; i < a.length; i += 4) {
      const x = (i / 4) % 1100, change = Math.abs(a[i]-b[i]);
      if (x < 440 && change > 2) dust++;
      if (x > 690 && change > 16) weapon++;
    }
    return { dust, weapon };
  });
  expect(stats.dust).toBeGreaterThan(0);
  expect(stats.dust).toBeLessThan(440*240*0.1);
  expect(stats.weapon).toBeGreaterThan(500);
  await until(page, s => s.idle.phase === 'playing' && s.idle.weight > 0.1, 'automatic rifle inspection');
  expect((await snapshot(page)).range.totalShots).toBe(0);
  await page.keyboard.down('ArrowLeft');
  await until(page, s => s.idle.weight === 0 && s.player.yaw > 0, 'looking cancels inspection');
  await page.keyboard.up('ArrowLeft');
  await key(page,'KeyP');
  await expect(page.getByRole('dialog')).toBeVisible();
  const pause = await measurements();
  await page.waitForTimeout(150);
  expect(await measurements()).toEqual(pause);
});

async function flourish(page: Page) {
  await until(page, s => s.idle.phase === 'waiting', 'weapon free for inspection');
  await page.evaluate(() => window.__RANGE_DEBUG__.triggerIdleFlourish());
  await until(page, s => s.idle.phase === 'playing' && s.idle.weight > 0.45, 'flourish visible');
}

test('held weapon gestures yield to fire, reload, ADS, movement, a jump, swap and both fitting menus', async ({ page }) => {
  await engage(page);
  await flourish(page);
  await key(page, 'Enter');
  await until(page, s => s.range.totalShots === 1 && s.idle.phase !== 'playing', 'fire during inspection');
  expect((await snapshot(page)).range.cans[2].standing).toBe(false);
  await flourish(page);
  await key(page, 'KeyR');
  await until(page, s => s.weapon.reloadTicks > 0 && s.idle.weight === 0, 'reload during inspection');
  await expect(ammo(page)).toHaveText('18 / 53');
  await flourish(page);
  await page.mouse.down({ button: 'right' });
  await until(page, s => s.weapon.ads && s.idle.weight === 0, 'ADS interrupts the cant');
  await page.mouse.up({ button: 'right' });
  await flourish(page);
  await page.keyboard.down('KeyW');
  await until(page, s => !s.player.sprinting && s.idle.weight === 0 && s.lastSound === 'footstep', 'walking heel');
  await page.keyboard.down('ShiftLeft');
  await until(page, s => s.player.sprinting && s.idle.weight === 0 && s.lastSound === 'sprintStep', 'grounded sprint');
  await page.keyboard.up('KeyW');
  await page.keyboard.up('ShiftLeft');
  await flourish(page);
  await page.keyboard.down('Space');
  await until(page, s => !s.player.grounded && s.idle.phase !== 'playing', 'jump interrupts the cant');
  await page.keyboard.up('Space');
  await until(page, s => s.player.grounded && s.lastSound === 'land', 'audible landing');
  await flourish(page);
  await equip(page, 2);
  expect((await snapshot(page)).idle.weight).toBe(0);
  await flourish(page);
  const cylinder = await snapshot(page);
  expect(Math.abs(cylinder.idle.cylinderRoll)).toBeGreaterThan(0.01);
  await key(page, 'KeyQ');
  await until(page, s => s.overlay === 'field' && s.idle.weight === 0 && s.lastSound === 'uiDetent', 'field menu');
  expect((await snapshot(page)).weapon.ammo).toEqual(cylinder.weapon.ammo);
  await key(page, 'KeyQ');
  await jump(page, 'at-vise');
  await flourish(page);
  await key(page, 'KeyE');
  await until(page, s => s.docked && s.idle.weight === 0 && s.lastSound === 'benchClamp', 'vise interrupts cylinder roll');
  await undock(page);
  await equip(page, 3);
  await flourish(page);
  await until(page, s => Math.abs(s.idle.supportSlide) > 0, 'support hand re-grips the shaft');
  await page.mouse.down({ button: 'right' });
  await until(page, s => s.weapon.guarding && s.idle.supportSlide === 0, 'guard re-seats the support hand');
  await page.mouse.up({ button: 'right' });
  await page.evaluate(() => window.__RANGE_DEBUG__.setDualWield(true));
  await flourish(page);
  expect((await snapshot(page)).idle.supportSlide).toBe(0);
  await page.mouse.down();
  await until(page, s => s.weapon.heavy && s.idle.weight === 0, 'solo heft yields to a charged thrust');
  await page.mouse.up();
  await until(page, s => s.range.totalShots === 2 && !s.weapon.lockTicks, 'solo thrust recovers');
});

test.describe('OS motion preference', () => {
  test.use({ reducedMotion: 'reduce' });
  test('disables idle gestures and breathing while keeping the trigger live', async ({ page }) => {
    await engage(page);
    const initial = await snapshot(page);
    expect(initial.reducedShake).toBe(true);
    await page.evaluate(() => window.__RANGE_DEBUG__.triggerIdleFlourish());
    await until(page, s => s.tick > initial.tick + 35, 'pass the inspection peak');
    expect((await snapshot(page)).idle).toMatchObject({ weight: 0, breathX: 0, breathY: 0 });
    await key(page, 'Enter');
    await until(page, s => s.range.totalShots === 1 && s.lastShot === 'boltShot', 'live trigger without shake');
  });
});
