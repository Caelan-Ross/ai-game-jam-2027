import { expect, test as base, type Page } from '@playwright/test';
import { monitorPage } from './helpers';
import { startSandbox } from './sandbox';

const test = base.extend({
  page: async ({ page }, use) => {
    const expectNoErrors = monitorPage(page);
    await use(page);
    expectNoErrors();
  },
});

let server: Awaited<ReturnType<typeof startSandbox>>;
test.beforeAll(async () => { server = await startSandbox(false); });
test.afterAll(async () => { await server?.close(); });

async function load(page: Page) {
  await page.goto(server.url);
  const canvas = page.locator('canvas');
  await expect(canvas).toHaveAttribute('data-ready', 'true');
  return canvas;
}

test('SaveStorage retains data in memory when localStorage is denied', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', {
      get() { throw new DOMException('Storage denied', 'SecurityError'); },
    });
  });
  await load(page);
  const result = await page.evaluate(() => window.exerciseStorage());
  expect(result).toEqual({ persisted: false, loaded: 'value', removed: null });
});

test('keyboard input still works when Gamepad polling is denied', async ({ page }) => {
  await page.addInitScript(() => {
    navigator.getGamepads = () => {
      document.body.dataset.denied = 'true';
      throw new DOMException('Gamepad denied', 'SecurityError');
    };
  });
  const canvas = await load(page);
  await page.keyboard.press('Space');
  await expect(page.locator('body')).toHaveAttribute('data-denied', 'true');
  await expect(canvas).toHaveAttribute('data-input-count', '1');
});

test('blur clears held input and visibility pauses and resumes fixed updates', async ({ page }) => {
  const canvas = await load(page);
  await page.keyboard.down('Space');
  await expect(canvas).toHaveAttribute('data-key', 'true');
  const frozen = await page.evaluate(() => {
    window.dispatchEvent(new Event('blur'));
    Object.defineProperty(document, 'hidden', { configurable: true, value: true });
    document.dispatchEvent(new Event('visibilitychange'));
    return document.querySelector('canvas')!.dataset.ticks!;
  });
  await expect(canvas).toHaveAttribute('data-key', 'false');
  await expect(canvas).toHaveAttribute('data-paused', 'true');
  await page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
  await expect(canvas).toHaveAttribute('data-ticks', frozen);
  await page.keyboard.up('Space');
  await page.evaluate(() => {
    Reflect.deleteProperty(document, 'hidden');
    document.dispatchEvent(new Event('visibilitychange'));
    window.dispatchEvent(new Event('focus'));
  });
  await expect(canvas).toHaveAttribute('data-paused', 'false');
  await expect.poll(async () => Number(await canvas.getAttribute('data-ticks'))).toBeGreaterThan(Number(frozen));
  await page.keyboard.press('Space');
  await expect(canvas).toHaveAttribute('data-input-count', '2');
});

test.describe('high DPI', () => {
  test.use({ deviceScaleFactor: 2 });
  test('resizing keeps canvas CSS and backing store in sync', async ({ page }) => {
    const canvas = await load(page);
    for (const [width, height] of [[800, 450], [413, 736]]) {
      await page.setViewportSize({ width, height });
      await expect.poll(() => canvas.evaluate((element: HTMLCanvasElement) =>
        [devicePixelRatio, element.clientWidth, element.clientHeight, element.width, element.height],
      )).toEqual([2, width, height, width * 2, height * 2]);
    }
  });
});

test('AssetLoader reports partial progress while a response is delayed', async ({ page }) => {
  const canvas = await load(page);
  let release!: () => void;
  const throttle = new Promise<void>(resolve => { release = resolve; });
  await page.route('**/first.txt', route => route.fulfill({ body: 'A' }));
  await page.route('**/second.txt', async route => {
    await throttle;
    await route.fulfill({ body: 'B' });
  });
  const loaded = page.evaluate(() => window.exerciseAssets());
  try {
    await expect(canvas).toHaveAttribute('data-progress', '0.5');
  } finally {
    release();
  }
  expect(await loaded).toEqual(['A', 'B']);
  await expect(canvas).toHaveAttribute('data-progress', '1');
});

test('already-loaded content remains interactive offline', async ({ page, context }) => {
  const canvas = await load(page);
  await context.setOffline(true);
  await expect.poll(() => page.evaluate(() => navigator.onLine)).toBe(false);
  await canvas.click();
  await page.keyboard.press('Space');
  await expect(canvas).toHaveAttribute('data-input-count', '2');
});
