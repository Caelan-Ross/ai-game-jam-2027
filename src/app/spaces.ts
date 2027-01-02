import type { DataTexture } from 'three';
import { isDevSpacesEnabled, resolveInitialSpace, type SpaceId } from '../config/devFlags';
import { loadSky } from '../render/post/environment';
import type { AdminMenu } from '../ui/adminMenu';
import { DemoSpace } from './demoSpace';
import type { GameApp } from './GameApp';

export type Space = DemoSpace | GameApp;
const names = { demo: 'Demo Basin', range: 'Shooting Range', annex: 'Combat Annex' };

/** One canvas, one mounted space. Keep the decoded sky across scene changes. */
export class SpaceHost {
  private readonly dev = isDevSpacesEnabled();
  private active?: Space;
  private sky?: DataTexture;
  private admin?: AdminMenu;
  private disposed = false;

  constructor(private readonly canvas: HTMLCanvasElement) {}

  async start() {
    const initial = resolveInitialSpace();
    const [sky, menu, Bays] = await Promise.all([
      loadSky(),
      this.dev ? import('../ui/adminMenu') : undefined,
      initial === 'demo' ? undefined : this.prepareBays(),
    ]);
    if (this.disposed) return sky.dispose();
    this.sky = sky;
    this.mount(Bays && initial !== 'demo' ? new Bays(this.canvas, sky.clone(), initial, this.markSpace)
      : new DemoSpace(this.canvas, sky.clone()));
    if (menu) this.admin = new menu.AdminMenu(this.canvas, () => this.active!, this.teleport);
  }

  private async prepareBays() {
    if (!this.dev) throw new Error('Developer spaces disabled');
    return (await import('./devSpaces')).prepareDevSpaces();
  }

  private markSpace = (id: SpaceId) => {
    this.canvas.dataset.space = id;
    this.canvas.setAttribute('aria-label', names[id]);
    document.title = 'Scrapyard • ' + names[id];
  };

  private mount(space: Space) {
    this.active = space;
    this.markSpace(space.id);
    if (space.id !== 'demo') window.__RANGE_DEBUG__ = space.debug;
    this.canvas.dataset.ready = 'true';
  }

  private unmount() {
    this.canvas.dataset.ready = 'false';
    if (this.active?.id !== 'demo') Reflect.deleteProperty(window, '__RANGE_DEBUG__');
    this.active?.dispose();
    this.active = undefined;
  }

  private teleport = async (id: SpaceId) => {
    if (!this.dev || !this.active || !this.sky) return;
    if (id === 'demo') {
      if (this.active.id === 'demo') return;
      this.unmount();
      this.mount(new DemoSpace(this.canvas, this.sky.clone()));
    } else if (this.active.id !== 'demo') {
      this.active.teleport(id);
    } else {
      // Failed downloads leave the current space intact for a retry.
      const Bays = await this.prepareBays();
      if (this.disposed) return;
      this.unmount();
      this.mount(new Bays(this.canvas, this.sky.clone(), id, this.markSpace));
    }
  };

  dispose() {
    this.disposed = true;
    this.admin?.dispose();
    this.unmount();
    this.sky?.dispose();
  }
}
