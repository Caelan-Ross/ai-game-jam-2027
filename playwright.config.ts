import { existsSync } from 'node:fs';
import { defineConfig } from '@playwright/test';

// An explicit URL takes precedence over a local build. With neither, the spec runs in memory.
const target = process.env.SMOKE_URL?.trim();
const preview = !target && existsSync('dist/index.html');
const previewURL = 'http://127.0.0.1:4173/';
const chrome = existsSync('/opt/google/chrome/chrome') && !process.env.CI;
const channel = process.env.PLAYWRIGHT_CHANNEL ?? (chrome ? 'chrome' : 'chromium');
const hardware = chrome && existsSync('/dev/dri/renderD128');

export default defineConfig({
  testDir: './tests/e2e',
  // Distribute individual tests evenly across CI shards and workers while
  // keeping local runs single-worker so benchmarks never share the physical GPU.
  fullyParallel: true,
  workers: process.env.CI ? 2 : 1,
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
        command: 'npm run preview -- --host 127.0.0.1 --port 4173 --strictPort',
        url: previewURL,
        reuseExistingServer: false,
      }
    : undefined,
});
