import { expect, type Page } from '@playwright/test';

/** Attach before navigation so errors in the first script or stylesheet are included. */
export function monitorPage(page: Page, target: string) {
  const errors: string[] = [];
  const origin = new URL(target).origin;
  const isLocal = (url: string) => {
    const requestOrigin = new URL(url).origin;
    return requestOrigin === origin || requestOrigin === new URL(page.url()).origin;
  };

  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(`console.error: ${message.text()}`);
  });
  page.on('pageerror', (error) => errors.push(error.stack ?? error.message));
  page.on('requestfailed', (request) => {
    if (isLocal(request.url())) {
      errors.push(`${request.method()} ${request.url()} ${request.failure()?.errorText}`);
    }
  });
  // HTTP errors still complete successfully at the transport layer.
  page.on('response', (response) => {
    if (response.status() >= 400 && isLocal(response.url())) {
      errors.push(`HTTP ${response.status()} ${response.url()}`);
    }
  });

  return () => expect.soft(errors, 'Browser and local request errors').toEqual([]);
}

export async function expectCanvas(page: Page) {
  // Ignore hidden buffers and wait for both CSS layout and backing-store allocation.
  await expect.poll(
    () => page.locator('canvas:visible').evaluateAll((canvases) =>
      canvases.some((canvas) =>
        canvas instanceof HTMLCanvasElement && canvas.width > 0 && canvas.height > 0,
      ),
    ),
    { message: 'Expected a visible canvas with non-zero dimensions', timeout: 10_000 },
  ).toBe(true);
}

/** Measure browser frame delivery independently of any particular renderer. */
export async function expectAnimationFrames(page: Page) {
  const fps = await page.evaluate(() => new Promise<number>((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error('Animation frames stalled')), 5_000);
    requestAnimationFrame((start) => {
      let intervals = 0;
      function sample(now: number) {
        if (++intervals < 12) {
          requestAnimationFrame(sample);
          return;
        }
        clearTimeout(timeout);
        resolve((intervals * 1000) / (now - start));
      }
      requestAnimationFrame(sample);
    });
  }));
  expect(Number.isFinite(fps)).toBe(true);
  expect(fps, 'Browser frame rate (FPS)').toBeGreaterThan(0);
  return fps;
}
