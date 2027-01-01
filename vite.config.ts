import { defineConfig } from 'vite';
import { readFileSync } from 'node:fs';
import path from 'node:path';

/**
 * General-purpose browser build configuration for standalone HTML5 / itch.io ZIP exports.
 * - `base: './'` ensures all asset/script URLs resolve relatively inside itch.io sandboxed iframes.
 * - `assetsInlineLimit: 0` avoids giant data URIs so individual files stay predictable inside the ZIP.
 */
export default defineConfig({
  base: './',
  plugins: [{
    name: 'range-asset-notices',
    apply: 'build',
    generateBundle() {
      // Vite's dependency license report covers JavaScript modules. Include
      // the originals for the separately emitted fonts, textures and sky.
      const licenses = [
        'assets/third-party/polyhaven/LICENSE.txt',
        ...['inter','jetbrains-mono','space-grotesk'].map(font => 'node_modules/@fontsource/' + font + '/LICENSE'),
      ];
      const source = licenses.map(file => readFileSync(path.resolve(import.meta.dirname,file),'utf8')).join('\n\n');
      this.emitFile({ type: 'asset', fileName: 'ASSET-NOTICES.txt', source });
    },
  }],
  resolve: {
    alias: {
      '@toolkit': path.resolve(import.meta.dirname, 'toolkit/src'),
    },
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    sourcemap: false,
    target: 'es2022',
    assetsInlineLimit: 0,
    license: { fileName: 'THIRD-PARTY-NOTICES.md' },
  },
  server: {
    port: 5173,
    open: false,
  },
});
