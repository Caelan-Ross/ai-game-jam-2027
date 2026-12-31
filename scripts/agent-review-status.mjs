import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { loadAppConfig, mintInstallationToken, validateRepository } from './github-app-auth.mjs';

export const REVIEW_CONTEXTS = Object.freeze({
  neon: 'agent-review/neon',
  astra: 'agent-review/astra',
});

const completedStates = ['success', 'failure', 'error'];

export function reviewEventForVerdict(verdict) {
  if (verdict === 'approve') return 'APPROVE';
  if (verdict === 'request-changes') return 'REQUEST_CHANGES';
  throw new Error('Expected --verdict approve or request-changes');
}

export function formatDescription(text) {
  const line = text.replace(/\s+/gu, ' ').trim();
  // Drop a dangling high surrogate if the limit splits a Unicode character.
  return line.slice(0, 140).replace(/[\uD800-\uDBFF]$/, '').trimEnd();
}

export function requiredReviewersForPr(pr) {
  if (pr.isDraft || pr.isCrossRepository) return [];
  if (pr.baseRefName === 'uat') return ['neon'];
  if (pr.baseRefName === 'main' && pr.headRefName === 'uat') return ['neon', 'astra'];
  return [];
}

export function needsDispatch(statusEntry, nowMs, staleMinutes = 30) {
  if (!statusEntry) return { needed: true, reason: 'missing' };
  if (completedStates.includes(statusEntry.state)) return { needed: false, reason: 'completed' };
  if (statusEntry.state !== 'pending') throw new Error('Unexpected commit status state');
  if (!statusEntry.description?.startsWith('In progress:')) {
    return { needed: true, reason: 'queued' };
  }
  const ageMs = nowMs - Date.parse(statusEntry.updated_at);
  return ageMs < staleMinutes * 60_000
    ? { needed: false, reason: 'in_progress' }
    : { needed: true, reason: 'stale_in_progress' };
}

// Each SHA maps to the statuses array from GitHub's combined status endpoint.
export function computePendingReviews(prs, statusesBySha, options = {}) {
  const { nowMs = Date.now(), staleMinutes } = options;
  const tasks = [];
  for (const pr of prs) {
    const headSha = pr.headRefOid;
    for (const reviewer of requiredReviewersForPr(pr)) {
      const context = REVIEW_CONTEXTS[reviewer];
      const entry = statusesBySha[headSha]?.find((status) => status.context === context);
      const { needed, reason } = needsDispatch(entry, nowMs, staleMinutes);
      if (needed) {
        tasks.push({
          prNumber: pr.number,
          prUrl: pr.url,
          title: pr.title,
          baseRef: pr.baseRefName,
          headRef: pr.headRefName,
          headSha,
          reviewer,
          context,
          reason,
        });
      }
    }
  }
  return tasks;
}

function gh(...args) {
  const output = execFileSync('gh', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] });
  return JSON.parse(output);
}

function repository(name) {
  return validateRepository(name ?? gh('repo', 'view', '--json', 'nameWithOwner').nameWithOwner);
}

function validateReviewTarget({ sha, reviewer }) {
  if (!/^[0-9a-f]{7,40}$/i.test(sha)) throw new Error('Expected --sha with 7–40 hex digits');
  if (!Object.hasOwn(REVIEW_CONTEXTS, reviewer)) throw new Error('Expected --reviewer neon or astra');
}

async function post(repo, endpoint, payload, { requireReviewer = false } = {}) {
  let token = process.env.REVIEWER_GH_TOKEN || process.env.GH_TOKEN;
  if (!token) {
    const config = loadAppConfig();
    if (config) token = (await mintInstallationToken(config, { repo })).token;
  }
  if (requireReviewer && !token) {
    throw new Error('Review requires the reviewer GitHub App, REVIEWER_GH_TOKEN or GH_TOKEN');
  }
  const output = execFileSync('gh', ['api', '-X', 'POST', `repos/${repo}/${endpoint}`, '--input', '-'], {
    encoding: 'utf8',
    input: JSON.stringify(payload),
    env: token ? { ...process.env, GH_TOKEN: token } : process.env,
    stdio: ['pipe', 'pipe', 'inherit'],
  });
  return JSON.parse(output);
}

function pending(args) {
  const { values } = parseArgs({
    args,
    options: { repo: { type: 'string' }, 'stale-minutes': { type: 'string', default: '30' } },
  });
  const staleMinutes = Number(values['stale-minutes']);
  if (!Number.isFinite(staleMinutes) || staleMinutes <= 0) {
    throw new Error('Expected a positive --stale-minutes value');
  }
  const repo = repository(values.repo);
  const prs = gh('pr', 'list', '--repo', repo, '--state', 'open', '--limit', '50', '--json',
    'number,url,title,headRefName,baseRefName,headRefOid,isDraft,isCrossRepository');
  const statusesBySha = {};
  for (const pr of prs) {
    const sha = pr.headRefOid;
    if (!requiredReviewersForPr(pr).length || statusesBySha[sha]) continue;
    const pages = gh('api', `repos/${repo}/commits/${sha}/status`, '--paginate', '--slurp');
    statusesBySha[sha] = pages.flatMap((page) => page.statuses);
  }
  const nowMs = Date.now();
  const tasks = computePendingReviews(prs, statusesBySha, { nowMs, staleMinutes });
  return { repo, checkedAt: new Date(nowMs).toISOString(), tasks };
}

async function setStatus(args) {
  const { values } = parseArgs({
    args,
    options: {
      repo: { type: 'string' },
      sha: { type: 'string' },
      reviewer: { type: 'string' },
      state: { type: 'string' },
      description: { type: 'string' },
      'target-url': { type: 'string' },
    },
  });
  const { sha, reviewer, state } = values;
  validateReviewTarget(values);
  if (state !== 'pending' && !completedStates.includes(state)) {
    throw new Error('Expected --state pending, success, failure or error');
  }
  const description = formatDescription(values.description ?? '');
  if (!description) throw new Error('Expected non-empty --description');
  const repo = repository(values.repo);
  const context = REVIEW_CONTEXTS[reviewer];
  await post(repo, `statuses/${sha}`, {
    state, context, description, target_url: values['target-url'] || undefined,
  });
  return { repo, sha, context, state };
}

async function review(args) {
  const { values } = parseArgs({
    args,
    options: {
      repo: { type: 'string' },
      pr: { type: 'string' },
      sha: { type: 'string' },
      reviewer: { type: 'string' },
      verdict: { type: 'string' },
      body: { type: 'string' },
      'body-file': { type: 'string' },
    },
  });
  const { sha, reviewer } = values;
  const repo = validateRepository(values.repo);
  const pr = Number(values.pr);
  if (!/^[1-9]\d*$/.test(values.pr) || !Number.isSafeInteger(pr)) {
    throw new Error('Expected a positive integer --pr');
  }
  validateReviewTarget(values);
  const event = reviewEventForVerdict(values.verdict);
  if ((values.body === undefined) === (values['body-file'] === undefined)) {
    throw new Error('Expected exactly one of --body or --body-file');
  }
  const body = values.body ?? readFileSync(values['body-file'], 'utf8');
  if (!body.trim()) throw new Error('Expected a non-empty review body');
  const result = await post(repo, `pulls/${pr}/reviews`, { commit_id: sha, event, body }, { requireReviewer: true });
  return {
    repo, pr, sha, reviewer, event,
    reviewId: result.id, reviewUrl: result.html_url, author: result.user.login,
  };
}

if (import.meta.main) {
  try {
    const [, , command, ...args] = process.argv;
    if (command === 'pending') console.log(JSON.stringify(pending(args)));
    else if (command === 'set') console.log(JSON.stringify(await setStatus(args)));
    else if (command === 'review') console.log(JSON.stringify(await review(args)));
    else throw new Error('Expected subcommand pending, set or review');
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
