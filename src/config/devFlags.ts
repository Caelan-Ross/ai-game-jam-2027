export type SpaceId = 'demo' | 'range' | 'annex';

const enabled = (value: string | null | undefined) => value === '1' || value === 'true';

export function isDevSpacesEnabled(search = window.location.search): boolean {
  return enabled(new URLSearchParams(search).get('dev')) || enabled(import.meta.env.VITE_DEV_SPACES);
}

export function resolveInitialSpace(search = window.location.search): SpaceId {
  if (!isDevSpacesEnabled(search)) return 'demo';
  const space = new URLSearchParams(search).get('space');
  return space === 'range' || space === 'annex' ? space : 'demo';
}
