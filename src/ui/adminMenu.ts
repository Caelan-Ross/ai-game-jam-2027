import type { Space } from '../app/spaces';
import type { SpaceId } from '../config/devFlags';
import { stencil } from './hardware';
import '../styles/admin.css';

export type AdminTool = {
  id: string;
  label: string;
  shortcut?: string;
  enabled?: boolean;
  run: () => void;
};

const destinations = { demo: 'Demo Map', range: 'Dev: Shooting Range', annex: 'Dev: Combat Annex' };

export class AdminMenu {
  private readonly button = document.createElement('button');
  private readonly menu = document.createElement('dialog');
  private busy = false;

  constructor(private readonly canvas: HTMLCanvasElement, private readonly current: () => Space,
    private readonly teleport: (id: SpaceId) => Promise<void>) {
    this.button.dataset.adminToggle = '';
    this.button.innerHTML = '<kbd>F9</kbd> ADMIN';
    this.button.setAttribute('aria-haspopup','dialog');
    this.button.onclick = this.toggle;
    this.menu.dataset.adminMenu = '';
    this.menu.setAttribute('aria-labelledby','admin-title');
    this.menu.oncancel = e => { e.preventDefault(); this.close(); };
    this.menu.onclick = e => {
      if (e.target !== this.menu) return;
      const box = this.menu.getBoundingClientRect();
      if (e.clientX < box.left || e.clientX > box.right || e.clientY < box.top || e.clientY > box.bottom) this.close();
    };
    this.attach();
    window.addEventListener('keydown', this.key, true);
  }

  private attach() {
    const root = this.canvas.parentElement!;
    (root.querySelector('.hud-layer') ?? root).append(this.button);
  }

  private key = (e: KeyboardEvent) => {
    const toggle = e.code === 'F9' || e.code === 'Backquote';
    if (!toggle && !this.menu.open) return;
    // Keep menu key presses out of the trigger, even when Enter activates a button.
    e.stopImmediatePropagation();
    if (toggle || e.code === 'Escape') {
      e.preventDefault();
      if (!e.repeat && !this.busy) this.toggle();
    } else if (!e.repeat && !this.busy && (e.code === 'KeyI' || e.code === 'KeyN')) {
      this.menu.querySelector<HTMLButtonElement>('[data-shortcut="' + e.code.slice(3) + '"]')?.click();
    }
  };

  private toggle = () => {
    if (this.menu.open) return this.close();
    const space = this.current();
    if (space.id !== 'demo') space.openAdmin();
    this.menu.innerHTML = `
      <header><h2 id="admin-title">${stencil('Admin Menu')}</h2><button data-close><kbd>F9</kbd> Close</button></header>
      <h3>Teleport</h3>
      <section>${Object.entries(destinations).map(([id,label]) =>
        `<button data-teleport="${id}" aria-current="${space.id === id}">${label}</button>`).join('')}</section>
      <div data-tools></div><div role="status"></div>`;
    this.menu.querySelector<HTMLButtonElement>('[data-close]')!.onclick = () => this.close();
    for (const entry of this.menu.querySelectorAll<HTMLButtonElement>('[data-teleport]')) {
      entry.onclick = () => this.travel(entry.dataset.teleport as SpaceId);
    }
    this.refreshTools();
    this.canvas.parentElement!.append(this.menu);
    this.menu.showModal();
  };

  private refreshTools() {
    const space = this.current();
    if (space.id === 'demo') return;
    const group = this.menu.querySelector<HTMLElement>('[data-tools]')!;
    group.innerHTML = '<h3>' + (space.id === 'range' ? 'Range tools' : 'Pit tools') + '</h3><section></section>';
    for (const tool of space.adminTools()) {
      const row = document.createElement('button');
      row.dataset.adminAction = tool.id;
      row.textContent = tool.label;
      if (tool.shortcut) {
        row.dataset.shortcut = tool.shortcut;
        const key = document.createElement('kbd');
        key.textContent = tool.shortcut;
        row.prepend(key);
      }
      if (tool.enabled !== undefined) {
        row.setAttribute('aria-pressed', String(tool.enabled));
        const state = document.createElement('b');
        state.textContent = tool.enabled ? 'On' : 'Off';
        row.append(state);
      }
      row.onclick = () => {
        if (tool.enabled === undefined) {
          this.dismiss();
          tool.run();
        } else {
          tool.run();
          this.refreshTools();
          group.querySelector<HTMLButtonElement>('[data-admin-action="' + tool.id + '"]')?.focus();
        }
      };
      group.querySelector('section')!.append(row);
    }
  }

  private async travel(id: SpaceId) {
    if (this.busy) return;
    this.busy = true;
    const status = this.menu.querySelector<HTMLElement>('[role=status]')!;
    status.textContent = 'Loading ' + destinations[id] + '…';
    this.menu.querySelectorAll('button').forEach(b => b.disabled = true);
    try {
      await this.teleport(id);
      if (!this.menu.open) return;
      this.dismiss();
      this.attach();
      this.canvas.focus({ preventScroll: true });
    } catch {
      status.textContent = 'Couldn’t load this space. Try again or close the menu.';
      this.menu.querySelectorAll('button').forEach(b => b.disabled = false);
    } finally {
      this.busy = false;
    }
  }

  private dismiss() {
    this.menu.close();
    this.menu.remove();
    this.menu.replaceChildren();
  }

  private close() {
    if (this.busy) return;
    this.dismiss();
    const space = this.current();
    if (space.id !== 'demo') space.closeAdmin();
    else this.canvas.focus({ preventScroll: true });
  }

  dispose() {
    window.removeEventListener('keydown', this.key, true);
    this.dismiss();
    this.button.remove();
  }
}
