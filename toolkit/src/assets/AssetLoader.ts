/**
 * Generic browser asset preloader with progress reporting and abort support.
 */
export type AssetKind = 'json' | 'text' | 'arrayBuffer' | 'blob' | 'image';

export interface AssetManifestEntry {
  id: string;
  url: string;
  kind: AssetKind;
}

export interface LoadProgress {
  loaded: number;
  total: number;
  ratio: number;
  lastId: string;
}

function abortReason(signal?: AbortSignal): unknown {
  return signal?.reason ?? new DOMException('Aborted', 'AbortError');
}

function throwIfAborted(signal?: AbortSignal): void {
  if (signal?.aborted) throw abortReason(signal);
}

export class AssetLoader {
  private readonly cache = new Map<string, unknown>();

  async loadManifest(
    entries: readonly AssetManifestEntry[],
    onProgress?: (progress: LoadProgress) => void,
    signal?: AbortSignal,
  ): Promise<void> {
    throwIfAborted(signal);
    const total = entries.length;
    let loaded = 0;

    await Promise.all(
      entries.map(async (entry) => {
        const asset = await this.loadOne(entry, signal);
        throwIfAborted(signal);
        this.cache.set(entry.id, asset);
        loaded += 1;
        throwIfAborted(signal);
        onProgress?.({
          loaded,
          total,
          ratio: total > 0 ? loaded / total : 1,
          lastId: entry.id,
        });
      }),
    );
  }

  get<T>(id: string): T {
    if (!this.cache.has(id)) {
      throw new Error(`Asset "${id}" has not been loaded.`);
    }
    return this.cache.get(id) as T;
  }

  has(id: string): boolean {
    return this.cache.has(id);
  }

  clear(): void {
    this.cache.clear();
  }

  private async loadOne(entry: AssetManifestEntry, signal?: AbortSignal): Promise<unknown> {
    throwIfAborted(signal);
    if (entry.kind === 'image') {
      return this.loadImage(entry.url, signal);
    }

    const response = await fetch(entry.url, { signal });
    if (!response.ok) {
      throw new Error(`Failed to load asset "${entry.id}" from ${entry.url} (${response.status})`);
    }

    switch (entry.kind) {
      case 'json':
        return response.json();
      case 'text':
        return response.text();
      case 'arrayBuffer':
        return response.arrayBuffer();
      case 'blob':
        return response.blob();
    }
  }

  private loadImage(url: string, signal?: AbortSignal): Promise<HTMLImageElement> {
    return new Promise((resolve, reject) => {
      const img = new Image();
      const cleanup = () => {
        img.onload = null;
        img.onerror = null;
        signal?.removeEventListener('abort', onAbort);
      };
      const onAbort = () => {
        cleanup();
        img.src = '';
        reject(abortReason(signal));
      };
      img.onload = () => {
        cleanup();
        resolve(img);
      };
      img.onerror = () => {
        cleanup();
        reject(new Error(`Failed to load image: ${url}`));
      };
      signal?.addEventListener('abort', onAbort, { once: true });
      img.src = url;
    });
  }
}
