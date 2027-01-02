import { expect, test as base, type Page } from '@playwright/test';
import { monitorPage, restrictOrigin } from './helpers';

const test = base.extend<{ gameURL: URL }>({
  gameURL: async ({ page, baseURL }, use) => {
    if (!baseURL) throw new Error('Build the game before testing space selection');
    const url = new URL(baseURL);
    url.searchParams.delete('dev');
    url.searchParams.delete('space');
    const verify = monitorPage(page);
    const blocked = await restrictOrigin(page, url.origin);
    try {
      await use(url);
    } finally {
      expect.soft(blocked).toEqual([]);
      verify();
    }
  },
});

async function expectSpace(page: Page, space: 'demo' | 'range' | 'annex') {
  await expect(page.locator(`canvas[data-space="${space}"][data-ready="true"]`))
    .toBeVisible({ timeout: 30_000 });
  await expect(page.locator('#game-canvas')).toHaveCount(1);
  await expect(page.locator('.fight-captions')).toHaveCount(space === 'demo' ? 0 : 1);
  await expect(page.locator('.hud-layer')).toHaveCount(space === 'demo' ? 0 : 1);
  if (space === 'demo') {
    expect(await page.evaluate(() => typeof window.__RANGE_DEBUG__)).toBe('undefined');
    await expect(page.getByTestId('annex-ai-status')).toHaveCount(0);
  }
}

for (const path of ['/', '/?space=annex']) {
  test(`${path} opens on the main menu without admin UI or developer code and enters play`, async ({ page, gameURL }) => {
    if (path !== '/') gameURL.searchParams.set('space', 'annex');
    const chunks: string[] = [];
    page.on('request', request => {
      if (/devSpaces[^/]*\.[cm]?[jt]s$/i.test(new URL(request.url()).pathname)) chunks.push(request.url());
    });
    await page.goto(gameURL.href);
    const controls = page.locator('[data-admin-toggle], [data-admin-menu], [data-teleport], [data-admin-action]');
    await expectSpace(page, 'demo');
    await expect(controls).toHaveCount(0);
    const menu = page.getByTestId('main-menu');
    const play = page.getByTestId('main-menu-play');
    await expect(menu).toBeVisible();
    await expect(play).toBeVisible();
    await expect(page.locator('#game-canvas')).toHaveAttribute('data-screen', 'menu');
    await page.locator('canvas').focus();
    for (const key of ['F9', 'Backquote', 'KeyG', 'KeyN', 'KeyI']) {
      await page.keyboard.press(key);
      await page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => resolve())));
      await expectSpace(page, 'demo');
      await expect(controls).toHaveCount(0);
      await expect(page.getByRole('dialog')).toHaveCount(0);
    }
    await play.click();
    await expect(menu).toBeHidden();
    await expect(page.locator('#game-canvas')).toHaveAttribute('data-screen', 'play');
    await expect(page.getByTestId('demo-play-hud')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('demo-return-menu')).toBeVisible();
    await page.getByTestId('demo-return-menu').click();
    await expect(menu).toBeVisible();
    await expect(page.locator('#game-canvas')).toHaveAttribute('data-screen', 'menu');
    expect(chunks).toEqual([]);
  });
}

test('admin shortcuts, teleport round trip and annex AI controls', async ({ page, gameURL }) => {
  test.setTimeout(90_000);
  gameURL.searchParams.set('dev', '1');
  await page.goto(gameURL.href);
  await expectSpace(page, 'demo');
  const loaded = () => page.evaluate(() => performance.getEntriesByType('resource')
    .some(entry => /devSpaces[^/]*\.[cm]?[jt]s$/i.test(new URL(entry.name).pathname)));
  const toggle = page.locator('[data-admin-toggle]');
  const menu = page.locator('[data-admin-menu]');
  await expect(toggle).toBeVisible();
  await expect(menu).toBeHidden();
  await page.keyboard.press('F9');
  await expect(menu).toBeVisible();
  await page.keyboard.press('Backquote');
  await expect(menu).toBeHidden();

  async function teleport(space: 'range' | 'annex' | 'demo') {
    await toggle.click();
    await expect(menu).toBeVisible();
    await menu.locator(`[data-teleport="${space}"]`).click();
    await expect(menu).toBeHidden({ timeout: 30_000 });
    await expectSpace(page, space);
    await expect(toggle).toHaveCount(1);
  }

  expect(await loaded()).toBe(false);
  await teleport('range');
  expect(await loaded()).toBe(true);
  await expect(page.getByTestId('cans-counter')).toContainText('CANS');
  await teleport('annex');
  const badge = page.getByTestId('annex-ai-status');
  await expect(badge).toBeVisible();
  await expect(badge).toHaveText(/AI(?: ON)?$/);
  await page.keyboard.press('KeyI');
  await expect(badge).toContainText('AI OFF');
  await page.keyboard.press('KeyI');
  await expect(badge).toHaveText(/AI(?: ON)?$/);
  await toggle.click();
  await menu.locator('[data-admin-action="ai"]').click();
  await expect(badge).toContainText('AI OFF');
  if (await menu.isVisible()) await page.keyboard.press('F9');
  await expect(menu).toBeHidden();

  await teleport('demo');
  // A range key listener left behind by teardown must not revive the annex.
  await page.keyboard.press('KeyG');
  await page.keyboard.press('KeyN');
  await page.keyboard.press('KeyI');
  await expectSpace(page, 'demo');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.keyboard.press('F9');
  await expect(menu).toBeVisible();
  await page.keyboard.press('F9');
  await expect(menu).toBeHidden();
});

test('direct annex entry suspends input and restores locked aim after using admin tools', async ({ page, gameURL }) => {
  gameURL.search = '?dev=true&space=annex';
  await page.goto(gameURL.href);
  await expectSpace(page, 'annex');
  const state = () => page.evaluate(() => window.__RANGE_DEBUG__.getSnapshot());
  const locked = () => page.evaluate(() => document.pointerLockElement?.id === 'game-canvas');
  await page.locator('#game-canvas').click();
  await expect.poll(locked).toBe(true);
  await page.keyboard.press('F9');
  await expect.poll(locked).toBe(false);
  const paused = await state();
  expect(paused).toMatchObject({ overlay: 'admin', paused: true });
  await page.keyboard.press('KeyI');
  await expect(page.locator('[data-admin-action=ai]')).toHaveAttribute('aria-pressed', 'false');
  await page.locator('[data-admin-action=invulnerable]').click();
  await page.locator('[data-admin-action=drops]').click();
  expect((await state()).annex?.settings).toEqual({ mode:'passive', liveDamage:true, guaranteed:true });
  expect((await state()).tick).toBe(paused.tick);
  await page.keyboard.press('Backquote');
  await expect.poll(locked).toBe(true);
  await expect(page.getByTestId('annex-ai-status')).toContainText('AI OFF');
  await page.keyboard.press('F9');
  await page.locator('[data-admin-action=console]').click();
  await expect(page.getByRole('dialog')).toContainText('Combat Annex');
  await page.keyboard.press('KeyN');
  await expect.poll(locked).toBe(true);
  expect((await state()).range.totalShots).toBe(0);
  await page.keyboard.press('KeyG');
  await expectSpace(page, 'range');
  await page.keyboard.press('F9');
  await page.locator('[data-admin-action=auto-reset]').click();
  await page.locator('[data-admin-action=at-vise]').click();
  await expect.poll(locked).toBe(true);
  expect(await state()).toMatchObject({ nearVise:true, range:{ autoResetEnabled:false, totalShots:0 } });
});
