import type { DetailTier } from './weapons';

export const DETAIL_TIERS = ['1x', '2x', '3x', '10x'] as const;
export const DEFAULT_DETAIL: DetailTier = '10x';

export function isDetailTier(value: unknown): value is DetailTier {
  return DETAIL_TIERS.some(tier => tier === value);
}

export function initialDetail(search: string): DetailTier {
  const requested = new URLSearchParams(search).get('detail');
  return isDetailTier(requested) ? requested : DEFAULT_DETAIL;
}
