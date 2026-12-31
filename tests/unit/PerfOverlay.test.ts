import { describe, expect, it, vi } from 'vitest';
import Stats from 'stats.js';
import { PerfOverlay, type PerfOverlayOptions } from '@toolkit/debug/PerfOverlay';

vi.mock('stats.js', () => ({
  default: vi.fn(class {
    dom = { style: {}, remove: vi.fn() };
    showPanel = vi.fn();
    begin = vi.fn();
    end = vi.fn();
  }),
}));

function setup(options?: PerfOverlayOptions) {
  const body = { appendChild: vi.fn() };
  const window = new EventTarget();
  vi.stubGlobal('document', { body });
  vi.stubGlobal('window', window);
  const overlay = new PerfOverlay(options);
  const stats = vi.mocked(Stats).mock.instances.at(-1)!;
  function keydown(code: string) {
    const event = Object.assign(new Event('keydown', { cancelable: true }), { code });
    window.dispatchEvent(event);
    return event.defaultPrevented;
  }
  return { body, overlay, stats, keydown };
}

describe('PerfOverlay', () => {
  it('mounts the hidden FPS panel and toggles on F3 by default', () => {
    const { body, stats, keydown } = setup();
    expect(body.appendChild).toHaveBeenCalledWith(stats.dom);
    expect(stats.showPanel).toHaveBeenCalledWith(0);
    expect(stats.dom.style).toMatchObject({ position: 'fixed', display: 'none' });
    expect(keydown('F3')).toBe(true);
    expect(stats.dom.style.display).toBe('block');
    expect(keydown('F3')).toBe(true);
    expect(stats.dom.style.display).toBe('none');
  });

  it('measures frames only while visible and respects the configured panel and shortcut', () => {
    const { overlay, stats, keydown } = setup({ visible: true, panel: 1, toggleKey: 'KeyP' });
    expect(stats.showPanel).toHaveBeenCalledWith(1);
    expect(keydown('F3')).toBe(false);
    expect(stats.dom.style.display).toBe('block');
    overlay.begin();
    overlay.end();
    expect(keydown('KeyP')).toBe(true);
    overlay.begin();
    overlay.end();
    expect(stats.begin).toHaveBeenCalledOnce();
    expect(stats.end).toHaveBeenCalledOnce();
    overlay.setVisible(true);
    overlay.begin();
    overlay.end();
    expect(stats.begin).toHaveBeenCalledTimes(2);
    expect(stats.end).toHaveBeenCalledTimes(2);
    overlay.setVisible(false);
    expect(stats.dom.style.display).toBe('none');
  });

  it('removes the panel and releases its shortcut on disposal', () => {
    const { overlay, stats, keydown } = setup();
    overlay.dispose();
    expect(stats.dom.remove).toHaveBeenCalledOnce();
    expect(keydown('F3')).toBe(false);
    expect(stats.dom.style.display).toBe('none');
  });
});
