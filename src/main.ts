/// <reference types="vite/client" />
import './styles/range.css';
import { GameApp } from './app/GameApp';
import { loadSky } from './render/post/environment';
import { preloadRangeMaterials } from './render/lowPolyFactory';

declare global {
  interface Window {
    __RANGE_DEBUG__: GameApp['debug'];
  }
}

function showStartupError(error: unknown) {
  document.querySelector('#range-loading')?.remove();
  const host = document.querySelector<HTMLElement>('#app') ?? document.body;
  const message = error instanceof Error ? `${error.name}: ${error.message}` : String(error);
  const box = document.createElement('div');
  box.className = 'startup-error';
  box.setAttribute('role', 'alert');
  box.innerHTML = `<strong>Couldn’t load the range</strong>
    <p></p>
    <button class="btn primary">Try again</button>
    <details><summary>Technical details</summary><pre></pre></details>`;
  box.querySelector('p')!.textContent = /webgl/i.test(message)
    ? 'WebGL2 is disabled or blocked. Check hardware acceleration or try a different browser.'
    : /range texture|\.hdr\b/i.test(message)
      ? 'A texture needed for the yard failed to load.'
      : 'The game stopped during startup.';
  box.querySelector('pre')!.textContent = error instanceof Error ? error.stack ?? message : message;
  box.querySelector('button')!.addEventListener('click', () => window.location.reload());
  host.appendChild(box);
  console.error('[Scrapyard Range] Startup error:', error);
}

try {
  const canvas = document.querySelector<HTMLCanvasElement>('#game-canvas');
  if (!canvas) throw new Error('Missing #game-canvas element.');
  const [sky] = await Promise.all([loadSky(), preloadRangeMaterials()]);
  const app = new GameApp(canvas, sky);
  window.__RANGE_DEBUG__ = app.debug;
  window.addEventListener('pagehide', event => {
    if (!event.persisted) app.dispose();
  });
  import.meta.hot?.dispose(() => app.dispose());
} catch (error) {
  showStartupError(error);
}
