import { existsSync } from 'node:fs';
import { defineConfig } from '@playwright/test';

// An explicit URL takes precedence over a local build. With neither, the spec runs in memory.
const target = process.env.SMOKE_URL?.trim();
const preview = !target && existsSync('dist/index.html');
const previewURL = 'http://127.0.0.1:4173/';

export default defineConfig({
  testDir: './tests/e2e',
  use: {
    browserName: 'chromium',
    channel: process.env.PLAYWRIGHT_CHANNEL ?? 'chromium',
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
