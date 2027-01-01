/// <reference types="vite/client" />
import './styles/range.css';
import { GameApp } from './app/GameApp';

declare global {
  interface Window {
    __RANGE_DEBUG__: GameApp['debug'];
  }
}

function showStartupError(error: unknown) {
  const host = document.querySelector<HTMLElement>('#app') ?? document.body;
  const message = error instanceof Error ? `${error.name}: ${error.message}` : String(error);
  const stack = error instanceof Error && error.stack ? error.stack : '';
  const isWebGL = /webgl/i.test(message);
  const hint = isWebGL
    ? 'WebGL2 is disabled or blocked in this browser. In Firefox, check about:config (set webgl.disabled = false) and Settings → Performance → Hardware Acceleration, or try Chrome/Chromium.'
    : '';
  const box = document.createElement('div');
  box.setAttribute('role', 'alert');
  box.style.cssText = [
    'position:fixed', 'inset:24px', 'margin:auto', 'max-width:680px', 'height:fit-content',
    'padding:20px 24px', 'background:#141e22', 'border:2px solid #ff496e', 'color:#f1efe4',
    'font-family:JetBrains Mono,ui-monospace,monospace', 'font-size:13px', 'line-height:1.5', 'z-index:9999',
  ].join(';');
  box.innerHTML = `<div style="font-size:16px;font-weight:700;color:#ff496e;margin-bottom:8px">STARTUP ERROR</div>
    <div style="margin-bottom:10px"></div>
    <div style="margin-bottom:10px;color:#f2bd55"></div>
    <pre style="margin:0;white-space:pre-wrap;opacity:.82;font-size:11px;max-height:50vh;overflow:auto"></pre>`;
  box.children[1].textContent = message;
  box.children[2].textContent = hint;
  if (!hint) (box.children[2] as HTMLElement).style.display = 'none';
  box.children[3].textContent = stack;
  host.appendChild(box);
  console.error('[Scrapyard Range] Startup error:', error);
}

try {
  const canvas = document.querySelector<HTMLCanvasElement>('#game-canvas');
  if (!canvas) throw new Error('Missing #game-canvas element.');
  const app = new GameApp(canvas);
  window.__RANGE_DEBUG__ = app.debug;
  window.addEventListener('pagehide', event => {
    if (!event.persisted) app.dispose();
  });
  import.meta.hot?.dispose(() => app.dispose());
} catch (error) {
  showStartupError(error);
}
