import { describe, expect, it, vi } from 'vitest';
import { AssetLoader } from '@toolkit/assets/AssetLoader';

const imageEntry = { id: 'image', kind: 'image', url: '/image.png' } as const;
const textEntry = { id: 'text', kind: 'text', url: '/text' } as const;

function setup() {
  const images: MockImage[] = [];
  class MockImage {
    src = '';
    onload: (() => void) | null = null;
    onerror: (() => void) | null = null;
    constructor() {
      images.push(this);
    }
  }
  vi.stubGlobal('Image', MockImage);
  const fetch = vi.fn(async (url: string) => new Response(url === '/json' ? '{"n":1}' : 'abc'));
  vi.stubGlobal('fetch', fetch);
  const controller = new AbortController();
  return {
    loader: new AssetLoader(), images, fetch, progress: vi.fn(), controller, signal: controller.signal,
  };
}

describe('AssetLoader', () => {
  it('decodes each kind, reports completions and clears the cache', async () => {
    const { loader, images, fetch, progress, signal } = setup();
    const pending = loader.loadManifest([
      { id: 'json', kind: 'json', url: '/json' },
      textEntry,
      { id: 'buffer', kind: 'arrayBuffer', url: '/bytes' },
      { id: 'blob', kind: 'blob', url: '/blob' },
      imageEntry,
    ], progress, signal);
    expect(images[0].src).toBe(imageEntry.url);
    images[0].onload!();
    await pending;
    expect(fetch).toHaveBeenCalledTimes(4);
    expect(fetch).toHaveBeenCalledWith('/text', { signal });
    expect(loader.get('json')).toEqual({ n: 1 });
    expect(loader.get('text')).toBe('abc');
    expect(loader.get('buffer')).toEqual(new Uint8Array([97, 98, 99]).buffer);
    expect(await loader.get<Blob>('blob').text()).toBe('abc');
    expect(loader.get('image')).toBe(images[0]);
    expect(progress).toHaveBeenCalledTimes(5);
    const ids = progress.mock.calls.map(([step], index) => {
      expect(step).toMatchObject({ loaded: index + 1, total: 5, ratio: (index + 1) / 5 });
      expect(loader.has(step.lastId)).toBe(true);
      return step.lastId;
    });
    expect(ids.sort()).toEqual(['blob', 'buffer', 'image', 'json', 'text']);
    loader.clear();
    for (const id of ids) expect(loader.has(id)).toBe(false);
    expect(() => loader.get('image')).toThrow('Asset "image" has not been loaded');
  });

  it('rejects HTTP errors without caching or reporting success', async () => {
    const { loader, fetch, progress } = setup();
    fetch.mockResolvedValueOnce(new Response(null, { status: 404 }));
    await expect(loader.loadManifest([textEntry], progress)).rejects.toThrow(
      'Failed to load asset "text" from /text (404)',
    );
    expect(loader.has('text')).toBe(false);
    expect(progress).not.toHaveBeenCalled();
  });

  it('rejects broken images and detaches callbacks', async () => {
    const { loader, images, progress, signal } = setup();
    const pending = loader.loadManifest([imageEntry], progress, signal);
    images[0].onerror!();
    await expect(pending).rejects.toThrow('/image.png');
    expect(images[0].onload).toBeNull();
    expect(images[0].onerror).toBeNull();
    expect(loader.has('image')).toBe(false);
    expect(progress).not.toHaveBeenCalled();
  });

  it('starts no requests when already aborted', async () => {
    const { loader, images, fetch, progress, controller, signal } = setup();
    controller.abort();
    const pending = loader.loadManifest([imageEntry, textEntry], progress, signal);
    expect(images).toHaveLength(0);
    expect(fetch).not.toHaveBeenCalled();
    await expect(pending).rejects.toMatchObject({ name: 'AbortError' });
    expect(loader.has('image')).toBe(false);
    expect(loader.has('text')).toBe(false);
    expect(progress).not.toHaveBeenCalled();
  });

  it('cancels an in-flight image and ignores late callbacks', async () => {
    const { loader, images, progress, controller, signal } = setup();
    const pending = loader.loadManifest([imageEntry], progress, signal);
    const image = images[0];
    const lateLoad = image.onload!;
    const lateError = image.onerror!;
    controller.abort();
    lateLoad();
    lateError();
    await expect(pending).rejects.toMatchObject({ name: 'AbortError' });
    expect(image.src).toBe('');
    expect(image.onload).toBeNull();
    expect(image.onerror).toBeNull();
    expect(loader.has('image')).toBe(false);
    expect(progress).not.toHaveBeenCalled();
  });

  it('checks cancellation again between image completion and cache insertion', async () => {
    const { loader, images, progress, controller, signal } = setup();
    const pending = loader.loadManifest([imageEntry], progress, signal);
    images[0].onload!();
    const reason = new Error('Cancelled');
    controller.abort(reason);
    await expect(pending).rejects.toBe(reason);
    expect(loader.has('image')).toBe(false);
    expect(progress).not.toHaveBeenCalled();
    expect(images[0].src).toBe(imageEntry.url);
  });

  it('blocks queued completions when a progress callback aborts the manifest', async () => {
    const { loader, images, progress, controller, signal } = setup();
    progress.mockImplementationOnce(() => controller.abort());
    const pending = loader.loadManifest([
      imageEntry, { ...imageEntry, id: 'second', url: '/second.png' },
    ], progress, signal);
    images[0].onload!();
    images[1].onload!();
    await expect(pending).rejects.toMatchObject({ name: 'AbortError' });
    expect(progress).toHaveBeenCalledOnce();
    expect(loader.has('second')).toBe(false);
  });

  it('discards a late fetch result even if the transport ignores abort', async () => {
    const { loader, progress, controller, signal } = setup();
    const pending = loader.loadManifest([textEntry], progress, signal);
    controller.abort();
    await expect(pending).rejects.toMatchObject({ name: 'AbortError' });
    expect(loader.has('text')).toBe(false);
    expect(progress).not.toHaveBeenCalled();
  });
});
