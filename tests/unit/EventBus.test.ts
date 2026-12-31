import { describe, expect, it, vi } from 'vitest';
import { EventBus } from '@toolkit/events/EventBus';

type Events = { value: number; label: string };

describe('EventBus', () => {
  it('deduplicates subscriptions and supports idempotent removal', () => {
    const bus = new EventBus<Events>();
    const handler = vi.fn();
    const unsubscribe = bus.on('value', handler);
    bus.on('value', handler);
    bus.emit('label', 'other');
    bus.emit('value', 7);
    unsubscribe();
    unsubscribe();
    bus.emit('value', 8);
    expect(handler.mock.calls).toEqual([[7]]);
  });

  it('removes a once handler before nested emits and allows cancellation', () => {
    const bus = new EventBus<Events>();
    const nested = vi.fn(() => bus.emit('value', 2));
    const cancelled = vi.fn();
    bus.once('value', nested);
    const cancel = bus.once('value', cancelled);
    cancel();
    bus.emit('value', 1);
    expect(nested.mock.calls).toEqual([[1]]);
    expect(cancelled).not.toHaveBeenCalled();
  });

  it('applies listener changes to the next emission', () => {
    const bus = new EventBus<Events>();
    const initial = vi.fn();
    const replacement = vi.fn();
    bus.on('value', () => {
      bus.off('value', initial);
      bus.on('value', replacement);
    });
    bus.on('value', initial);
    bus.emit('value', 1);
    bus.emit('value', 2);
    expect(initial.mock.calls).toEqual([[1]]);
    expect(replacement.mock.calls).toEqual([[2]]);
  });

  it('clears a single event or all subscriptions', () => {
    const bus = new EventBus<Events>();
    const handler = vi.fn();
    bus.on('label', handler);
    bus.on('value', handler);
    bus.clear('value');
    bus.emit('value', 3);
    bus.emit('label', 'first');
    bus.clear();
    bus.emit('label', 'second');
    expect(handler.mock.calls).toEqual([['first']]);
  });
});
