import { expect, type Frame, type Page } from '@playwright/test';

export function rangeURL(baseURL: string) {
  const url = new URL(baseURL);
  url.searchParams.set('dev', '1');
  url.searchParams.set('space', 'range');
  return url;
}

/** Attach before navigation so errors in the first script or stylesheet are included. */
export function monitorPage(page: Page) {
  const errors: string[] = [];
  page.on('console', message => {
    if (message.type() === 'error') errors.push(`console.error: ${message.text()}`);
  });
  page.on('pageerror', error => errors.push(error.stack ?? error.message));
  page.on('requestfailed', request => {
    errors.push(`${request.method()} ${request.url()} ${request.failure()?.errorText}`);
  });
  page.on('response', response => {
    if (response.status() >= 400) errors.push(`HTTP ${response.status()} ${response.url()}`);
  });
  return () => expect.soft(errors, 'Browser and request errors').toEqual([]);
}

export async function restrictOrigin(page: Page, origin: string) {
  const blocked: string[] = [];
  await page.route('**/*', route => {
    const url = route.request().url();
    if (new URL(url).origin === origin) return route.continue();
    blocked.push(url);
    return route.abort('blockedbyclient');
  });
  await page.routeWebSocket('**/*', socket => {
    blocked.push(socket.url());
    return socket.close();
  });
  return blocked;
}

export async function expectCanvas(frame: Page | Frame) {
  await expect.poll(
    () => frame.locator('canvas:visible').evaluateAll(canvases =>
      canvases.some(canvas =>
        canvas instanceof HTMLCanvasElement && canvas.width > 0 && canvas.height > 0,
      ),
    ),
    { message: 'Expected a visible canvas with non-zero dimensions', timeout: 10_000 },
  ).toBe(true);
}

/** Sample browser delivery inside the tested document, including long frames. */
export async function expectAnimationFrames(frame: Frame) {
  const intervals = await frame.evaluate(() => new Promise<number[]>((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error('Animation frames stalled')), 10_000);
    const samples: number[] = [];
    requestAnimationFrame(function start(previous) {
      requestAnimationFrame(now => {
        samples.push(now - previous);
        if (samples.length < 90) return start(now);
        clearTimeout(timeout);
        resolve(samples);
      });
    });
  }));
  const fps = intervals.length * 1000 / intervals.reduce((a, b) => a + b);
  const sorted = [...intervals].sort((a, b) => a - b);
  const p95Ms = sorted[Math.ceil(intervals.length * 0.95) - 1];
  expect(Number.isFinite(fps)).toBe(true);
  expect(fps).toBeGreaterThan(0);
  expect(p95Ms).toBeGreaterThan(0);
  console.info(`Browser animation frames: ${fps.toFixed(1)} FPS, p95 ${p95Ms.toFixed(2)} ms`);
  return { fps, p95Ms, intervals };
}
