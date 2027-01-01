import { expect, test as base, type Page } from '@playwright/test';
import type { GameApp } from '../../src/app/GameApp';
import type { Preset } from '../../src/sim';
import { monitorPage, restrictOrigin } from './helpers';

type State = ReturnType<GameApp['debug']['getSnapshot']>;
const test = base.extend<{ captureImpact: boolean }>({
  captureImpact: [false, { option: true }],
  page: async ({ page, baseURL, captureImpact }, use) => {
    const verify = monitorPage(page);
    if (!baseURL) throw new Error('Build the shooting range before running browser tests');
    const blocked = await restrictOrigin(page, new URL(baseURL).origin);
    try {
      if (captureImpact) await page.clock.install();
      await page.goto(baseURL);
      await expect(page.locator('#game-canvas')).toHaveAttribute('data-ready', 'true', { timeout: 15_000 });
      await use(page);
    } finally {
      expect.soft(blocked).toEqual([]);
      verify();
    }
  },
});
test.setTimeout(60_000);

const snapshot = (page: Page) => page.evaluate(() => window.__RANGE_DEBUG__.getSnapshot());
const key = (page: Page, code: string) => page.keyboard.press(code);
const jump = (page: Page, preset: Preset) => page.evaluate(p => window.__RANGE_DEBUG__.jumpToState(p), preset);
const fire = (page: Page) => page.mouse.click(640, 360);
const ammo = (page: Page) => page.getByTestId('ammo-counter');
const score = (page: Page) => page.getByTestId('cans-counter');
const capture = (page: Page, name: string) => page.screenshot({ path: 'test-results/range-audit/' + name + '.png' });

async function until(page: Page, predicate: (s: State) => boolean, message: string) {
  await expect.poll(async () => predicate(await snapshot(page)), {
    intervals: [15, 25, 40], timeout: 12_000, message,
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

test('first click spends nothing and the next bolt hits only can 2', async ({ page }) => {
  await engage(page);
  await expect(ammo(page)).toHaveText('18 / 54');
  expect((await snapshot(page)).range.totalShots).toBe(0);
  await fire(page);
  await expect(score(page)).toHaveText('CANS: 1 / 5');
  await expect(ammo(page)).toHaveText('17 / 54');
  const s = await snapshot(page);
  expect(s.range.cans.map(c => c.standing)).toEqual([true, true, false, true, true]);
  expect(s.range.totalShots).toBe(1);
});

test('reload seats one missing round and switching cancels a second reload without losing ammo', async ({ page }) => {
  await engage(page);
  await fire(page);
  await expect(ammo(page)).toHaveText('17 / 54');
  await key(page, 'KeyR');
  await until(page, s => s.weapon.reloadTicks > 0, 'reload begins');
  await expect(ammo(page)).toHaveText('18 / 53');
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
    // Hold the rendered impact frame long enough to capture the five separate tracers.
    await page.clock.pauseAt(new Date(await page.evaluate(() => Date.now()) + 1000));
    await fire(page);
    await page.clock.runFor(48);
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
  await expect(page.getByRole('dialog')).toContainText('Field quick-swap');
  for (const n of [1, 2]) {
    const group = page.locator(`[data-socket="${n}"]`);
    await expect(group).toContainText('AT VISE ONLY');
    await expect(group.locator('button:disabled')).toHaveCount(2);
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

test('Ratchet jams on shot 12 and both switches preserve the jam', async ({ page }) => {
  await engage(page);
  await dock(page);
  await key(page, 'Digit1');
  await undock(page);
  expect((await snapshot(page)).weapon.plan.partIds[0]).toBe('ratchet');
  await page.mouse.down();
  await until(page, s => s.weapon.jamTicks > 0 && s.range.totalShots === 12, 'jam on shot 12');
  await page.mouse.up();
  await key(page, 'Digit2');
  await until(page, s => s.weapon.active === 'revolver' && s.weapon.jamTicks > 0 && !s.weapon.drawTicks,
    'draw revolver during jam');
  await key(page, 'Digit1');
  await until(page, s => s.weapon.active === 'rifle' && s.weapon.jamTicks > 0, 'jam persists on switch back');
});

test('Gate Six reload can be interrupted after one seat and a close spear strike knocks down a can', async ({ page }) => {
  await engage(page);
  await equip(page, 2);
  await fire(page);
  await until(page, s => s.weapon.ammo.revolver.loaded === 5 && !s.weapon.cycleTicks, 'first shot cycles');
  await fire(page);
  await expect(ammo(page)).toHaveText('4 / 24');
  await key(page, 'KeyR');
  await until(page, s => s.weapon.ammo.revolver.loaded === 5 && s.weapon.reloadTicks > 0, 'one round seated');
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

test('sprint, strafe, jump, land, collide with table, climb 25° and reject 55°', async ({ page }) => {
  await engage(page);
  const kb = page.keyboard;
  await kb.down('ShiftLeft');
  await kb.down('KeyA');
  await until(page, s => s.player.sprinting && s.player.position.x < -0.35, 'sprint left');
  await kb.up('KeyA');
  await kb.up('ShiftLeft');
  await kb.down('KeyS');
  await until(page, s => s.player.position.z > 0.3, 'reverse');
  await kb.up('KeyS');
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
  await page.keyboard.down('ArrowLeft');
  await until(page, s => s.player.yaw > 0.02, 'arrow look');
  await page.keyboard.up('ArrowLeft');
  await page.mouse.up({ button: 'right' });
  await page.evaluate(() => window.__RANGE_DEBUG__.setLook(0, -0.07));
  await until(page, s => s.player.yaw === 0 && s.fov > 70, 'return to hip');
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
  await until(page, s => s.weapon.guarding, 'guard');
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
