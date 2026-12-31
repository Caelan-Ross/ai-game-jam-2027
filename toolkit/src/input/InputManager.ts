/**
 * Game-agnostic input manager unifying keyboard, mouse, pointer lock, and Gamepad API.
 * Call `poll()` at the start of each simulation tick to consume action edges.
 * Call `clearDeltas()` after reading relative pointer movement and wheel input.
 */
export interface ActionBinding {
  /** KeyboardEvent.code values (e.g. 'KeyW', 'Space', 'ArrowUp'). */
  keys?: string[];
  /** MouseEvent.button indices (0 = left, 1 = middle, 2 = right). */
  mouseButtons?: number[];
  /** Standard gamepad button indices (e.g. 0 = A/Cross, 1 = B/Circle). */
  gamepadButtons?: number[];
}

export interface PointerState {
  x: number;
  y: number;
  deltaX: number;
  deltaY: number;
  wheelDeltaY: number;
  isLocked: boolean;
}

export class InputManager {
  private readonly target: HTMLElement;
  private readonly bindings = new Map<string, ActionBinding>();

  private readonly keysDown = new Set<string>();
  private readonly mouseDown = new Set<number>();
  private readonly prevActions = new Set<string>();
  private readonly currActions = new Set<string>();
  private readonly gamepadActions = new Set<string>();
  private readonly pendingEdges = new Map<string, 'single' | 'both'>();
  private readonly bothEdges = new Set<string>();

  private pointerX = 0;
  private pointerY = 0;
  private deltaX = 0;
  private deltaY = 0;
  private wheelDeltaY = 0;

  constructor(target: HTMLElement = document.body) {
    this.target = target;
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onBlur);
    target.addEventListener('mousedown', this.onMouseDown);
    window.addEventListener('mouseup', this.onMouseUp);
    window.addEventListener('mousemove', this.onMouseMove);
    target.addEventListener('wheel', this.onWheel, { passive: true });
  }

  bindAction(action: string, binding: ActionBinding): void {
    this.pendingEdges.delete(action);
    this.gamepadActions.delete(action);
    this.bindings.set(action, binding);
  }

  unbindAction(action: string): void {
    this.bindings.delete(action);
    this.pendingEdges.delete(action);
    this.gamepadActions.delete(action);
  }

  /**
   * Snapshot current action states from keyboard, mouse, and first connected gamepad.
   * Call once at the start of each simulation tick.
   */
  poll(): void {
    this.prevActions.clear();
    for (const action of this.currActions) {
      this.prevActions.add(action);
    }
    this.currActions.clear();
    this.gamepadActions.clear();
    this.bothEdges.clear();

    const gamepad = this.getPrimaryGamepad();

    for (const [action, binding] of this.bindings.entries()) {
      if (gamepad && binding.gamepadButtons?.some((index) => gamepad.buttons[index]?.pressed)) {
        this.gamepadActions.add(action);
      }
      const down = this.isBindingDown(action, binding);
      if (down) this.currActions.add(action);
      const pending = this.pendingEdges.get(action);
      if (pending === 'both' || (pending === 'single' && down === this.prevActions.has(action))) {
        this.bothEdges.add(action);
      }
    }
    this.pendingEdges.clear();
  }

  /** Clear per-frame relative pointer and wheel deltas after reading them. */
  clearDeltas(): void {
    this.deltaX = 0;
    this.deltaY = 0;
    this.wheelDeltaY = 0;
  }

  isActionDown(action: string): boolean {
    return this.currActions.has(action);
  }

  wasActionPressed(action: string): boolean {
    return this.bothEdges.has(action) || (this.currActions.has(action) && !this.prevActions.has(action));
  }

  wasActionReleased(action: string): boolean {
    return this.bothEdges.has(action) || (!this.currActions.has(action) && this.prevActions.has(action));
  }

  isKeyDown(code: string): boolean {
    return this.keysDown.has(code);
  }

  /** Returns digital axis value in [-1, 1] from two named actions. */
  getDigitalAxis(negativeAction: string, positiveAction: string): number {
    return (this.isActionDown(positiveAction) ? 1 : 0) - (this.isActionDown(negativeAction) ? 1 : 0);
  }

  /** Reads a gamepad analog stick axis with radial deadzone clamping. */
  getGamepadAxis(axisIndex: number, deadzone = 0.15): number {
    const pad = this.getPrimaryGamepad();
    if (!pad || axisIndex < 0 || axisIndex >= pad.axes.length) return 0;
    const value = pad.axes[axisIndex] ?? 0;
    return Math.abs(value) < deadzone ? 0 : value;
  }

  getPointerState(): PointerState {
    return {
      x: this.pointerX,
      y: this.pointerY,
      deltaX: this.deltaX,
      deltaY: this.deltaY,
      wheelDeltaY: this.wheelDeltaY,
      isLocked: document.pointerLockElement === this.target,
    };
  }

  requestPointerLock(): void {
    this.target.requestPointerLock?.();
  }

  exitPointerLock(): void {
    if (document.pointerLockElement) {
      document.exitPointerLock?.();
    }
  }

  dispose(): void {
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onBlur);
    this.target.removeEventListener('mousedown', this.onMouseDown);
    window.removeEventListener('mouseup', this.onMouseUp);
    window.removeEventListener('mousemove', this.onMouseMove);
    this.target.removeEventListener('wheel', this.onWheel);
  }

  private getPrimaryGamepad(): Gamepad | null {
    if (typeof navigator === 'undefined' || !navigator.getGamepads) return null;
    try {
      return navigator.getGamepads().find((pad) => pad?.connected) ?? null;
    } catch {
      // A frame's permissions policy may block the Gamepad API.
      return null;
    }
  }

  private isBindingDown(action: string, binding: ActionBinding): boolean {
    return this.gamepadActions.has(action) ||
      (binding.keys?.some((code) => this.keysDown.has(code)) ?? false) ||
      (binding.mouseButtons?.some((button) => this.mouseDown.has(button)) ?? false);
  }

  private captureChanges(): void {
    // Use the last polled gamepad state so overlapping bindings act as one button.
    for (const [action, binding] of this.bindings) {
      const changed = this.isBindingDown(action, binding) !== this.currActions.has(action);
      const pending = this.pendingEdges.get(action);
      if (changed && !pending) {
        this.pendingEdges.set(action, 'single');
      } else if (!changed && pending === 'single') {
        // The action returned to its last polled state. Keep both edges until poll().
        this.pendingEdges.set(action, 'both');
      }
    }
  }

  private readonly onKeyDown = (event: KeyboardEvent): void => {
    if (event.repeat || this.keysDown.has(event.code)) return;
    this.keysDown.add(event.code);
    this.captureChanges();
  };

  private readonly onKeyUp = (event: KeyboardEvent): void => {
    if (this.keysDown.delete(event.code)) this.captureChanges();
  };

  private readonly onMouseDown = (event: MouseEvent): void => {
    this.mouseDown.add(event.button);
    this.captureChanges();
  };

  private readonly onMouseUp = (event: MouseEvent): void => {
    if (this.mouseDown.delete(event.button)) this.captureChanges();
  };

  private readonly onMouseMove = (event: MouseEvent): void => {
    this.pointerX = event.clientX;
    this.pointerY = event.clientY;
    this.deltaX += event.movementX;
    this.deltaY += event.movementY;
  };

  private readonly onWheel = (event: WheelEvent): void => {
    this.wheelDeltaY += event.deltaY;
  };

  private readonly onBlur = (): void => {
    this.keysDown.clear();
    this.mouseDown.clear();
    this.pendingEdges.clear();
  };
}
