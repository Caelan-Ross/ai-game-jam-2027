import { describe, expect, it, vi } from 'vitest';
import { SaveStorage } from '@toolkit/storage/SaveStorage';

function setup() {
  const entries = new Map<string, string>();
  const localStorage = {
    setItem: vi.fn((key: string, value: string) => entries.set(key, value)),
    getItem: (key: string) => entries.get(key) ?? null,
    removeItem: (key: string) => entries.delete(key),
  };
  vi.stubGlobal('window', { localStorage });
  function failNextWrite() {
    localStorage.setItem.mockImplementationOnce(() => {
      throw new DOMException('Storage full', 'QuotaExceededError');
    });
  }
  return { entries, storage: new SaveStorage('test'), failNextWrite };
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

  it('prefers the latest snapshot over stale storage until a write succeeds', () => {
    const { storage, failNextWrite } = setup();
    const other = new SaveStorage('test');
    storage.save('key', 1, 'old');
    failNextWrite();
    expect(storage.save('key', 1, 'new')).toBe(false);
    expect(other.load('key', 1)).toBe('old');
    expect(storage.load('key', 1)).toBe('new');
    expect(storage.save('key', 1, 'recovered')).toBe(true);
    expect(other.load('key', 1)).toBe('recovered');
    other.save('key', 1, 'external');
    expect(storage.load('key', 1)).toBe('external');
  });

  it('keeps a failed first write when storage is readable but empty', () => {
    const { storage, failNextWrite, entries } = setup();
    failNextWrite();
    const data = { value: 1 };
    expect(storage.save('key', 1, data)).toBe(false);
    data.value = 2;
    expect(entries.size).toBe(0);
    expect(storage.load('key', 1)).toEqual({ value: 1 });
  });

  it('removes both a failed write and the older persistent copy', () => {
    const { storage, failNextWrite, entries } = setup();
    storage.save('key', 1, 'old');
    failNextWrite();
    storage.save('key', 1, 'new');
    storage.remove('key');
    expect(entries.has('test:key')).toBe(false);
    expect(storage.load('key', 1)).toBeNull();
  });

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
