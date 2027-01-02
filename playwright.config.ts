import { existsSync } from 'node:fs';
import { defineConfig } from '@playwright/test';

// An explicit URL takes precedence over a local build. With neither, the spec runs in memory.
const target = process.env.SMOKE_URL?.trim();
const preview = !target && existsSync('dist/index.html');
const previewPort = Number(process.env.PREVIEW_PORT) || 4173;
const previewURL = `http://127.0.0.1:${previewPort}/`;
const chrome = existsSync('/opt/google/chrome/chrome') && !process.env.CI;
const channel = process.env.PLAYWRIGHT_CHANNEL ?? (chrome ? 'chrome' : 'chromium');
const hardware = chrome && existsSync('/dev/dri/renderD128');

export default defineConfig({
  testDir: './tests/e2e',
  // Distribute individual tests evenly across CI shards while keeping one
  // browser per runner so local GPU benchmarks and CI SwiftShader never contend.
  fullyParallel: true,
  workers: 1,
  expect: {
    timeout: process.env.CI ? 30_000 : 5_000,
  },
  // Keep Playwright's clean-on-start artifact directory separate from the
  // archived tier comparisons, budget measurements and manual audit shots.
  outputDir: 'test-results/playwright',
  use: {
    browserName: 'chromium',
    channel,
    launchOptions: {
      chromiumSandbox: channel === 'chrome' || undefined,
      args: hardware ? ['--enable-gpu', '--use-angle=vulkan'] : [],
    },
    serviceWorkers: 'block',
    baseURL: target || (preview ? previewURL : undefined),
    screenshot: process.env.SMOKE_SCREENSHOT === '1' ? 'on' : 'off',
  },
  webServer: preview
    ? {
        command: `npm run preview -- --host 127.0.0.1 --port ${previewPort} --strictPort`,
        url: previewURL,
        reuseExistingServer: false,
      }
    : undefined,
});
