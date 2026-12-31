import { execFileSync, spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
// @ts-expect-error TS7016: Standalone ESM tool outside the TypeScript project.
import { shouldRunForEvent, evaluateRcSource, computeRetargetActions } from '../../scripts/pipeline-gate-policy.mjs';
// @ts-expect-error TS7016: Standalone ESM tool outside the TypeScript project.
import { computePendingReviews, runCli, verifyLivePull } from '../../scripts/agent-review-status.mjs';
// @ts-expect-error TS7016: Standalone ESM tool outside the TypeScript project.
import { lintWorkflowContent, lintWorkflowsDir } from '../../scripts/lint-workflows.mjs';

const gates = readFileSync('.github/workflows/pipeline-gates.yml', 'utf8');
const ci = readFileSync('.github/workflows/ci.yml', 'utf8');
const repository = 'example/project';
const sha = '1'.repeat(40);
const source = { repository, headRepo: repository, baseRef: 'main', headRef: 'uat', isDraft: false };
const rc = {
  number: 17, baseRefName: 'main', headRefName: 'uat', headRefOid: sha, isDraft: false, isCrossRepository: false,
};
const creator = { login: 'ai-game-jam-2027-reviewer[bot]' };
const neon = { state: 'success', context: 'agent-review/neon', creator };
const astra = { ...neon, context: 'agent-review/astra' };
const nowMs = Date.parse('2027-01-01T13:00:00Z');

// Exercise the actual inline Bash with isolated inputs and a fake gh function.
// No repository credentials, network calls or workflow checkout are needed.
function script(job: string) {
  return gates.split(`\n  ${job}:\n`)[1].split('        run: |\n')[1].split('\n\n  #')[0]
    .split(/\n  [\w-]+:\n/)[0].replace(/^ {10}/gm, '');
}

function notices(history: unknown[], env: Record<string, string> = {}) {
  const fakeGh = `gh() {
    if [[ "$2" == -X ]]; then
      printf '%s\\n' "$*"
    else
      printf '%s\\n' "$HISTORY"
    fi
  }`;
  const output = execFileSync('bash', ['-eo', 'pipefail', '-c', fakeGh + '\n' + script('init-review-gates')], {
    encoding: 'utf8', env: {
      PATH: process.env.PATH, GITHUB_REPOSITORY: repository, GITHUB_SERVER_URL: 'https://github.com',
      PR_NUMBER: '17', UPDATED_AT: '2027-01-01T13:00:00Z', HEAD_SHA: sha, BASE_REF: 'main', HEAD_REF: 'uat',
      RETARGET: 'false', IS_DRAFT: 'false', HISTORY: JSON.stringify([history]), ...env,
    },
  });
  return output.trim().split('\n').filter(Boolean).map((line) => {
    expect(line).toContain(`api -X POST repos/${repository}/statuses/${sha} --silent -f state=pending`);
    return Object.fromEntries(line.split(' -f ').slice(1).map((field) => field.split('=')));
  });
}

describe('trusted gate policy', () => {
  it.each(['pull_request', 'pull_request_target'])('handles %s deliveries and ignores unrelated edits', (eventName) => {
    for (const action of ['opened', 'reopened', 'synchronize', 'ready_for_review']) {
      expect(shouldRunForEvent({ eventName, action })).toBe(true);
    }
    const edit = { eventName, action: 'edited' };
    expect(shouldRunForEvent({ ...edit, changes: { base: { ref: { from: 'other' } } } })).toBe(true);
    for (const changes of [undefined, { title: {} }, { body: {} }, { base: null }]) {
      expect(shouldRunForEvent({ ...edit, changes })).toBe(false);
    }
    expect(shouldRunForEvent({ eventName, action: 'closed' })).toBe(false);
    expect(shouldRunForEvent({ eventName: 'push', action: 'opened' })).toBe(false);
  });

  it('keeps the branch filters, edit guards and trust boundary aligned with the policy', () => {
    expect(gates).toContain('pull_request_target:\n');
    expect(gates).not.toMatch(/\buses:|agent-review\//);
    expect(gates).toContain("if: github.event_name == 'pull_request_target' && github.event.pull_request.base.ref == 'main'\n");
    expect(gates).toContain('github.event.pull_request.head.repo.full_name == github.repository');
    expect(gates).toContain("RETARGET: ${{ github.event.action == 'edited' && github.event.changes.base != null }}");
    expect(ci).toContain('push:\n    branches: [main, uat]');
    for (const workflow of [ci, gates]) {
      expect(workflow).toContain('types: [opened, reopened, synchronize, ready_for_review, edited]');
    }
    // Required status check jobs must never skip via a job-level edited guard.
    expect(ci).not.toContain('changes.base');
    expect(gates).toContain(
      "if: github.event_name == 'pull_request_target' && github.event.pull_request.head.repo.full_name == github.repository && (github.event.action != 'edited' || github.event.changes.base != null)\n",
    );
  });

  it.each([
    { overrides: { headRef: 'feature/x' }, allowed: false },
    { overrides: { headRepo: 'fork/project' }, allowed: false },
    { overrides: { isDraft: true }, allowed: false },
    { overrides: {}, allowed: true },
  ])('checks RC source in the helper and workflow with $overrides', ({ overrides, allowed }) => {
    const input = { ...source, ...overrides };
    expect(evaluateRcSource(input)).toEqual({ allowed, reason: expect.any(String) });
    const result = spawnSync('bash', ['-ec', script('rc-source-check')], {
      env: { HEAD_REPO: input.headRepo, HEAD_REF: input.headRef, IS_DRAFT: String(input.isDraft), GITHUB_REPOSITORY: repository },
    });
    expect(result.status).toBe(allowed ? 0 : 1);
  });

  it('rejects an unrelated RC base and skips ineligible retargets', () => {
    expect(evaluateRcSource({ ...source, baseRef: 'uat' }).allowed).toBe(false);
    for (const [oldBaseRef, newBaseRef] of [['main', 'main'], ['uat', 'staging'], ['uat', 'main']]) {
      expect(computeRetargetActions({ oldBaseRef, newBaseRef, headRef: 'feature/x', isDraft: false })).toEqual([]);
    }
  });

  it('promotes draft notices once and leaves claims alone on repeated deliveries', () => {
    const draft = notices([], { IS_DRAFT: 'true' });
    expect(draft).toHaveLength(2);
    expect(draft.every((entry) => entry.description.startsWith('Draft PR:'))).toBe(true);
    expect(notices(draft, { IS_DRAFT: 'true' })).toEqual([]);
    const ready = notices(draft);
    expect(ready.map((entry) => entry.context)).toEqual(['agent-review-queue/neon', 'agent-review-queue/astra']);
    expect(notices(ready)).toEqual([]);
    expect(notices(ready.map((entry) => ({ ...entry, description: 'In progress: test' })))).toEqual([]);
  });

  it.each([
    { newBaseRef: 'uat', headRef: 'feature/tooling', isDraft: false },
    { newBaseRef: 'main', headRef: 'uat', isDraft: false },
    { newBaseRef: 'main', headRef: 'uat', isDraft: true },
  ])('retries the correct contexts for a retarget to $newBaseRef (draft $isDraft)', (input) => {
    const env = { RETARGET: 'true', BASE_REF: input.newBaseRef, HEAD_REF: input.headRef, IS_DRAFT: String(input.isDraft) };
    const posts = notices([neon, astra], env);
    const expected = computeRetargetActions({ ...input, oldBaseRef: 'staging' });
    expect(posts).toMatchObject(expected);
    expect(posts.filter((post) => post.description === 'Queued for retry')).toHaveLength(input.newBaseRef === 'uat' ? 1 : 2);
    const history = posts.reverse().map((post) => ({
      ...post, state: 'pending', creator: { login: 'github-actions[bot]' },
    }));
    const claim = { ...history[0], description: 'In progress: new review' };
    expect(notices([claim, neon, ...history], env)).toEqual([]);
    expect(notices(history.map((post) => ({ ...post, creator: { login: 'other' } })), env)).toHaveLength(posts.length);
    const pr = { ...rc, baseRefName: input.newBaseRef, headRefName: input.headRef };
    const tasks = computePendingReviews([pr], { [sha]: [...history, neon, astra] });
    expect(tasks).toHaveLength(input.newBaseRef === 'uat' ? 1 : 2);
    if (input.isDraft) expect(computePendingReviews([{ ...pr, isDraft: true }], { [sha]: history })).toEqual([]);
  });
});

describe('dispatch and reconciliation', () => {
  it('ignores superseded verdicts and refuses publication on a changed SHA', () => {
    const old = '2'.repeat(40);
    expect(computePendingReviews([rc], { [old]: [neon, astra] })).toHaveLength(2);
    const repo = { full_name: repository };
    const live = { number: 17, state: 'open', draft: false, base: { repo, ref: 'main' }, head: { repo, ref: 'uat', sha } };
    const verdict = { ...source, repo: repository, pr: 17, headSha: sha };
    expect(() => verifyLivePull(live, verdict)).not.toThrow();
    expect(() => verifyLivePull(live, { ...verdict, headSha: old })).toThrow(/no longer matches/);
  });

  it('holds a claim until exactly 30 minutes, including after a retry', () => {
    const claim = {
      state: 'pending', context: 'agent-review-queue/neon', description: 'In progress: retry',
      updated_at: '2027-01-01T12:30:00Z',
    };
    const history = [claim, { ...claim, description: 'Queued for retry' }, neon, astra];
    expect(computePendingReviews([rc], { [sha]: history }, { nowMs: nowMs - 1 })).toEqual([]);
    expect(computePendingReviews([rc], { [sha]: history }, { nowMs })).toMatchObject([
      { reviewer: 'neon', reason: 'stale_in_progress' },
    ]);
  });

  it('preserves both published queues on ordinary deliveries and reopens them on a base change', async () => {
    const repo = { full_name: repository };
    const pull = { number: 17, state: 'open', draft: false, base: { repo, ref: 'main' }, head: { repo, ref: 'uat', sha } };
    const writes: Record<string, string>[] = [];
    const result = await runCli(['publish'], {
      readFileSync: () => JSON.stringify(['neon', 'astra'].map((reviewer) => ({
        repo: repository, pr: 17, headSha: sha, baseRef: 'main', headRef: 'uat', reviewer,
        verdict: reviewer === 'neon' ? 'approve' : 'request-changes', summary: 'Verdict', body: 'Evidence',
      }))),
      loadAppConfig: () => ({}), mintInstallationToken: () => ({ token: 'fake' }),
      fetchImpl: async (url: string, init: RequestInit) => {
        if (!init.body) return Response.json(pull);
        if (url.endsWith('/reviews')) return Response.json({ user: creator, commit_id: sha, html_url: 'https://example.org/review' });
        writes.push(JSON.parse(String(init.body)));
        return Response.json({ creator });
      },
    });
    expect(result).toMatchObject([{ state: 'failure' }, { state: 'success' }]);
    expect(writes).toMatchObject([
      { context: astra.context, state: 'failure' }, { context: neon.context, state: 'success' },
      { context: 'agent-review-queue/astra', state: 'success', description: 'Review published: changes requested' },
      { context: 'agent-review-queue/neon', state: 'success', description: 'Review published: approved' },
    ]);
    const published = writes.reverse().map(write => ({ ...write, creator }));
    expect(computePendingReviews([rc], { [sha]: published })).toEqual([]);
    // opened, ready_for_review and synchronize all run the same RETARGET=false script.
    expect(notices(published)).toEqual([]);
    const retry = notices(published, { RETARGET: 'true' });
    expect(retry).toMatchObject([
      { context: 'agent-review-queue/neon', state: 'pending', description: 'Queued for retry' },
      { context: 'agent-review-queue/astra', state: 'pending', description: 'Queued for retry' },
    ]);
    expect(computePendingReviews([rc], { [sha]: [...retry, ...published] })).toMatchObject([
      { reviewer: 'neon', reason: 'queued' }, { reviewer: 'astra', reason: 'queued' },
    ]);
  });

  it('finds an eligible PR beyond the first 100 and paginates its statuses', async () => {
    const repo = { full_name: repository };
    const pull = { number: 101, draft: false, base: { repo, ref: 'main' }, head: { repo, ref: 'uat', sha } };
    const first = Array.from({ length: 100 }, (_, i) => ({ ...pull, number: i + 1, draft: true }));
    const exec = vi.fn((_command: string, args: string[]) => {
      expect(args.slice(-2)).toEqual(['--paginate', '--slurp']);
      return JSON.stringify(args[1].includes('/pulls?') ? [first, [pull]] : [[], [neon]]);
    });
    const result = await runCli(['pending', '--repo', repository], { execFileSync: exec });
    expect(result.tasks).toMatchObject([{ prNumber: 101, reviewer: 'astra' }]);
    expect(exec).toHaveBeenCalledTimes(2);
  });
});

describe('workflow linter', () => {
  it('accepts the repository workflows', () => {
    expect(lintWorkflowsDir('.github/workflows')).toEqual([]);
    expect(lintWorkflowContent('gates.yaml', gates)).toEqual([]);
  });

  it.each([
    [ci.replace(/checkout@\w+/, 'checkout@v4'), '40-hex'],
    [ci.replace('timeout-minutes: 15', 'timeout: 15'), 'timeout-minutes'],
    [ci.replace('persist-credentials: false', 'other: false'), 'persist-credentials'],
    [ci.replace('persist-credentials: false', 'persist-credentials: true'), 'persist-credentials'],
    [ci.replace('pull_request:', 'pull_request_target:'), 'must never use actions/checkout'],
    [gates.replace('github.event.pull_request.number || ', ''), 'concurrency group'],
    [ci.replace('  checks:', '   checks:'), 'indentation'],
    [ci.replace('  checks:', '\tchecks:'), 'tabs'],
    [ci.replace('permissions:', 'other:'), 'top-level permissions'],
    [ci.replace('jobs:', 'jobs:\njobs:'), 'duplicate key'],
    [ci.replace('on:', 'on: [push'), 'malformed YAML'],
    [ci.replace('      - run: npm ci', '      - name: |\n          Install\n        uses: owner/repo@main'), '40-hex'],
    [ci.replace('      - run: npm ci', '      - name: empty'), 'exactly one'],
    [ci.replace('      - run: npm ci', '      - run: npm ci\n        uses: owner/repo@main'), 'exactly one'],
  ])('reports violation %# at a source line', (workflow, issue) => {
    const errors = lintWorkflowContent('bad.yml', workflow);
    expect(errors).toContainEqual(expect.stringContaining(issue));
    expect(errors[0]).toMatch(/^bad\.yml:\d+: /);
  });
});
