/**
 * Safe versioned JSON storage wrapper around localStorage with in-memory fallback
 * (useful inside restricted itch.io sandboxed iframes where storage access may throw).
 */
export interface SaveEnvelope<T> {
  version: number;
  updatedAt: string;
  data: T;
}

export class SaveStorage {
  private readonly namespace: string;
  private readonly memoryFallback = new Map<string, string>();

  constructor(namespace: string) {
    this.namespace = namespace;
  }

  save<T>(key: string, version: number, data: T): boolean {
    const envelope: SaveEnvelope<T> = {
      version,
      updatedAt: new Date().toISOString(),
      data,
    };
    const serialized = JSON.stringify(envelope);
    const fullKey = this.prefixedKey(key);

    try {
      window.localStorage.setItem(fullKey, serialized);
      return true;
    } catch {
      this.memoryFallback.set(fullKey, serialized);
      return false;
    }
  }

  load<T>(
    key: string,
    expectedVersion: number,
    migrate?: (oldVersion: number, rawData: unknown) => T | null,
  ): T | null {
    const fullKey = this.prefixedKey(key);
    let raw: string | null = null;

    try {
      raw = window.localStorage.getItem(fullKey);
    } catch {
      raw = this.memoryFallback.get(fullKey) ?? null;
    }

    if (!raw) return null;

    try {
      const parsed = JSON.parse(raw) as Partial<SaveEnvelope<T>>;
      if (typeof parsed.version !== 'number' || !('data' in parsed)) {
        return null;
      }
      if (parsed.version === expectedVersion) {
        return parsed.data as T;
      }
      return migrate ? migrate(parsed.version, parsed.data) : null;
    } catch {
      return null;
    }
  }

  remove(key: string): void {
    const fullKey = this.prefixedKey(key);
    this.memoryFallback.delete(fullKey);
    try {
      window.localStorage.removeItem(fullKey);
    } catch {
      // Ignore storage access errors in sandboxed frames
    }
  }

  private prefixedKey(key: string): string {
    return `${this.namespace}:${key}`;
  }
}
