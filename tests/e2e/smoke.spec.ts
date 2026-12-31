import fs from 'node:fs';
import path from 'node:path';
import { expect, test } from '@playwright/test';
import { expectAnimationFrames, expectCanvas, monitorPage, restrictOrigin } from './helpers';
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
    await expect(canvas).toHaveAttribute('data-input-count', /^\d+$/, { timeout: 15_000 });
    const before = Number(await canvas.getAttribute('data-input-count'));
    await canvas.click();
    await page.keyboard.press('Space');
    await expect.poll(async () => Number(await canvas.getAttribute('data-input-count'))).toBeGreaterThan(before);
    const perf = await expectAnimationFrames(frame);
    fs.mkdirSync(info.project.outputDir, { recursive: true });
    fs.writeFileSync(path.join(info.project.outputDir, 'perf.json'), JSON.stringify(perf));
    expect(blocked).toEqual([]);
  } finally {
    expectNoErrors();
    await server.close();
  }
});
