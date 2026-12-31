import { describe, expect, it, vi } from 'vitest';
import { InputManager } from '@toolkit/input/InputManager';

function setup() {
  const window = new EventTarget();
  const target = Object.assign(new EventTarget(), { requestPointerLock: vi.fn() });
  const document = { body: target, pointerLockElement: null as EventTarget | null, exitPointerLock: vi.fn() };
  const getGamepads = vi.fn<() => (Partial<Gamepad> | null)[]>(() => []);
  vi.stubGlobal('window', window);
  vi.stubGlobal('document', document);
  vi.stubGlobal('navigator', { getGamepads });
  const input = new InputManager();
  input.bindAction('primary', { keys: ['Space', 'Enter'], mouseButtons: [0], gamepadButtons: [0] });

  function emit(type: string, fields = {}) {
    const receiver = type === 'mousedown' || type === 'wheel' ? target : window;
    receiver.dispatchEvent(Object.assign(new Event(type), fields));
  }
  function poll() {
    input.poll();
    return {
      down: input.isActionDown('primary'),
      pressed: input.wasActionPressed('primary'),
      released: input.wasActionReleased('primary'),
    };
  }
  return { input, poll, emit, target, window, document, getGamepads };
}

const idle = { down: false, pressed: false, released: false };
const pressed = { ...idle, down: true, pressed: true };
const held = { ...idle, down: true };
const released = { ...idle, released: true };

describe('InputManager', () => {
  it.each([
    ['keydown', 'keyup', { code: 'Space' }],
    ['mousedown', 'mouseup', { button: 0 }],
  ] as const)('captures a complete %s tap for exactly one poll', (down, up, fields) => {
    const { emit, poll } = setup();
    expect(poll()).toEqual(idle);
    emit(down, fields);
    emit(up, fields);
    expect(poll()).toEqual({ down: false, pressed: true, released: true });
    expect(poll()).toEqual(idle);
  });

  it('reports held keys once and ignores auto-repeat', () => {
    const { input, emit, poll } = setup();
    emit('keydown', { code: 'Space' });
    expect(input.isKeyDown('Space')).toBe(true);
    expect(poll()).toEqual(pressed);
    expect(poll()).toEqual(held);
    emit('keydown', { code: 'Space', repeat: true });
    expect(poll()).toEqual(held);
    emit('keyup', { code: 'Space' });
    expect(poll()).toEqual(released);
    expect(poll()).toEqual(idle);
  });

  it('retains both edges when a tap is followed by another press before polling', () => {
    const { emit, poll } = setup();
    emit('keydown', { code: 'Enter' });
    emit('keyup', { code: 'Enter' });
    emit('keydown', { code: 'Space' });
    expect(poll()).toEqual({ down: true, pressed: true, released: true });
    expect(poll()).toEqual(held);
  });

  it('preserves a release and re-press while held across polls', () => {
    const { emit, poll } = setup();
    emit('mousedown', { button: 0 });
    expect(poll()).toEqual(pressed);
    emit('mouseup', { button: 0 });
    emit('mousedown', { button: 0 });
    expect(poll()).toEqual({ down: true, pressed: true, released: true });
    expect(poll()).toEqual(held);
    emit('mouseup', { button: 0 });
    expect(poll()).toEqual(released);
  });

  it('keeps a shared action down while another binding remains held', () => {
    const { emit, poll } = setup();
    emit('keydown', { code: 'Space' });
    expect(poll()).toEqual(pressed);
    emit('mousedown', { button: 0 });
    emit('keyup', { code: 'Space' });
    expect(poll()).toEqual(held);
    emit('keydown', { code: 'Enter' });
    emit('keyup', { code: 'Enter' });
    expect(poll()).toEqual(held);
    emit('mouseup', { button: 0 });
    expect(poll()).toEqual(released);
  });

  it('releases held inputs on blur and drops unpolled presses', () => {
    const { input, emit, poll } = setup();
    emit('keydown', { code: 'Space' });
    emit('mousedown', { button: 0 });
    expect(poll()).toEqual(pressed);
    emit('blur');
    expect(input.isKeyDown('Space')).toBe(false);
    expect(poll()).toEqual(released);
    emit('keydown', { code: 'Enter' });
    emit('mousedown', { button: 0 });
    emit('blur');
    expect(poll()).toEqual(idle);
    emit('keydown', { code: 'Enter', repeat: true });
    expect(poll()).toEqual(idle);
  });

  it.each([false, true])('retains blur and re-press edges before polling (unrelated key: %s)', (unrelated) => {
    const { emit, poll } = setup();
    emit('keydown', { code: 'Space' });
    expect(poll()).toEqual(pressed);
    emit('blur');
    if (unrelated) emit('keydown', { code: 'KeyZ' });
    emit('keydown', { code: 'Space' });
    expect(poll()).toEqual({ down: true, pressed: true, released: true });
    expect(poll()).toEqual(held);
  });

  it.each([false, true])('keeps a held gamepad action stable on rebind (unrelated key: %s)', (unrelated) => {
    const { input, emit, poll, getGamepads } = setup();
    getGamepads.mockReturnValue([{ connected: true, buttons: [{ pressed: true, touched: true, value: 1 }] }]);
    expect(poll()).toEqual(pressed);
    input.bindAction('primary', { keys: ['Space', 'Enter'], mouseButtons: [0], gamepadButtons: [0] });
    if (unrelated) emit('keydown', { code: 'KeyZ' });
    expect(poll()).toEqual(held);
    expect(poll()).toEqual(held);
  });

  it('combines opposing actions on a digital axis and handles unbinding', () => {
    const { input, emit, poll } = setup();
    input.bindAction('left', { keys: ['ArrowLeft'] });
    input.bindAction('right', { keys: ['ArrowRight'] });
    const axis = () => {
      poll();
      return input.getDigitalAxis('left', 'right');
    };
    emit('keydown', { code: 'ArrowLeft' });
    expect(axis()).toBe(-1);
    emit('keydown', { code: 'ArrowRight' });
    expect(axis()).toBe(0);
    emit('keyup', { code: 'ArrowLeft' });
    expect(axis()).toBe(1);
    input.unbindAction('right');
    expect(axis()).toBe(0);
    expect(input.wasActionReleased('right')).toBe(true);
  });

  it('accumulates movement and wheel deltas until cleared, retaining absolute position', () => {
    const { input, emit, poll, document, target } = setup();
    emit('mousemove', { clientX: 10, clientY: 12, movementX: 2, movementY: -3 });
    emit('mousemove', { clientX: 9, clientY: 14, movementX: -1, movementY: 2 });
    emit('wheel', { deltaY: 8 });
    emit('wheel', { deltaY: -3 });
    poll();
    expect(input.getPointerState()).toEqual({
      x: 9, y: 14, deltaX: 1, deltaY: -1, wheelDeltaY: 5, isLocked: false,
    });
    input.requestPointerLock();
    expect(target.requestPointerLock).toHaveBeenCalledOnce();
    document.pointerLockElement = target;
    input.clearDeltas();
    expect(input.getPointerState()).toEqual({
      x: 9, y: 14, deltaX: 0, deltaY: 0, wheelDeltaY: 0, isLocked: true,
    });
    input.exitPointerLock();
    expect(document.exitPointerLock).toHaveBeenCalledOnce();
  });

  it('uses the first connected gamepad and applies the axis deadzone', () => {
    const { input, poll, getGamepads, emit } = setup();
    const button = { pressed: true, touched: true, value: 1 };
    getGamepads.mockReturnValue([
      null, { connected: false }, { connected: true, buttons: [button], axes: [0.1, -0.7] },
    ]);
    expect(poll()).toEqual(pressed);
    expect(input.getGamepadAxis(0)).toBe(0);
    expect(input.getGamepadAxis(0, 0.05)).toBe(0.1);
    expect(input.getGamepadAxis(1)).toBe(-0.7);
    expect(input.getGamepadAxis(2)).toBe(0);
    emit('keydown', { code: 'Space' });
    emit('keyup', { code: 'Space' });
    expect(poll()).toEqual(held);
    button.pressed = false;
    expect(poll()).toEqual(released);
  });

  it('keeps keyboard input working when gamepad access is denied', () => {
    const { input, poll, emit, getGamepads } = setup();
    getGamepads.mockImplementation(() => { throw new DOMException('Denied', 'SecurityError'); });
    emit('keydown', { code: 'Space' });
    expect(poll()).toEqual(pressed);
    expect(input.getGamepadAxis(0)).toBe(0);
  });

  it('removes target and window listeners on disposal', () => {
    const { input, poll, emit, target, window } = setup();
    const removeWindow = vi.spyOn(window, 'removeEventListener');
    const removeTarget = vi.spyOn(target, 'removeEventListener');
    input.dispose();
    expect(removeWindow.mock.calls.map(([type]) => type).sort()).toEqual([
      'blur', 'keydown', 'keyup', 'mousemove', 'mouseup',
    ]);
    expect(removeTarget.mock.calls.map(([type]) => type).sort()).toEqual(['mousedown', 'wheel']);
    emit('keydown', { code: 'Space' });
    emit('mousedown', { button: 0 });
    emit('mousemove', { clientX: 20, clientY: 15, movementX: 5, movementY: 5 });
    emit('wheel', { deltaY: 5 });
    expect(poll()).toEqual(idle);
    expect(input.getPointerState()).toMatchObject({ x: 0, deltaX: 0, wheelDeltaY: 0 });
  });
});
