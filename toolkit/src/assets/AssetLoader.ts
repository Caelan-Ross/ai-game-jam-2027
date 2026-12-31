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

export class AssetLoader {
  private readonly cache = new Map<string, unknown>();

  async loadManifest(
    entries: readonly AssetManifestEntry[],
    onProgress?: (progress: LoadProgress) => void,
    signal?: AbortSignal,
  ): Promise<void> {
    const total = entries.length;
    let loaded = 0;

    await Promise.all(
      entries.map(async (entry) => {
        const asset = await this.loadOne(entry, signal);
        this.cache.set(entry.id, asset);
        loaded += 1;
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
    if (entry.kind === 'image') {
      return this.loadImage(entry.url);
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

  private loadImage(url: string): Promise<HTMLImageElement> {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error(`Failed to load image: ${url}`));
      img.src = url;
    });
  }
}
