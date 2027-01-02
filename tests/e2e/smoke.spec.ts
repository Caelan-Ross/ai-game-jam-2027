import fs from 'node:fs';
import path from 'node:path';
import { expect, test } from '@playwright/test';
import { expectAnimationFrames, expectCanvas, monitorPage, rangeURL, restrictOrigin } from './helpers';
import { startSandbox } from './sandbox';

const harness = 'data:text/html,' + encodeURIComponent(
  '<!doctype html><title>Canvas smoke test</title><canvas width="320" height="180"></canvas>',
);

test('loads a canvas and delivers animation frames without browser errors', async ({ page, baseURL }) => {
  const target = baseURL ?? harness;
  const expectNoErrors = monitorPage(page);
  try {
    const blocked = baseURL && !process.env.SMOKE_URL?.trim()
      ? await restrictOrigin(page, new URL(target).origin) : [];
    await page.goto(target);
    await expectCanvas(page);
    await expectAnimationFrames(page.mainFrame());
    expect(blocked).toEqual([]);
  } finally {
    expectNoErrors();
  }
});

test('rejects and records deliberate third-party requests', async ({ page }) => {
  const blocked = await restrictOrigin(page, 'http://127.0.0.1');
  const url = 'https://external.invalid/guard-probe';
  const failed = await page.evaluate(url => fetch(url).then(() => false, () => true), url);
  expect(failed).toBe(true);
  expect(blocked).toEqual([url]);
});

test('the range signals startup, reports a missing texture and retries with a pending request', async ({ page, baseURL }) => {
  test.skip(!baseURL || !!process.env.SMOKE_URL?.trim(), 'Fault injection uses the local range build');
  const blocked = await restrictOrigin(page, new URL(baseURL!).origin);
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  const held = new Set<string>();
  let miss!: () => void, finish!: () => void;
  const missing = new Promise<void>(resolve => { miss = resolve; });
  const pending = new Promise<void>(resolve => { finish = resolve; });
  await page.route(/range-(color|orm)[^/]*\.webp/, async route => {
    const key = route.request().url().includes('range-color') ? 'color' : 'orm';
    if (route.request().resourceType() !== 'image' || held.has(key)) return route.fallback();
    held.add(key);
    if (key === 'color') {
      await missing;
      await route.fulfill({ status: 404, body: '' });
    } else {
      await pending;
      await route.fallback();
    }
  });
  const canvas = page.locator('#game-canvas');
  const loading = page.locator('#range-loading');
  try {
    await page.goto(rangeURL(baseURL!).href, { waitUntil: 'commit' });
    await expect.poll(() => held.size).toBe(2);
    await expect(loading).toBeVisible();
    await expect(canvas).toHaveAttribute('data-ready', 'false');
    await page.mouse.click(640, 360);
    await expect(canvas).toHaveAttribute('data-input-count', '0');
    miss();
    const alert = page.getByRole('alert');
    await expect(alert).toContainText('A texture needed for the yard failed to load.');
    await expect(alert.locator('pre')).toBeHidden();
    await alert.locator('summary').click();
    await expect(alert.locator('pre')).toContainText('Could not decode required range texture');
    await expect(loading).toBeHidden();
    await page.getByRole('button', { name: 'Try again' }).click();
  } finally {
    miss();
    finish();
  }
  await expect(canvas).toHaveAttribute('data-ready', 'true', { timeout: 30_000 });
  await expect(loading).toBeHidden();
  await expect(page.getByRole('alert')).toHaveCount(0);
  await expect(page.locator('.hud-layer')).toHaveCount(1);
  await canvas.click();
  await expect(canvas).toHaveAttribute('data-input-count', '1');
  expect(errors).toEqual([]);
  expect(blocked).toEqual([]);
});

test('extracted ZIP runs inside a sandbox under a nested path', async ({ page }, info) => {
  test.setTimeout(120_000);
  const server = await startSandbox(true);
  const expectNoErrors = monitorPage(page);
  try {
    const blocked = await restrictOrigin(page, server.origin);
    await page.goto(server.origin);
    const frame = page.frame({ url: server.url });
    if (!frame) throw new Error('Expected sandbox iframe to load the extracted index.html');
    await expectCanvas(frame);

    // Export contract: the interactive canvas declares data-ready="true" and
    // increments data-input-count from 0 when handling a click or Space.
    const canvas = frame.locator('canvas:visible[data-ready="true"]').first();
    await expect(canvas).toHaveAttribute('data-input-count', /^\d+$/, { timeout: 30_000 });
    if (await canvas.getAttribute('id') === 'game-canvas') {
      // Verify actual decodes from the nested, opaque-origin export. Sealed
      // third-party access plus data-ready ensures there's no CDN fallback.
      const assets = await frame.evaluate(() => performance.getEntriesByType('resource')
        .map(entry => new URL(entry.name).pathname)
        .filter(name => /\.(hdr|jpg|webp)$/.test(name)));
      expect(assets.every(name => name.startsWith('/nested/game/assets/'))).toBe(true);
      expect(assets.filter(a => /kloofendal_48d_partly_cloudy_puresky_1k-.*\.hdr$/.test(a))).toHaveLength(1);
      for (const prefix of ['diff_1k','nor_gl_1k','rough_1k']) {
        expect(assets.filter(a => a.includes('/' + prefix + '-'))).toHaveLength(2);
      }
      for (const name of ['range-color','range-normal','range-orm','yard-dust']) {
        expect(assets.filter(a => a.includes('/' + name + '-'))).toHaveLength(1);
      }
    }
    const before = Number(await canvas.getAttribute('data-input-count'));
    await canvas.click();
    await page.keyboard.press('Space');
    await expect.poll(async () => Number(await canvas.getAttribute('data-input-count'))).toBeGreaterThan(before);
    const perf = await expectAnimationFrames(frame);
    fs.mkdirSync(info.project.outputDir, { recursive: true });
    fs.writeFileSync(path.resolve(info.project.outputDir, '..', 'perf.json'), JSON.stringify(perf));
    expect(blocked).toEqual([]);
  } finally {
    expectNoErrors();
    await server.close();
  }
});
