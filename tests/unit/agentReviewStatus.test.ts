import { spawnSync } from 'node:child_process';
import { afterEach, describe, expect, it, vi } from 'vitest';
// @ts-expect-error TS7016: The standalone Node CLI is plain ESM outside the TypeScript project.
import * as review from '../../scripts/agent-review-status.mjs';

const {
  computePendingReviews, formatDescription, needsDispatch, requiredReviewersForPr,
  REVIEW_CONTEXTS, QUEUE_CONTEXTS, runCli,
} = review;

const repo = 'example/project';
const creator = { login: 'ai-game-jam-2027-reviewer[bot]' };
const completed = { context: REVIEW_CONTEXTS.neon, state: 'success', creator };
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
    expect(needsDispatch({ ...completed, state }, nowMs)).toEqual({ needed: false, reason: 'completed' });
    expect(needsDispatch({ state, context: REVIEW_CONTEXTS.neon }, nowMs)).toEqual({ needed: true, reason: 'missing' });
  });
});

describe('computePendingReviews', () => {
  it('emits only actionable tasks for the matching SHA and reviewer', () => {
    const statuses = {
      [feature.headRefOid]: [completed],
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

  function tasks(entries: unknown[], options = {}) {
    return computePendingReviews([feature], { [feature.headRefOid]: entries }, { nowMs, ...options });
  }

  it.each(['success', 'failure', 'error'])('ignores untrusted %s verdicts and keeps the last App verdict', (state) => {
    for (const creator of [undefined, null, {}, { login: 'Caelan-Ross' }, { login: 'github-actions[bot]' }]) {
      const untrusted = { ...completed, state, creator };
      expect(tasks([untrusted])).toMatchObject([{ reason: 'missing' }]);
      expect(tasks([untrusted, completed])).toEqual([]);
    }
    expect(tasks([{ ...completed, context: QUEUE_CONTEXTS.neon, state }])).toMatchObject([{ reason: 'missing' }]);
    expect(tasks([{ ...completed, state }])).toEqual([]);
  });

  it('supports an explicit creator allowlist without trusting null creators', () => {
    const options = { trustedCreators: ['other[bot]'] };
    const status = { ...completed, creator: { login: 'other[bot]' } };
    expect(tasks([status], options)).toEqual([]);
    expect(tasks([completed], options)).toHaveLength(1);
    expect(tasks([{ ...completed, creator: null }], options)).toHaveLength(1);
    expect(needsDispatch(status, nowMs, 30, options)).toMatchObject({ needed: false });
  });

  const active = { ...claim, context: QUEUE_CONTEXTS.neon };
  const expired = { ...active, updated_at: '2027-01-05T12:30:00Z' };
  const retry = { ...active, description: 'Queued for retry' };
  const resolved = { ...completed, context: QUEUE_CONTEXTS.neon, description: 'Review published: approved' };

  it('requires a trusted verdict even when the App or another account reports queue success', () => {
    const spoof = { login: 'other' };
    expect(tasks([resolved])).toMatchObject([{ reason: 'missing' }]);
    expect(tasks([{ ...resolved, creator: spoof }, { ...completed, creator: spoof }]))
      .toMatchObject([{ reason: 'missing' }]);
  });

  it('reopens a resolved queue, holds the new claim for 30 minutes and closes it on republication', () => {
    const published = [{ ...resolved, description: 'Review published: changes requested' }, { ...completed, state: 'failure' }];
    expect(tasks(published)).toEqual([]);
    expect(tasks([retry, ...published])).toMatchObject([{ reason: 'queued' }]);
    const claimed = [expired, retry, ...published];
    expect(tasks(claimed, { nowMs: nowMs - 1 })).toEqual([]);
    expect(tasks(claimed)).toMatchObject([{ reason: 'stale_in_progress' }]);
    expect(tasks([resolved, completed, ...claimed])).toEqual([]);
  });

  it('prefers queue claims, falls back to legacy claims and expires at 30 minutes', () => {
    const legacy = { ...claim, context: REVIEW_CONTEXTS.neon };
    expect(tasks([legacy])).toEqual([]);
    expect(tasks([active])).toEqual([]);
    expect(tasks([expired, legacy])).toMatchObject([{ reason: 'stale_in_progress' }]);
    expect(tasks([retry, legacy])).toMatchObject([{ reason: 'queued' }]);
    expect(tasks([{ ...completed, creator: null }, active])).toEqual([]);
  });

  it('only reopens a completed verdict for an explicit newer retry and tracks subsequent claims', () => {
    const failed = { ...completed, state: 'failure' };
    expect(tasks([failed, expired, retry])).toEqual([]);
    expect(tasks([expired, failed])).toEqual([]);
    expect(tasks([retry, failed])).toMatchObject([{ reason: 'queued' }]);
    expect(tasks([active, retry, failed])).toEqual([]);
    expect(tasks([expired, retry, failed])).toMatchObject([{ reason: 'stale_in_progress' }]);
    expect(tasks([completed, expired, retry, failed])).toEqual([]);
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

function restPull(pr = feature) {
  return {
    state: 'open', draft: pr.isDraft, number: pr.number, html_url: pr.url, title: pr.title,
    base: { ref: pr.baseRefName, repo: { full_name: repo } },
    head: { ref: pr.headRefName, sha: pr.headRefOid, repo: { full_name: repo } },
  };
}

function verdictFor(pr = feature, reviewer = 'neon') {
  return {
    pr: pr.number, repo, baseRef: pr.baseRefName, headRef: pr.headRefName, headSha: pr.headRefOid,
    reviewer, verdict: 'approve', summary: 'Checks\npassed', body: 'Detailed review',
  };
}

const live = restPull();
const verdict = verdictFor();
const neon = verdictFor(rc);
const astra = { ...verdictFor(rc, 'astra'), verdict: 'request-changes', summary: 'Check failed' };
const nativeReview = { id: 42, html_url: `${feature.url}#pullrequestreview-42`, user: creator };
const statusResponse = { creator };
const target = ['--repo', repo, '--reviewer', 'neon', '--sha', feature.headRefOid];
const setArgs = ['set', ...target, '--state', 'success', '--description', 'Checks passed'];
const reviewArgs = ['review', ...target, '--pr', '1', '--verdict', 'approve', '--body', verdict.body];
const publishArgs = ['publish', '--verdict-file', 'neon.json'];
const batchArgs = ['publish', '--verdict-files', 'neon.json', 'astra.json'];

function mocks(input: unknown = verdict) {
  return {
    now: () => nowMs,
    execFileSync: vi.fn<(bin: string, args: string[], options: { input?: string }) => string>(() => {
      throw new Error('Unexpected gh call');
    }),
    readFileSync: vi.fn<(path: string | number, encoding: string) => string>(() => JSON.stringify(input)),
    loadAppConfig: vi.fn<() => { repository: string } | null>(() => ({ repository: repo })),
    mintInstallationToken: vi.fn(async () => ({ token: 'installation-only' })),
    fetchImpl: vi.fn<typeof fetch>(),
  };
}

function apiCalls(deps: ReturnType<typeof mocks>) {
  return deps.fetchImpl.mock.calls.map(([url, init]) => ({
    url, method: init?.method, body: init?.body === undefined ? undefined : JSON.parse(String(init.body)),
  }));
}

afterEach(() => { vi.unstubAllEnvs(); });

describe('pending CLI', () => {
  const list = ['api', `repos/${repo}/pulls?state=open&per_page=100`, '--paginate', '--slurp'];
  const statuses = (sha: string) => ['api', `repos/${repo}/commits/${sha}/statuses?per_page=100`, '--paginate', '--slurp'];

  it('paginates open PRs and creator-bearing status history, deduplicating shared SHAs', async () => {
    const deps = mocks();
    const page1 = Array.from({ length: 100 }, (_, i) => ({ ...live, number: i + 1 }));
    const page2 = [
      { ...restPull(rc), number: 101 },
      { ...live, draft: true }, { ...live, head: { ...live.head, repo: null } },
      { ...live, head: { ...live.head, repo: { full_name: 'fork/project' } } },
    ];
    deps.execFileSync
      .mockReturnValueOnce(JSON.stringify({ nameWithOwner: repo }))
      .mockReturnValueOnce(JSON.stringify([page1, page2]))
      .mockReturnValueOnce(JSON.stringify([[{ ...completed, creator: null }], [completed]]))
      .mockReturnValueOnce(JSON.stringify([[{ ...completed, creator: { login: 'Caelan-Ross' } }]]));
    const result = await runCli(['pending'], deps);
    expect(deps.execFileSync.mock.calls.map(([, args]) => args)).toEqual([
      ['repo', 'view', '--json', 'nameWithOwner'], list, statuses(feature.headRefOid), statuses(rc.headRefOid),
    ]);
    expect(result).toMatchObject({
      repo, checkedAt: new Date(nowMs).toISOString(),
      tasks: [{ prNumber: 101, reviewer: 'neon' }, { prNumber: 101, reviewer: 'astra' }],
    });
    expect(deps.loadAppConfig).not.toHaveBeenCalled();
  });

  it.each([
    ['--pr', '2'], ['--sha', rc.headRefOid.toUpperCase()], ['--pr', '2', '--sha', rc.headRefOid],
  ])('filters by %s before fetching statuses', async (...filters) => {
    const deps = mocks();
    deps.execFileSync.mockReturnValueOnce(JSON.stringify([[live], [restPull(rc)]])).mockReturnValueOnce('[[]]');
    const { tasks } = await runCli(['pending', '--repo', repo, ...filters], deps);
    expect(tasks).toMatchObject([{ prNumber: 2, reviewer: 'neon' }, { prNumber: 2, reviewer: 'astra' }]);
    expect(deps.execFileSync.mock.calls.map(([, args]) => args)).toEqual([list, statuses(rc.headRefOid)]);
  });

  it('ignores a delivery superseded by a new head', async () => {
    const deps = mocks();
    deps.execFileSync.mockReturnValueOnce(JSON.stringify([[live, restPull(rc)]]));
    const args = ['pending', '--repo', repo, '--pr', '1', '--sha', rc.headRefOid];
    await expect(runCli(args, deps)).resolves.toMatchObject({ tasks: [] });
    expect(deps.execFileSync).toHaveBeenCalledTimes(1);
  });

  it.each([['--sha', 'abc1234'], ['--pr', '0'], ['--pr', '1.5'], ['--stale-minutes', '0']])(
    'rejects invalid filter %s %s', async (...filters) => {
      const deps = mocks();
      await expect(runCli(['pending', '--repo', repo, ...filters], deps)).rejects.toThrow(/Expected/);
      expect(deps.execFileSync).not.toHaveBeenCalled();
    },
  );
});

describe('queue and target validation', () => {
  it.each([
    { command: 'claim', flags: ['--run-id', 'job\n123'], description: 'In progress: job 123' },
    { command: 'requeue', flags: [], description: 'Queued for retry' },
  ])('posts $command only to the queue without using the App', async ({ command, flags, description }) => {
    const deps = mocks();
    deps.execFileSync.mockReturnValue('{}');
    const result = await runCli([command, ...target, ...flags], deps);
    expect(result).toEqual({ repo, sha: feature.headRefOid, context: 'agent-review-queue/neon', state: 'pending' });
    const [bin, args, options] = deps.execFileSync.mock.calls[0];
    expect(bin).toBe('gh');
    expect(args).toEqual(['api', '-X', 'POST', `repos/${repo}/statuses/${feature.headRefOid}`, '--input', '-']);
    expect(JSON.parse(String(options.input))).toEqual({ context: QUEUE_CONTEXTS.neon, state: 'pending', description });
    expect(deps.loadAppConfig).not.toHaveBeenCalled();
    expect(deps.fetchImpl).not.toHaveBeenCalled();
  });

  it.each(['a'.repeat(7), 'a'.repeat(39), 'b'.repeat(41), 'z'.repeat(40)])(
    'requires full 40-digit hex SHAs on every write (%s)', async (headSha) => {
      const deps = mocks({ ...verdict, headSha });
      for (const args of [setArgs, reviewArgs, ['claim', ...target, '--run-id', '1'], ['requeue', ...target], publishArgs]) {
        await expect(runCli(args.map((arg) => arg === feature.headRefOid ? headSha : arg), deps))
          .rejects.toThrow(/40 hex/);
      }
      expect(deps.execFileSync).not.toHaveBeenCalled();
      expect(deps.loadAppConfig).not.toHaveBeenCalled();
      expect(deps.fetchImpl).not.toHaveBeenCalled();
    },
  );

  it('rejects pending on required contexts, empty claims and unknown reviewers', async () => {
    const deps = mocks();
    await expect(runCli(['set', ...target, '--state', 'pending', '--description', 'Queued'], deps)).rejects.toThrow(/state/);
    await expect(runCli(['claim', ...target, '--run-id', ' '], deps)).rejects.toThrow(/run-id/);
    await expect(runCli(['requeue', ...target.map((arg) => arg === 'neon' ? 'constructor' : arg)], deps))
      .rejects.toThrow(/reviewer/);
    expect(deps.execFileSync).not.toHaveBeenCalled();
    expect(deps.loadAppConfig).not.toHaveBeenCalled();
  });
});

describe('App-only verdict writers', () => {
  it.each([setArgs, reviewArgs, publishArgs])('fails closed for %s even with token overrides', async (...args) => {
    vi.stubEnv('GH_TOKEN', 'ambient');
    vi.stubEnv('REVIEWER_GH_TOKEN', 'override');
    const deps = mocks();
    deps.loadAppConfig.mockReturnValue(null);
    await expect(runCli(args, deps)).rejects.toThrow(/App is not configured/);
    expect(deps.execFileSync).not.toHaveBeenCalled();
    expect(deps.mintInstallationToken).not.toHaveBeenCalled();
    expect(deps.fetchImpl).not.toHaveBeenCalled();
  });

  it('fails closed in the real CLI with a missing explicit config and no gh executable', () => {
    const result = spawnSync(process.execPath, ['scripts/agent-review-status.mjs', 'publish'], {
      encoding: 'utf8', input: JSON.stringify(verdict),
      env: { PATH: '', REVIEWER_APP_CONFIG: '/dev/null/missing.json', GH_TOKEN: 'ambient', REVIEWER_GH_TOKEN: 'override' },
    });
    expect(result.status).toBe(1);
    expect(result.stdout).toBe('');
    expect(result.stderr.trim()).toBe('Cannot read GitHub App configuration');
  });

  it('does not fall back when token minting fails or returns an empty token', async () => {
    const deps = mocks();
    deps.mintInstallationToken.mockRejectedValueOnce(new Error('scope mismatch')).mockResolvedValueOnce({ token: ' ' });
    await expect(runCli(setArgs, deps)).rejects.toThrow(/scope mismatch/);
    await expect(runCli(reviewArgs, deps)).rejects.toThrow(/App token/);
    expect(deps.execFileSync).not.toHaveBeenCalled();
    expect(deps.fetchImpl).not.toHaveBeenCalled();
  });

  it.each(['success', 'failure', 'error'])('sets %s with only an App token', async (state) => {
    vi.stubEnv('GH_TOKEN', 'ambient');
    vi.stubEnv('REVIEWER_GH_TOKEN', 'override');
    const deps = mocks();
    deps.fetchImpl.mockResolvedValueOnce(Response.json(statusResponse));
    const result = await runCli(['set', ...target, '--state', state, '--description', verdict.summary,
      '--target-url', nativeReview.html_url], deps);
    expect(result).toEqual({ repo, sha: feature.headRefOid, context: REVIEW_CONTEXTS.neon, state });
    expect(deps.mintInstallationToken).toHaveBeenCalledWith({ repository: repo }, { repo, fetchImpl: deps.fetchImpl });
    expect(deps.execFileSync).not.toHaveBeenCalled();
    expect(deps.fetchImpl).toHaveBeenCalledWith(`https://api.github.com/repos/${repo}/statuses/${feature.headRefOid}`, {
      method: 'POST', redirect: 'error',
      headers: expect.objectContaining({ Authorization: 'Bearer installation-only' }),
      body: JSON.stringify({ state, context: REVIEW_CONTEXTS.neon, description: 'Checks passed', target_url: nativeReview.html_url }),
    });
  });

  it('pins a native change request to the full SHA with a file body', async () => {
    const deps = mocks();
    deps.readFileSync.mockReturnValue(verdict.body);
    deps.fetchImpl.mockResolvedValueOnce(Response.json(nativeReview));
    const result = await runCli(['review', ...target, '--pr', '1', '--verdict', 'request-changes',
      '--body-file', 'review.md'], deps);
    expect(deps.readFileSync).toHaveBeenCalledWith('review.md', 'utf8');
    expect(deps.execFileSync).not.toHaveBeenCalled();
    expect(apiCalls(deps)).toEqual([{
      url: `https://api.github.com/repos/${repo}/pulls/1/reviews`, method: 'POST',
      body: { commit_id: feature.headRefOid, event: 'REQUEST_CHANGES', body: verdict.body },
    }]);
    expect(result).toMatchObject({ author: creator.login, event: 'REQUEST_CHANGES', reviewUrl: nativeReview.html_url });
  });

  it('rejects missing, ambiguous or blank review bodies before authentication', async () => {
    const deps = mocks();
    const base = reviewArgs.slice(0, -2);
    await expect(runCli(base, deps)).rejects.toThrow(/exactly one/);
    await expect(runCli([...reviewArgs, '--body-file', 'review.md'], deps)).rejects.toThrow(/exactly one/);
    await expect(runCli([...base, '--body', ' '], deps)).rejects.toThrow(/non-empty/);
    expect(deps.loadAppConfig).not.toHaveBeenCalled();
  });

  it('rejects a foreign status creator, missing review URL and HTTP errors without logging response bodies', async () => {
    const deps = mocks();
    deps.fetchImpl.mockResolvedValueOnce(Response.json({ creator: { login: 'other' } }))
      .mockResolvedValueOnce(Response.json({ user: creator })).mockResolvedValueOnce(new Response('private', { status: 403 }));
    await expect(runCli(setArgs, deps)).rejects.toThrow(/status creator/);
    await expect(runCli(reviewArgs, deps)).rejects.toThrow(/review URL/);
    await expect(runCli(reviewArgs, deps)).rejects.toThrow(/^GitHub request to pulls\/1\/reviews failed \(HTTP 403\)$/);
  });
});

describe('trusted publish CLI', () => {
  const apiRoot = `https://api.github.com/repos/${repo}`;

  it('accepts stdin and posts the UAT review, verdict and queue completion using only the App', async () => {
    vi.stubEnv('GH_TOKEN', 'ambient');
    vi.stubEnv('REVIEWER_GH_TOKEN', 'override');
    const deps = mocks();
    deps.fetchImpl.mockResolvedValueOnce(Response.json(live)).mockResolvedValueOnce(Response.json(nativeReview))
      .mockResolvedValueOnce(Response.json(live)).mockResolvedValueOnce(Response.json(statusResponse))
      .mockResolvedValueOnce(Response.json(live)).mockResolvedValueOnce(Response.json(statusResponse));
    const result = await runCli(['publish', '--repo', repo], deps);
    expect(deps.readFileSync).toHaveBeenCalledWith(0, 'utf8');
    expect(apiCalls(deps)).toEqual([
      { url: `${apiRoot}/pulls/1`, method: 'GET' },
      { url: `${apiRoot}/pulls/1/reviews`, method: 'POST',
        body: { commit_id: verdict.headSha, event: 'APPROVE', body: verdict.body } },
      { url: `${apiRoot}/pulls/1`, method: 'GET' },
      { url: `${apiRoot}/statuses/${verdict.headSha}`, method: 'POST',
        body: { state: 'success', context: REVIEW_CONTEXTS.neon, description: 'Checks passed', target_url: nativeReview.html_url } },
      { url: `${apiRoot}/pulls/1`, method: 'GET' },
      { url: `${apiRoot}/statuses/${verdict.headSha}`, method: 'POST',
        body: { state: 'success', context: QUEUE_CONTEXTS.neon, description: 'Review published: approved',
          target_url: nativeReview.html_url } },
    ]);
    for (const [, init] of deps.fetchImpl.mock.calls) {
      expect(new Headers(init?.headers).get('Authorization')).toBe('Bearer installation-only');
      expect(init?.redirect).toBe('error');
    }
    expect(result).toMatchObject([{
      reviewer: 'neon', context: REVIEW_CONTEXTS.neon, state: 'success', author: creator.login,
      repo, pr: feature.number, sha: verdict.headSha, event: 'APPROVE', reviewId: nativeReview.id, reviewUrl: nativeReview.html_url,
    }]);
    expect(deps.execFileSync).not.toHaveBeenCalled();
    expect(deps.mintInstallationToken).toHaveBeenCalledTimes(1);
  });

  it.each([
    { number: 2 }, { state: 'closed' }, { draft: true }, { draft: undefined },
    { base: { ...live.base, ref: 'main' } }, { base: { ...live.base, repo: { full_name: 'other/project' } } },
    { head: { ...live.head, sha: rc.headRefOid } }, { head: { ...live.head, ref: 'new-branch' } },
    { head: { ...live.head, repo: { full_name: 'fork/project' } } }, { head: { ...live.head, repo: null } },
  ])('blocks stale, draft, closed, fork or mismatched live state %j before writing', async (changed) => {
    const deps = mocks();
    deps.fetchImpl.mockResolvedValueOnce(Response.json({ ...live, ...changed }));
    await expect(runCli(publishArgs, deps)).rejects.toThrow(/Live pull request/);
    expect(apiCalls(deps)).toEqual([{ url: `${apiRoot}/pulls/1`, method: 'GET' }]);
  });

  it('refuses the wrong App author and stops if the PR changes after review', async () => {
    const deps = mocks();
    deps.fetchImpl.mockResolvedValueOnce(Response.json(live))
      .mockResolvedValueOnce(Response.json({ ...nativeReview, user: { login: 'Caelan-Ross' } }))
      .mockResolvedValueOnce(Response.json(live)).mockResolvedValueOnce(Response.json(nativeReview))
      .mockResolvedValueOnce(Response.json({ ...live, draft: true }));
    await expect(runCli(publishArgs, deps)).rejects.toThrow(/review author/);
    await expect(runCli(publishArgs, deps)).rejects.toThrow(/Live pull request/);
    expect(apiCalls(deps).some(({ url }) => String(url).includes('/statuses/'))).toBe(false);
  });

  it('does not link a native review returned for a different commit', async () => {
    const deps = mocks();
    deps.fetchImpl.mockResolvedValueOnce(Response.json(live))
      .mockResolvedValueOnce(Response.json({ ...nativeReview, commit_id: rc.headRefOid }));
    await expect(runCli(publishArgs, deps)).rejects.toThrow(/review SHA/);
    expect(deps.fetchImpl).toHaveBeenCalledTimes(2);
  });

  it('rejects an untrusted repository, malformed input or conflicting file options before authentication', async () => {
    const deps = mocks();
    await expect(runCli([...publishArgs, '--repo', 'other/project'], deps)).rejects.toThrow(/repository/);
    await expect(runCli([...batchArgs, '--verdict-file', 'other'], deps)).rejects.toThrow(/verdict-file/);
    deps.readFileSync.mockReturnValueOnce('private invalid input');
    await expect(runCli(publishArgs, deps)).rejects.toThrow(/^Invalid verdict JSON$/);
    expect(deps.loadAppConfig).not.toHaveBeenCalled();
  });

  it.each([
    { invalid: [] }, { invalid: [neon] }, { invalid: [astra] }, { invalid: [neon, neon] },
    { invalid: [neon, astra, neon] }, { invalid: [verdict, astra] }, { invalid: [{ ...verdict, reviewer: 'astra' }] },
    { invalid: [{ ...verdict, pr: '1' }] }, { invalid: [{ ...verdict, baseRef: 'other' }] },
    { invalid: [{ ...neon, headRef: 'feature' }, { ...astra, headRef: 'feature' }] },
    ...[{ pr: 9 }, { repo: 'fork/project' }, { headSha: feature.headRefOid }, { headRef: 'other' },
      { baseRef: 'uat' }, { verdict: 'comment' }, { body: '  ' }, { summary: '' }, { reviewer: 'constructor' }]
      .map((change) => ({ invalid: [neon, { ...astra, ...change }] })),
  ])('validates the complete batch before authenticating or publishing ($#)', async ({ invalid }) => {
    const deps = mocks(invalid);
    await expect(runCli(['publish'], deps)).rejects.toThrow();
    expect(deps.loadAppConfig).not.toHaveBeenCalled();
    expect(deps.fetchImpl).not.toHaveBeenCalled();
  });

  it('validates both RC files before sending even the first review', async () => {
    const deps = mocks(neon);
    deps.readFileSync.mockReturnValueOnce(JSON.stringify(neon)).mockReturnValueOnce(JSON.stringify({ ...astra, body: '' }));
    await expect(runCli(batchArgs, deps)).rejects.toThrow(/body/);
    expect(deps.fetchImpl).not.toHaveBeenCalled();
  });

  it('requires a separate verdict in each named RC file', async () => {
    const deps = mocks();
    deps.readFileSync.mockReturnValueOnce(JSON.stringify([neon, astra])).mockReturnValueOnce('[]');
    await expect(runCli(batchArgs, deps)).rejects.toThrow();
    await expect(runCli(batchArgs.slice(0, -1), deps)).rejects.toThrow(/verdict-files/);
    expect(deps.loadAppConfig).not.toHaveBeenCalled();
  });

  const neonUrl = `${rc.url}#pullrequestreview-43`;
  const astraUrl = `${rc.url}#pullrequestreview-44`;
  const expectedStatuses = [
    { state: 'failure', context: REVIEW_CONTEXTS.astra, description: astra.summary, target_url: astraUrl },
    { state: 'success', context: REVIEW_CONTEXTS.neon, description: 'Checks passed', target_url: neonUrl },
    { state: 'success', context: QUEUE_CONTEXTS.astra, description: 'Review published: changes requested', target_url: astraUrl },
    { state: 'success', context: QUEUE_CONTEXTS.neon, description: 'Review published: approved', target_url: neonUrl },
  ];

  function mockRcPublish(batch: typeof neon[], failure?: { position: number, response: Response }) {
    const deps = mocks();
    for (const item of batch) {
      deps.readFileSync.mockReturnValueOnce(JSON.stringify(item));
      const html_url = item.reviewer === 'neon' ? neonUrl : astraUrl;
      deps.fetchImpl.mockResolvedValueOnce(Response.json(restPull(rc)))
        .mockResolvedValueOnce(Response.json({ ...nativeReview, html_url }));
    }
    for (const position of [1, 2, 3, 4]) {
      deps.fetchImpl.mockResolvedValueOnce(Response.json(restPull(rc)))
        .mockResolvedValueOnce(position === failure?.position ? failure.response : Response.json(statusResponse));
    }
    return deps;
  }

  it.each([[neon, astra], [astra, neon]])('writes failures first with $reviewer first in the RC batch', async (first, second) => {
    const batch = [first, second];
    const deps = mockRcPublish(batch);
    const files = batch.map(item => `${item.reviewer}.json`);
    const result = await runCli(['publish', '--verdict-files', ...files], deps);
    expect(deps.readFileSync.mock.calls).toEqual(files.map(file => [file, 'utf8']));
    const check = { url: `${apiRoot}/pulls/2`, method: 'GET' };
    expect(apiCalls(deps)).toEqual([
      ...batch.flatMap(item => [check, {
        url: `${apiRoot}/pulls/2/reviews`, method: 'POST',
        body: { commit_id: rc.headRefOid, event: item.verdict === 'approve' ? 'APPROVE' : 'REQUEST_CHANGES', body: item.body },
      }]),
      ...expectedStatuses.flatMap(body => [check, { url: `${apiRoot}/statuses/${rc.headRefOid}`, method: 'POST', body }]),
    ]);
    expect(result).toMatchObject([
      { reviewer: 'astra', state: 'failure', reviewUrl: astraUrl },
      { reviewer: 'neon', state: 'success', reviewUrl: neonUrl },
    ]);
    expect(deps.mintInstallationToken).toHaveBeenCalledTimes(1);
  });

  it.each([1, 2])('stops a same-SHA retry on HTTP 503 at status POST %i without turning both gates green', async failAt => {
    const deps = mockRcPublish([neon, astra], { position: failAt, response: new Response(null, { status: 503 }) });
    await expect(runCli(batchArgs, deps)).rejects.toThrow(/statuses.*HTTP 503/);
    const attempts = apiCalls(deps).filter(({ url, method }) =>
      method === 'POST' && url === `${apiRoot}/statuses/${rc.headRefOid}`).map(({ body }) => body);
    expect(attempts).toEqual(expectedStatuses.slice(0, failAt));
    const gates = { [REVIEW_CONTEXTS.neon]: 'failure', [REVIEW_CONTEXTS.astra]: 'success' };
    for (const { context, state } of attempts.slice(0, failAt - 1)) {
      gates[context] = state;
      expect(Object.values(gates)).toContain('failure');
    }
    expect(gates).toEqual({ [REVIEW_CONTEXTS.neon]: 'failure', [REVIEW_CONTEXTS.astra]: failAt === 1 ? 'success' : 'failure' });
  });

  it.each([
    { response: new Response(null, { status: 503 }), error: /statuses.*HTTP 503/ },
    { response: Response.json({ creator: { login: 'other' } }), error: /Unexpected GitHub status creator/ },
  ])('reports a queue write failure after both required statuses ($error)', async ({ response, error }) => {
    const deps = mockRcPublish([neon, astra], { position: 3, response });
    await expect(runCli(batchArgs, deps)).rejects.toThrow(error);
    expect(apiCalls(deps).filter(({ url }) => String(url).includes('/statuses/')).map(({ body }) => body))
      .toEqual(expectedStatuses.slice(0, 3));
    expect(deps.execFileSync).not.toHaveBeenCalled();
  });

  it('leaves both RC statuses unwritten if the second review has an unknown author', async () => {
    const deps = mocks([neon, astra]);
    deps.fetchImpl.mockResolvedValueOnce(Response.json(restPull(rc))).mockResolvedValueOnce(Response.json(nativeReview))
      .mockResolvedValueOnce(Response.json(restPull(rc))).mockResolvedValueOnce(Response.json({ ...nativeReview, user: null }));
    await expect(runCli(['publish'], deps)).rejects.toThrow(/review author/);
    expect(apiCalls(deps).filter(({ method }) => method === 'POST').map(({ url }) => url))
      .toEqual([`${apiRoot}/pulls/2/reviews`, `${apiRoot}/pulls/2/reviews`]);
  });
});
