import '../styles/range.css';
import { preloadRangeMaterials } from '../render/materials/textures';
import { GameApp } from './GameApp';

declare global {
  interface Window {
    __RANGE_DEBUG__: GameApp['debug'];
  }
}

/** Prepare assets before the host hands the canvas over to the two linked bays. */
export async function prepareDevSpaces() {
  await preloadRangeMaterials();
  return GameApp;
}
