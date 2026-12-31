// Browser-only toolkit exercise. Bundled in a temporary directory by sandbox.ts.
import { AssetLoader } from '../../toolkit/src/assets/AssetLoader';
import { InputManager } from '../../toolkit/src/input/InputManager';
import { FixedTimestepLoop } from '../../toolkit/src/loop/FixedTimestepLoop';
import { SaveStorage } from '../../toolkit/src/storage/SaveStorage';

const canvas = document.querySelector('canvas')!;
const state = canvas.dataset;
const input = new InputManager(canvas);
const storage = new SaveStorage('fixture');
const assets = new AssetLoader();
const loop = new FixedTimestepLoop({
  onFixedUpdate() { state.ticks = String(Number(state.ticks) + 1); },
  onRender() { state.paused = String(loop.isPaused); },
});

function resize() {
  canvas.style.width = innerWidth + 'px';
  canvas.style.height = innerHeight + 'px';
  canvas.width = Math.round(innerWidth * devicePixelRatio);
  canvas.height = Math.round(innerHeight * devicePixelRatio);
}

function recordInput() {
  state.inputCount = String(Number(state.inputCount) + 1);
  canvas.getContext('2d')!.fillRect(0, 0, Number(state.inputCount), 1);
}

state.ticks = state.inputCount = '0';
resize();
window.addEventListener('resize', resize);
canvas.addEventListener('pointerdown', recordInput);
window.addEventListener('keydown', () => {
  // Keep keyboard controls available if the embedding permissions policy denies polling.
  try {
    input.poll();
    state.key = String(input.isActionDown('probe'));
  } catch (error) {
    if (!(error instanceof DOMException && error.name === 'SecurityError')) throw error;
    state.key = String(input.isKeyDown('Space'));
  }
  if (state.key === 'true') recordInput();
});
window.addEventListener('blur', () => { state.key = String(input.isKeyDown('Space')); });
input.bindAction('probe', { keys: ['Space'], gamepadButtons: [0] });
loop.start();

declare global {
  interface Window {
    exerciseStorage(): { persisted: boolean; loaded: unknown; removed: unknown };
    exerciseAssets(): Promise<string[]>;
  }
}

Object.assign(window, {
  exerciseStorage() {
    const persisted = storage.save('key', 1, 'value');
    const loaded = storage.load('key', 1);
    storage.remove('key');
    return { persisted, loaded, removed: storage.load('key', 1) };
  },
  async exerciseAssets() {
    await assets.loadManifest([
      { id: 'first', kind: 'text', url: './first.txt' },
      { id: 'second', kind: 'text', url: './second.txt' },
    ], progress => { state.progress = String(progress.ratio); });
    return [assets.get<string>('first'), assets.get<string>('second')];
  },
});
state.ready = 'true';
