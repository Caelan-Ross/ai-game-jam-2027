import { describe, expect, it, vi } from 'vitest';
import { FixedTimestepLoop } from '@toolkit/loop/FixedTimestepLoop';

// Drive one queued animation frame at a time, with no real timers or DOM dependency.
function setup(pauseOnHidden = true) {
  let now = 0;
  let nextId = 0;
  const pending = new Map<number, FrameRequestCallback>();
  const document = Object.assign(new EventTarget(), { hidden: false });
  vi.stubGlobal('document', document);
  vi.stubGlobal('performance', { now: () => now });
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => {
    pending.set(++nextId, callback);
    return nextId;
  });
  vi.stubGlobal('cancelAnimationFrame', (id: number) => pending.delete(id));

  const update = vi.fn();
  const render = vi.fn();
  const loop = new FixedTimestepLoop({
    fixedHz: 8,
    maxFrameDeltaSec: 0.25,
    pauseOnHidden,
    onFixedUpdate: update,
    onRender: render,
  });
  function frame(ms: number) {
    now += ms;
    const callbacks = [...pending.values()];
    pending.clear();
    for (const callback of callbacks) callback(now);
  }
  function setHidden(hidden: boolean) {
    document.hidden = hidden;
    document.dispatchEvent(new Event('visibilitychange'));
  }
  return { loop, update, render, frame, setHidden, pending };
}

describe('FixedTimestepLoop', () => {
  for (const option of ['fixedHz', 'maxFrameDeltaSec']) {
    it.each([0, -1, NaN, Infinity, -Infinity])(`rejects ${option} = %s`, (value) => {
      expect(() => new FixedTimestepLoop({
        [option]: value, onFixedUpdate: vi.fn(), onRender: vi.fn(),
      })).toThrow(RangeError);
    });
  }

  it('accumulates fractional steps and interpolates once per frame', () => {
    const { loop, frame, update, render } = setup();
    expect(loop.stepSeconds).toBe(0.125);
    loop.start();
    frame(62.5);
    expect(update).not.toHaveBeenCalled();
    expect(render).toHaveBeenLastCalledWith(0.5, 0.0625);
    frame(187.5);
    expect(update.mock.calls).toEqual([[0.125], [0.125]]);
    expect(render).toHaveBeenCalledTimes(2);
    expect(render).toHaveBeenLastCalledWith(0, 0.1875);
  });

  it('bounds elapsed time and discards excess backlog', () => {
    const { loop, frame, update, render } = setup();
    loop.start();
    frame(10_000);
    expect(render).toHaveBeenLastCalledWith(0, 0.25);
    frame(-10);
    expect(render).toHaveBeenLastCalledWith(0, 0);
    expect(update).toHaveBeenCalledTimes(2);
  });

  it('keeps rendering while paused and clears fractional time on resume', () => {
    const { loop, frame, update, render } = setup();
    loop.start();
    frame(62.5);
    loop.setPaused(true);
    frame(500);
    expect(render).toHaveBeenLastCalledWith(0.5, 0);
    loop.setPaused(false);
    frame(62.5);
    expect(update).not.toHaveBeenCalled();
    frame(62.5);
    expect(update).toHaveBeenCalledTimes(1);
  });

  it('respects manual pause across visibility changes', () => {
    const { loop, setHidden, frame, update } = setup();
    loop.start();
    setHidden(true);
    expect(loop.isPaused).toBe(true);
    frame(250);
    setHidden(false);
    expect(loop.isPaused).toBe(false);
    frame(125);
    expect(update).toHaveBeenCalledTimes(1);
    loop.setPaused(true);
    setHidden(true);
    setHidden(false);
    expect(loop.isPaused).toBe(true);
    setHidden(true);
    loop.setPaused(false);
    frame(125);
    expect(loop.isPaused).toBe(true);
    expect(update).toHaveBeenCalledTimes(1);
    setHidden(false);
    expect(loop.isPaused).toBe(false);
  });

  it('resumes when the document became visible while stopped', () => {
    const { loop, setHidden, frame, update } = setup();
    loop.start();
    setHidden(true);
    loop.stop();
    expect(loop.isPaused).toBe(false);
    setHidden(false);
    loop.start();
    frame(125);
    expect(update).toHaveBeenCalledTimes(1);
  });

  it('samples visibility at start and retains manual pause across restarts', () => {
    const { loop, setHidden, frame, update } = setup();
    setHidden(true);
    loop.start();
    frame(125);
    expect(update).not.toHaveBeenCalled();
    loop.setPaused(true);
    loop.stop();
    setHidden(false);
    loop.start();
    expect(loop.isPaused).toBe(true);
    loop.setPaused(false);
    frame(125);
    expect(update).toHaveBeenCalledTimes(1);
  });

  it('can opt out of visibility pausing', () => {
    const { loop, setHidden, frame, update } = setup(false);
    loop.start();
    setHidden(true);
    frame(125);
    expect(update).toHaveBeenCalledTimes(1);
  });

  it('schedules only once and releases callbacks and listeners on stop', () => {
    const { loop, pending, frame, setHidden, render } = setup();
    loop.start();
    loop.start();
    expect(loop.isRunning).toBe(true);
    frame(62.5);
    expect(pending.size).toBe(1);
    loop.stop();
    loop.stop();
    expect(loop.isRunning).toBe(false);
    expect(pending.size).toBe(0);
    setHidden(true);
    expect(loop.isPaused).toBe(false);
    setHidden(false);
    frame(500);
    expect(render).toHaveBeenCalledTimes(1);
    loop.start();
    frame(62.5);
    expect(render).toHaveBeenLastCalledWith(0.5, 0.0625);
  });
});
