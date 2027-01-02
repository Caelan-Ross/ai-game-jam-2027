import { afterEach, describe, expect, it, vi } from 'vitest';

async function flags(env?: string) {
  vi.stubEnv('VITE_DEV_SPACES', env);
  vi.resetModules();
  return import('../../src/config/devFlags');
}

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

describe('developer spaces', () => {
  it('ignores direct space requests and non-opt-in values by default', async () => {
    const { isDevSpacesEnabled, resolveInitialSpace } = await flags();
    for (const search of ['', '?space=range', '?space=annex', '?dev', '?dev=0', '?dev=false',
      '?dev=yes&space=annex', '?dev=TRUE&space=range', '?dev=2', '?other=dev=1']) {
      expect(isDevSpacesEnabled(search), search).toBe(false);
      expect(resolveInitialSpace(search), search).toBe('demo');
    }
  });

  it.each(['1', 'true'])('accepts dev=%s and selects only known spaces', async value => {
    const { isDevSpacesEnabled, resolveInitialSpace } = await flags();
    const search = '?detail=2x&dev=' + value;
    expect(isDevSpacesEnabled(search)).toBe(true);
    expect(resolveInitialSpace(search)).toBe('demo');
    expect(resolveInitialSpace(search + '&space=unknown')).toBe('demo');
    expect(resolveInitialSpace(search + '&space=range')).toBe('range');
    expect(resolveInitialSpace('?space=annex&dev=' + value)).toBe('annex');
  });

  it.each(['1', 'true', '', '0', 'false', 'yes', 'TRUE'])('checks VITE_DEV_SPACES="%s"', async value => {
    const { isDevSpacesEnabled, resolveInitialSpace } = await flags(value);
    const enabled = value === '1' || value === 'true';
    expect(isDevSpacesEnabled('')).toBe(enabled);
    expect(resolveInitialSpace('')).toBe('demo');
    expect(resolveInitialSpace('?space=range')).toBe(enabled ? 'range' : 'demo');
    expect(resolveInitialSpace('?space=annex')).toBe(enabled ? 'annex' : 'demo');
  });
});
