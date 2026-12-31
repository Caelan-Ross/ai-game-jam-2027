import { describe, expect, it } from 'vitest';
// @ts-expect-error TS7016: The standalone Node CLI is plain ESM outside the TypeScript project.
import * as review from '../../scripts/agent-review-status.mjs';

const { computePendingReviews, formatDescription, needsDispatch, requiredReviewersForPr, REVIEW_CONTEXTS } = review;

const nowMs = Date.parse('2027-01-05T13:00:00Z');
const feature = {
  number: 1,
  url: 'https://github.com/example/project/pull/1',
  title: 'Update tooling',
  headRefOid: 'a'.repeat(40),
  headRefName: 'feature/tooling',
  baseRefName: 'uat',
  isDraft: false,
  isCrossRepository: false,
};
const rc = {
  ...feature,
  number: 2,
  url: 'https://github.com/example/project/pull/2',
  title: 'Release candidate',
  headRefOid: 'b'.repeat(40),
  headRefName: 'uat',
  baseRefName: 'main',
};
const claim = {
  state: 'pending',
  description: 'In progress: review 123',
  updated_at: '2027-01-05T12:40:00Z',
};

describe('formatDescription', () => {
  it('turns multiline text into a trimmed single line', () => {
    expect(formatDescription('  First \r\n  second\nthird  ')).toBe('First second third');
  });

  it('caps descriptions at 140 without splitting a surrogate pair', () => {
    expect(formatDescription('x'.repeat(141))).toBe('x'.repeat(140));
    expect(formatDescription('x'.repeat(139) + '🔍')).toBe('x'.repeat(139));
  });
});

describe('requiredReviewersForPr', () => {
  it('skips drafts for either target', () => {
    for (const pr of [feature, rc]) expect(requiredReviewersForPr({ ...pr, isDraft: true })).toEqual([]);
  });

  it('rejects forks even when a fork branch is named uat', () => {
    for (const pr of [feature, rc]) {
      expect(requiredReviewersForPr({ ...pr, isCrossRepository: true })).toEqual([]);
    }
  });

  it('requires only Neon for uat and both reviewers for an RC', () => {
    expect(requiredReviewersForPr(feature)).toEqual(['neon']);
    expect(requiredReviewersForPr(rc)).toEqual(['neon', 'astra']);
  });

  it('leaves invalid RC sources to rc-source-check and ignores unrelated bases', () => {
    expect(requiredReviewersForPr({ ...feature, baseRefName: 'main' })).toEqual([]);
    expect(requiredReviewersForPr({ ...feature, baseRefName: 'other' })).toEqual([]);
  });
});

describe('needsDispatch', () => {
  it('dispatches missing and queued statuses', () => {
    expect(needsDispatch(undefined, nowMs)).toEqual({ needed: true, reason: 'missing' });
    expect(needsDispatch({ state: 'pending', description: 'Queued...' }, nowMs))
      .toEqual({ needed: true, reason: 'queued' });
  });

  it('respects the claim until the configured timeout', () => {
    expect(needsDispatch(claim, nowMs)).toEqual({ needed: false, reason: 'in_progress' });
    expect(needsDispatch(claim, nowMs, 20)).toEqual({ needed: true, reason: 'stale_in_progress' });
  });

  it.each(['2027-01-05T12:29:00Z', 'invalid', undefined])('retries stale or invalid claims (%s)', (updated_at) => {
    expect(needsDispatch({ ...claim, updated_at }, nowMs))
      .toEqual({ needed: true, reason: 'stale_in_progress' });
  });

  it.each(['success', 'failure', 'error'])('leaves %s terminal for the same SHA', (state) => {
    expect(needsDispatch({ state }, nowMs)).toEqual({ needed: false, reason: 'completed' });
  });
});

describe('computePendingReviews', () => {
  it('emits only actionable tasks for the matching SHA and reviewer', () => {
    const statuses = {
      [feature.headRefOid]: [{ context: REVIEW_CONTEXTS.neon, state: 'success' }],
      [rc.headRefOid]: [{ context: REVIEW_CONTEXTS.astra, ...claim }],
    };
    const prs = [feature, rc, { ...rc, isDraft: true }, { ...rc, isCrossRepository: true }];
    const task = {
      prNumber: rc.number,
      prUrl: rc.url,
      title: rc.title,
      baseRef: 'main',
      headRef: 'uat',
      headSha: rc.headRefOid,
    };
    const neon = { ...task, reviewer: 'neon', context: 'agent-review/neon', reason: 'missing' };
    expect(computePendingReviews(prs, statuses, { nowMs })).toEqual([neon]);
    expect(computePendingReviews(prs, statuses, { nowMs, staleMinutes: 10 })).toEqual([
      neon,
      { ...task, reviewer: 'astra', context: 'agent-review/astra', reason: 'stale_in_progress' },
    ]);
  });
});

describe('reviewEventForVerdict', () => {
  it('maps both verdicts to native review events', () => {
    expect(review.reviewEventForVerdict('approve')).toBe('APPROVE');
    expect(review.reviewEventForVerdict('request-changes')).toBe('REQUEST_CHANGES');
  });

  it.each(['comment', 'APPROVE', '', undefined])('rejects unsupported verdict %s', (verdict) => {
    expect(() => review.reviewEventForVerdict(verdict)).toThrow(/--verdict/);
  });
});
