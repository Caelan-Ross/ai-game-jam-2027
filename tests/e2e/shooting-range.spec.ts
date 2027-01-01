import { expect, test as base, type Page } from '@playwright/test';
import type { GameApp } from '../../src/app/GameApp';
import { listParts, type Preset, type WeaponId } from '../../src/sim';
import { monitorPage, restrictOrigin } from './helpers';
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

test('HUD and menus scale from 720p to 1440p without clipping or collisions', async ({ page }) => {
  const measurements: number[][] = [];
  await engage(page);
  await expect(page.locator('.lock-hint')).toBeHidden();
  async function checkLayout(selector: string) {
    const problems = await page.locator(selector).evaluateAll(nodes => {
      const visible = nodes.filter(node => node.getClientRects().length);
      const issues: string[] = [];
      for (const [i, el] of visible.entries()) {
        const a = el.getBoundingClientRect();
        if (a.left < 0 || a.top < 0 || a.right > innerWidth || a.bottom > innerHeight
          || el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 1) {
          issues.push(el.className + ' clipped');
        }
        for (const other of visible.slice(i + 1)) {
          const b = other.getBoundingClientRect();
          if (a.right > b.left && a.left < b.right && a.bottom > b.top && a.top < b.bottom) {
            issues.push(el.className + ' overlaps ' + other.className);
          }
        }
      }
      return issues;
    });
    expect(problems).toEqual([]);
  }
  await page.evaluate(() => document.fonts.ready);
  for (const [width, height] of [[1280, 720], [2560, 1440], [1920, 1080], [1024, 768]]) {
    await page.setViewportSize({ width, height });
    await expect.poll(() => page.evaluate(() => window.__RANGE_DEBUG__.getCanvasMetrics().width)).toBe(width);
    await jump(page, 'firing-line');
    await expect(page.getByTestId('vise-prompt')).toBeHidden();
    await checkLayout('.hud-top,.hud-controls,.hud-bottom-left,.hud-bottom-right,.lock-hint,.reticle');
    const sizes = await page.locator('.hud-top,.hud-controls,.hud-bottom-left,.hud-bottom-right,.ammo-count,.part-chip:first-child')
      .evaluateAll(nodes => nodes.map(n => n.getBoundingClientRect().height));
    if (height === 720 || height === 1440) await capture(page, 'wave2-' + height + 'p');
    await jump(page, 'at-vise');
    await expect(page.getByTestId('vise-prompt')).toBeVisible();
    await checkLayout('.hud-top,.hud-controls,.lock-hint');
    for (const code of ['KeyE', 'KeyQ', 'KeyP']) {
      await key(page, code);
      const panel = page.getByRole('dialog');
      await expect(panel).toBeVisible();
      await checkLayout('.overlay-panel');
      await checkLayout('.overlay-title,.overlay-subtitle,.kit-tabs,.swap-group,.overlay-actions');
      await checkLayout('.overlay-panel button');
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
  expect(s.range.totalShots).toBe(1);
  expect(s.lastShot).toBe('boltShot');
  expect(s.lastSound).toBe('canHit');
});

test('a bolt rings against the steel backstop and stays dry in the sand', async ({ page }) => {
  await engage(page);
  for (const [pitch, cue] of [[0, 'metalHit'], [-0.9, 'boltShot']] as const) {
    await page.evaluate(pitch => window.__RANGE_DEBUG__.setLook(0, pitch), pitch);
    await until(page, s => !s.weapon.cycleTicks && Math.abs(s.player.pitch - pitch) < 0.001, 'settle on the surface');
    const shots = (await snapshot(page)).range.totalShots;
    await key(page, 'Enter');
    await until(page, s => s.range.totalShots > shots, 'fire into the surface');
    const s = await snapshot(page);
    expect(s.lastSound).toBe(cue);
    expect(s.lastShot).toBe('boltShot');
    expect(s.range.knockedCount).toBe(0);
  }
});

test('reload seats one missing round and switching cancels a second reload without losing ammo', async ({ page }) => {
  await engage(page);
  await fire(page);
  await expect(ammo(page)).toHaveText('17 / 54');
  await key(page, 'KeyR');
  await until(page, s => s.weapon.reloadTicks > 0 && s.lastSound === 'reloadStart', 'reload begins with eject');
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
  test.setTimeout(120_000);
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

test.describe('attachment impact frames', () => {
  test.use({ captureImpact: true });
  async function freeze(page: Page) {
    await page.clock.pauseAt(new Date(await page.evaluate(() => Date.now()) + 500));
  }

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
    await page.mouse.down();
    await page.clock.runFor(640);
    await page.mouse.up();
    const jam = await snapshot(page);
    expect(jam.range.totalShots).toBe(12);
    expect(jam.lastShot).toBe('ratchetShot');
    expect(jam.weapon.jamTicks).toBeGreaterThan(0);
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
    await until(page, s => s.weapon.clamped, 'jaws locked');
    const pos = (await snapshot(page)).player.position;
    await page.keyboard.down('KeyW');
    await freeze(page);
    await page.mouse.down();
    await page.mouse.up();
    await page.clock.runFor(48);
    const impact = await snapshot(page);
    expect(impact.range.knockedCount).toBe(1);
    expect(impact.lastShot).toBe('pileShot');
    expect(impact.player.position).toEqual(pos);
    expect(impact.weapon.recoil.pitch * 180 / Math.PI).toBeGreaterThan(0.3);
    expect(impact.weapon.recoil.pitch * 180 / Math.PI).toBeLessThanOrEqual(0.5);
    await expect(page.getByTestId('tool-state')).toContainText('Clamped');
    await capture(page, '04-barrier-clamp-pile-driver');
    await key(page, 'KeyF');
    await page.clock.runFor(48);
    const ripping = await snapshot(page);
    expect(ripping.weapon.ripTicks).toBeGreaterThan(110);
    await page.clock.resume();
    await until(page, s => s.weapon.ripTicks < 75, 'halfway out');
    await key(page, 'Digit2');
    await key(page, 'KeyR');
    await fire(page);
    const mid = await snapshot(page);
    expect(mid.weapon).toMatchObject({ clamped: true, active: 'rifle', reloadTicks: 0 });
    expect(mid.range.totalShots).toBe(1);
    expect(mid.player.position).toEqual(pos);
    await until(page, s => !s.weapon.clamped && s.player.position.z < pos.z, 'move after release');
    await page.keyboard.up('KeyW');
    expect((await snapshot(page)).tick).toBeGreaterThanOrEqual(ripping.tick + ripping.weapon.ripTicks);
  });

  test('Flame Lance renders pulses, scorches visible targets and regenerates while idle', async ({ page }) => {
    await engage(page);
    await key(page, 'KeyQ');
    await fit(page, 'flame_lance');
    await key(page, 'KeyQ');
    await jump(page, 'fan-line');
    await until(page, s => s.player.pitch < -0.09, 'stand 5.3 m from cans');
    await freeze(page);
    await page.keyboard.down('KeyF');
    await page.clock.runFor(160);
    const s = await snapshot(page);
    expect(s.weapon.fuel).toBe(18);
    expect(s.flameParticles).toBeGreaterThan(0);
    expect(s.range.cans.filter(c => c.scorch && !c.standing)).toHaveLength(3);
    await capture(page, '05-flame-lance');
    await page.keyboard.up('KeyF');
    await page.clock.resume();
    await until(page, state => state.weapon.fuel === 20, 'regenerate both pulses');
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
    await page.mouse.down();
    await page.mouse.up();
    await page.clock.runFor(48);
    expect((await snapshot(page)).range.knockedCount).toBe(3);
    expect((await snapshot(page)).lastShot).toBe('slag_three');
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

test('inspection clears center labels off the receiver and restores them at the hip', async ({ page }) => {
  await engage(page);
  await key(page, 'KeyQ');
  await fit(page, 'magnet_mag');
  await key(page, 'KeyQ');
  await expect(page.getByTestId('tool-state')).toContainText('Move to collect');
  await page.evaluate(() => window.__RANGE_DEBUG__.setInspection(0.5));
  await expect(page.locator('.reticle')).toBeHidden();
  await expect(page.getByTestId('tool-state')).toBeHidden();
  await expect(ammo(page)).toBeVisible();
  await page.evaluate(() => window.__RANGE_DEBUG__.setInspection(false));
  await expect(page.locator('.reticle')).toBeVisible();
  await expect(page.getByTestId('tool-state')).toBeVisible();
});

test('live detail changes preserve the fitted rifle, aim, ammunition and both five-can sightlines', async ({ page, baseURL }) => {
  test.setTimeout(100_000);
  const url = new URL(baseURL!);
  url.searchParams.set('detail','2x');
  await page.goto(url.href);
  await expect(page.locator('#game-canvas')).toHaveAttribute('data-ready','true',{ timeout: 15_000 });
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
    test.setTimeout(120_000);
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
  await page.keyboard.down('ShiftLeft');
  await page.keyboard.down('KeyW');
  await until(page, s => s.player.sprinting && s.idle.weight === 0 && s.lastSound === 'footstep', 'grounded sprint');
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
