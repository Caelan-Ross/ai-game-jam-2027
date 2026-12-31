import { defineConfig } from 'vite';
import path from 'node:path';

/**
 * General-purpose browser build configuration for standalone HTML5 / itch.io ZIP exports.
 * - `base: './'` ensures all asset/script URLs resolve relatively inside itch.io sandboxed iframes.
 * - `assetsInlineLimit: 0` avoids giant data URIs so individual files stay predictable inside the ZIP.
 */
export default defineConfig({
  base: './',
  resolve: {
    alias: {
      '@toolkit': path.resolve(__dirname, 'toolkit/src'),
    },
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    sourcemap: false,
    target: 'es2022',
    assetsInlineLimit: 0,
  },
  server: {
    port: 5173,
    open: false,
  },
});
