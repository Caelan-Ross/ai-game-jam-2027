import Stats from 'stats.js';

export interface PerfOverlayOptions {
  /** Initial panel: 0 = FPS, 1 = MS, 2 = MB. Defaults to 0. */
  panel?: 0 | 1 | 2;
  /** Whether to show immediately. Defaults to false. */
  visible?: boolean;
  /** KeyboardEvent.code to toggle visibility. Defaults to 'F3'. */
  toggleKey?: string;
}

/**
 * Lightweight dev-time FPS / frame-time / memory overlay wrapping `stats.js`.
 */
export class PerfOverlay {
  private readonly stats: Stats;
  private readonly toggleKey: string;
  private visible: boolean;

  constructor(options: PerfOverlayOptions = {}) {
    this.stats = new Stats();
    this.stats.showPanel(options.panel ?? 0);
    this.stats.dom.style.position = 'fixed';
    this.stats.dom.style.top = '8px';
    this.stats.dom.style.left = '8px';
    this.stats.dom.style.zIndex = '99999';

    this.toggleKey = options.toggleKey ?? 'F3';
    this.visible = options.visible ?? false;
    this.stats.dom.style.display = this.visible ? 'block' : 'none';

    document.body.appendChild(this.stats.dom);
    window.addEventListener('keydown', this.onKeyDown);
  }

  begin(): void {
    if (this.visible) this.stats.begin();
  }

  end(): void {
    if (this.visible) this.stats.end();
  }

  setVisible(visible: boolean): void {
    this.visible = visible;
    this.stats.dom.style.display = visible ? 'block' : 'none';
  }

  dispose(): void {
    window.removeEventListener('keydown', this.onKeyDown);
    this.stats.dom.remove();
  }

  private readonly onKeyDown = (event: KeyboardEvent): void => {
    if (event.code === this.toggleKey) {
      event.preventDefault();
      this.setVisible(!this.visible);
    }
  };
}
