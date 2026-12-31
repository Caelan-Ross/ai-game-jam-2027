import { test } from '@playwright/test';
import { expectAnimationFrames, expectCanvas, monitorPage } from './helpers';

const harness = 'data:text/html,' + encodeURIComponent(
  '<!doctype html><title>Canvas smoke test</title><canvas width="320" height="180"></canvas>',
);

test('loads a canvas and delivers animation frames without browser errors', async ({ page, baseURL }) => {
  const target = baseURL ?? harness;
  const source = !baseURL ? 'in-memory harness' : process.env.SMOKE_URL?.trim() ? 'SMOKE_URL' : 'dist preview';
  console.info(`Smoke target: ${source}`);
  const expectNoErrors = monitorPage(page, target);
  try {
    await page.goto(target);
    await expectCanvas(page);
    const fps = await expectAnimationFrames(page);
    console.info(`Browser animation frames: ${fps.toFixed(1)} FPS`);
  } finally {
    expectNoErrors();
  }
});
