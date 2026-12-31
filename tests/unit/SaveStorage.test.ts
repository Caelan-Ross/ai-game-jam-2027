import { describe, expect, it, vi } from 'vitest';
import { SaveStorage } from '@toolkit/storage/SaveStorage';

function setup() {
  const entries = new Map<string, string>();
  const localStorage = {
    setItem: (key: string, value: string) => entries.set(key, value),
    getItem: (key: string) => entries.get(key) ?? null,
    removeItem: (key: string) => entries.delete(key),
  };
  vi.stubGlobal('window', { localStorage });
  return { entries, storage: new SaveStorage('test') };
}

describe('SaveStorage', () => {
  it('persists a versioned timestamped snapshot across instances', () => {
    const { storage, entries } = setup();
    const data = { values: [0, 1] };
    expect(storage.save('key', 2, data)).toBe(true);
    const envelope = JSON.parse(entries.get('test:key')!);
    expect(envelope).toEqual({ version: 2, updatedAt: expect.any(String), data });
    expect(new Date(envelope.updatedAt).toISOString()).toBe(envelope.updatedAt);
    data.values.push(2);
    expect(new SaveStorage('test').load('key', 2)).toEqual({ values: [0, 1] });
  });

  it('isolates namespaces and removes only the selected key', () => {
    const { storage } = setup();
    const other = new SaveStorage('other');
    storage.save('value', 1, true);
    other.save('value', 1, false);
    storage.remove('value');
    expect(storage.load('value', 1)).toBeNull();
    expect(other.load('value', 1)).toBe(false);
  });

  it('migrates only mismatched versions and handles rejected migrations', () => {
    const { storage } = setup();
    storage.save('key', 1, 5);
    const migrate = vi.fn(() => ({ value: 5 }));
    expect(storage.load('key', 1, migrate)).toBe(5);
    expect(migrate).not.toHaveBeenCalled();
    expect(storage.load('key', 2)).toBeNull();
    expect(storage.load('key', 2, migrate)).toEqual({ value: 5 });
    expect(migrate).toHaveBeenCalledWith(1, 5);
    expect(storage.load('key', 2, () => null)).toBeNull();
    expect(storage.load('key', 2, () => { throw new Error('invalid'); })).toBeNull();
  });

  it.each(['{', 'null', '{"version":1}', '{"version":"1","data":0}'])(
    'rejects invalid envelopes (%s)',
    (raw) => {
      const { storage, entries } = setup();
      entries.set('test:key', raw);
      const migrate = vi.fn();
      expect(storage.load('key', 1, migrate)).toBeNull();
      expect(migrate).not.toHaveBeenCalled();
    },
  );

  it('falls back to instance-local memory when storage access is denied', () => {
    vi.stubGlobal('window', {
      get localStorage() { throw new DOMException('Storage disabled', 'SecurityError'); },
    });
    const storage = new SaveStorage('restricted');
    expect(storage.save('key', 1, 0)).toBe(false);
    expect(storage.load('key', 1)).toBe(0);
    expect(new SaveStorage('restricted').load('key', 1)).toBeNull();
    storage.remove('key');
    expect(storage.load('key', 1)).toBeNull();
  });
});
