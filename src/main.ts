/// <reference types="vite/client" />
import './styles/range.css';
import { GameApp } from './app/GameApp';

declare global {
  interface Window {
    __RANGE_DEBUG__: GameApp['debug'];
  }
}

const app = new GameApp(document.querySelector<HTMLCanvasElement>('#game-canvas')!);
window.__RANGE_DEBUG__ = app.debug;
window.addEventListener('pagehide', event => {
  if (!event.persisted) app.dispose();
});
