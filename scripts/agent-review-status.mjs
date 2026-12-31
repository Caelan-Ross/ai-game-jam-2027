import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { loadAppConfig, mintInstallationToken, validateRepository } from './github-app-auth.mjs';

export const REVIEW_CONTEXTS = Object.freeze({
  neon: 'agent-review/neon',
  astra: 'agent-review/astra',
});

export const QUEUE_CONTEXTS = Object.freeze({
  neon: 'agent-review-queue/neon',
  astra: 'agent-review-queue/astra',
});

const reviewerLogin = 'ai-game-jam-2027-reviewer[bot]';
const defaultCreators = [reviewerLogin];
const completedStates = ['success', 'failure', 'error'];
const retryDescription = 'Queued for retry';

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
  if (pr.isDraft !== false || pr.isCrossRepository !== false) return [];
  if (pr.baseRefName === 'uat') return ['neon'];
  if (pr.baseRefName === 'main' && pr.headRefName === 'uat') return ['neon', 'astra'];
  return [];
}

function isTrustedVerdict(status, trustedCreators) {
  return Object.values(REVIEW_CONTEXTS).includes(status.context)
    && completedStates.includes(status.state)
    && typeof status.creator?.login === 'string'
    && trustedCreators.includes(status.creator.login);
}

export function needsDispatch(statusEntry, nowMs, staleMinutes = 30, { trustedCreators = defaultCreators } = {}) {
  if (statusEntry && isTrustedVerdict(statusEntry, trustedCreators)) {
    return { needed: false, reason: 'completed' };
  }
  if (!statusEntry || completedStates.includes(statusEntry.state)) return { needed: true, reason: 'missing' };
  if (statusEntry.state !== 'pending') throw new Error('Unexpected commit status state');
  if (!statusEntry.description?.startsWith('In progress:')) {
    return { needed: true, reason: 'queued' };
  }
  const ageMs = nowMs - Date.parse(statusEntry.updated_at);
  return ageMs < staleMinutes * 60_000
    ? { needed: false, reason: 'in_progress' }
    : { needed: true, reason: 'stale_in_progress' };
}

// GitHub returns newest first. Only an explicit, newer retry opens a completed
// verdict again. A subsequent claim can expire without losing that retry.
function dispatchEntry(statuses, reviewer, trustedCreators) {
  let queued;
  let legacy;
  for (const status of statuses) {
    if (status.context === QUEUE_CONTEXTS[reviewer] && status.state === 'pending') {
      queued ??= status;
      if (status.description === retryDescription) return queued;
    }
    if (status.context === REVIEW_CONTEXTS[reviewer]) {
      if (isTrustedVerdict(status, trustedCreators)) return status;
      if (status.state === 'pending') legacy ??= status;
    }
  }
  return queued ?? legacy;
}

export function computePendingReviews(prs, statusesBySha, options = {}) {
  const { nowMs = Date.now(), staleMinutes, trustedCreators = defaultCreators } = options;
  const tasks = [];
  for (const pr of prs) {
    const headSha = pr.headRefOid;
    for (const reviewer of requiredReviewersForPr(pr)) {
      const context = REVIEW_CONTEXTS[reviewer];
      const entry = dispatchEntry(statusesBySha[headSha] ?? [], reviewer, trustedCreators);
      const { needed, reason } = needsDispatch(entry, nowMs, staleMinutes, { trustedCreators });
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

function validateSha(sha) {
  if (typeof sha !== 'string' || !/^[0-9a-f]{40}$/i.test(sha)) throw new Error('Expected --sha with 40 hex digits');
}

function validateReviewTarget(sha, reviewer) {
  validateSha(sha);
  if (typeof reviewer !== 'string' || !Object.hasOwn(REVIEW_CONTEXTS, reviewer)) {
    throw new Error('Expected --reviewer neon or astra');
  }
}

function prNumber(value) {
  if (!/^[1-9]\d*$/.test(value) || !Number.isSafeInteger(Number(value))) {
    throw new Error('Expected a positive integer --pr');
  }
  return Number(value);
}

function nonEmpty(text, field) {
  if (typeof text !== 'string' || !text.trim()) throw new Error(`Expected non-empty ${field}`);
  return text;
}

function sameRepo(a, b) {
  return typeof a === 'string' && a.toLowerCase() === b.toLowerCase();
}

// Both the dispatcher and the publisher use GitHub's REST pull representation.
function pullInfo(pull, repo) {
  return {
    number: pull.number, url: pull.html_url, title: pull.title,
    baseRefName: pull.base?.ref, headRefName: pull.head?.ref, headRefOid: pull.head?.sha,
    isDraft: pull.draft,
    isCrossRepository: !sameRepo(pull.base?.repo?.full_name, repo) || !sameRepo(pull.head?.repo?.full_name, repo),
  };
}

function gh(deps, args, payload) {
  const output = deps.execFileSync('gh', args, {
    encoding: 'utf8', maxBuffer: 64 * 1024 * 1024,
    input: payload === undefined ? undefined : JSON.stringify(payload),
    stdio: ['pipe', 'pipe', 'inherit'],
  });
  return JSON.parse(output);
}

function repository(name, deps) {
  return validateRepository(name ?? gh(deps, ['repo', 'view', '--json', 'nameWithOwner']).nameWithOwner);
}

const string = { type: 'string' };
const targetOptions = { repo: string, sha: string, reviewer: string };

function pending(args, deps) {
  const { values } = parseArgs({
    args,
    options: { repo: string, pr: string, sha: string, 'stale-minutes': { ...string, default: '30' } },
  });
  const staleMinutes = Number(values['stale-minutes']);
  if (!Number.isFinite(staleMinutes) || staleMinutes <= 0) {
    throw new Error('Expected a positive --stale-minutes value');
  }
  const number = values.pr === undefined ? undefined : prNumber(values.pr);
  if (values.sha !== undefined) validateSha(values.sha);
  const repo = repository(values.repo, deps);
  const list = (path) => gh(deps, ['api', `repos/${repo}/${path}`, '--paginate', '--slurp']).flat();
  const prs = list('pulls?state=open&per_page=100')
    .map((pull) => pullInfo(pull, repo))
    .filter((pr) => (number === undefined || pr.number === number)
      && (values.sha === undefined || pr.headRefOid === values.sha.toLowerCase()));
  const statusesBySha = Object.create(null);
  for (const pr of prs) {
    const sha = pr.headRefOid;
    if (!requiredReviewersForPr(pr).length || statusesBySha[sha]) continue;
    validateSha(sha);
    // The combined /status response omits creator and hides older trusted writes.
    statusesBySha[sha] = list(`commits/${sha}/statuses?per_page=100`);
  }
  const nowMs = deps.now();
  const tasks = computePendingReviews(prs, statusesBySha, { nowMs, staleMinutes });
  return { repo, checkedAt: new Date(nowMs).toISOString(), tasks };
}

function queue(command, args, deps) {
  const options = command === 'claim' ? { ...targetOptions, 'run-id': string } : targetOptions;
  const { values } = parseArgs({ args, options });
  const { sha, reviewer } = values;
  validateReviewTarget(sha, reviewer);
  const description = command === 'claim'
    ? formatDescription(`In progress: ${nonEmpty(values['run-id'], '--run-id')}`)
    : retryDescription;
  const repo = repository(values.repo, deps);
  const context = QUEUE_CONTEXTS[reviewer];
  gh(deps, ['api', '-X', 'POST', `repos/${repo}/statuses/${sha}`, '--input', '-'], {
    state: 'pending', context, description,
  });
  return { repo, sha, context, state: 'pending' };
}

// Never pass an App token through gh, its environment or a command argument.
async function appClient(repo, deps) {
  const config = deps.loadAppConfig();
  if (!config) throw new Error('GitHub reviewer App is not configured');
  const { token } = await deps.mintInstallationToken(config, { repo, fetchImpl: deps.fetchImpl });
  nonEmpty(token, 'GitHub App token');
  return async (path, payload) => {
    const response = await deps.fetchImpl(`https://api.github.com/repos/${repo}/${path}`, {
      method: payload === undefined ? 'GET' : 'POST',
      redirect: 'error',
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/vnd.github+json',
        'X-GitHub-Api-Version': '2022-11-28',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });
    if (!response.ok) throw new Error(`GitHub request to ${path} failed (HTTP ${response.status})`);
    try {
      return await response.json();
    } catch {
      throw new Error('Invalid GitHub response');
    }
  };
}

async function postStatus(api, { repo, sha, context, state, description, targetUrl }) {
  const result = await api(`statuses/${sha}`, { state, context, description, target_url: targetUrl });
  if (result?.creator?.login !== reviewerLogin) throw new Error('Unexpected GitHub status creator');
  return { repo, sha, context, state };
}

async function setStatus(args, deps) {
  const { values } = parseArgs({
    args, options: { ...targetOptions, state: string, description: string, 'target-url': string },
  });
  const { sha, reviewer, state } = values;
  validateReviewTarget(sha, reviewer);
  if (!completedStates.includes(state)) throw new Error('Expected --state success, failure or error');
  const description = formatDescription(nonEmpty(values.description, '--description'));
  const repo = repository(values.repo, deps);
  const api = await appClient(repo, deps);
  return postStatus(api, {
    repo, sha, context: REVIEW_CONTEXTS[reviewer], state, description, targetUrl: values['target-url'],
  });
}

async function postReview(api, { repo, pr, headSha: sha, reviewer, verdict, body }) {
  const event = reviewEventForVerdict(verdict);
  const result = await api(`pulls/${pr}/reviews`, { commit_id: sha, event, body });
  if (result?.user?.login !== reviewerLogin) throw new Error('Unexpected GitHub review author');
  if (result.commit_id !== undefined && result.commit_id !== sha) throw new Error('Unexpected GitHub review SHA');
  const reviewUrl = nonEmpty(result.html_url, 'review URL');
  return { repo, pr, sha, reviewer, event, reviewId: result.id, reviewUrl, author: result.user.login };
}

async function review(args, deps) {
  const { values } = parseArgs({
    args, options: { ...targetOptions, pr: string, verdict: string, body: string, 'body-file': string },
  });
  const { sha, reviewer, verdict } = values;
  const repo = validateRepository(values.repo);
  const pr = prNumber(values.pr);
  validateReviewTarget(sha, reviewer);
  reviewEventForVerdict(verdict);
  if ((values.body === undefined) === (values['body-file'] === undefined)) {
    throw new Error('Expected exactly one of --body or --body-file');
  }
  const body = nonEmpty(values.body ?? deps.readFileSync(values['body-file'], 'utf8'), 'review body');
  const api = await appClient(repo, deps);
  return postReview(api, { repo, pr, headSha: sha, reviewer, verdict, body });
}

export function validateVerdicts(batch) {
  if (!Array.isArray(batch) || !batch.length) throw new Error('Expected a verdict');
  for (const item of batch) {
    validateRepository(item?.repo);
    if (!Number.isSafeInteger(item.pr) || item.pr <= 0) throw new Error('Expected a positive integer pr');
    validateReviewTarget(item.headSha, item.reviewer);
    nonEmpty(item.headRef, 'headRef');
    nonEmpty(item.summary, 'summary');
    nonEmpty(item.body, 'body');
    reviewEventForVerdict(item.verdict);
    const first = batch[0];
    if (!sameRepo(item.repo, first.repo) || item.pr !== first.pr || item.baseRef !== first.baseRef
      || item.headRef !== first.headRef || item.headSha !== first.headSha) {
      throw new Error('All verdicts must target the same pull request, refs and SHA');
    }
  }
  const { baseRef, headRef } = batch[0];
  if (baseRef === 'main' && headRef !== 'uat') throw new Error('Only uat may target main');
  const reviewers = requiredReviewersForPr({
    baseRefName: baseRef, headRefName: headRef, isDraft: false, isCrossRepository: false,
  });
  if (!reviewers.length) throw new Error('Expected baseRef uat or main');
  if (batch.length !== reviewers.length || !reviewers.every((name) => batch.some((item) => item.reviewer === name))) {
    throw new Error(`Expected exactly one verdict each from ${reviewers.join(' and ')}`);
  }
}

export function verifyLivePull(pull, { repo, pr, headSha, baseRef, headRef }) {
  const live = pullInfo(pull, repo);
  if (live.number !== pr || pull.state !== 'open' || live.isDraft !== false || live.isCrossRepository
    || live.baseRefName !== baseRef || live.headRefName !== headRef || live.headRefOid !== headSha
    || !requiredReviewersForPr(live).length) {
    throw new Error('Live pull request is ineligible or no longer matches the verdict');
  }
}

function readVerdicts(args, deps) {
  const { values, positionals } = parseArgs({
    args, allowPositionals: true,
    options: { repo: string, 'verdict-file': string, 'verdict-files': { type: 'boolean' } },
  });
  const single = values['verdict-file'];
  const multiple = values['verdict-files'];
  if ((multiple && single !== undefined) || positionals.length !== (multiple ? 2 : 0)) {
    throw new Error('Expected --verdict-file <path>, --verdict-files <path> <path> or stdin');
  }
  function read(path) {
    const json = deps.readFileSync(path === '-' ? 0 : path, 'utf8');
    try {
      return JSON.parse(json);
    } catch {
      throw new Error('Invalid verdict JSON');
    }
  }
  // Each named file must provide exactly one reviewer's verdict. Only stdin
  // can contain an array, so an empty second file cannot satisfy an RC pair.
  let batch;
  if (multiple) batch = positionals.map(read);
  else if (single !== undefined && single !== '-') batch = [read(single)];
  else {
    const input = read('-');
    batch = Array.isArray(input) ? input : [input];
  }
  validateVerdicts(batch);
  if (values.repo !== undefined && !sameRepo(batch[0].repo, validateRepository(values.repo))) {
    throw new Error('Verdict repository does not match --repo');
  }
  return batch;
}

async function publish(args, deps) {
  const batch = readVerdicts(args, deps);
  const { repo, pr, headSha } = batch[0];
  const api = await appClient(repo, deps);
  const checkLive = async () => verifyLivePull(await api(`pulls/${pr}`), batch[0]);
  // GitHub has no multi-write transaction. Validate the whole batch first,
  // then verify every review's author before writing any required status.
  const reviews = [];
  for (const item of batch) {
    await checkLive();
    reviews.push(await postReview(api, item));
  }
  // On a same-SHA retry, an old approval can still be green until its replacement lands.
  const published = batch.map((item, index) => ({ item, review: reviews[index] }));
  published.sort((a, b) => Number(a.item.verdict === 'approve') - Number(b.item.verdict === 'approve'));
  const results = [];
  for (const { item, review } of published) {
    await checkLive();
    const status = await postStatus(api, {
      repo, sha: headSha, context: REVIEW_CONTEXTS[item.reviewer],
      state: item.verdict === 'approve' ? 'success' : 'failure',
      description: formatDescription(item.summary), targetUrl: review.reviewUrl,
    });
    results.push({ ...review, ...status });
  }
  // Queue success means publication finished, even when the verdict blocks merging.
  for (const { item, review } of published) {
    await checkLive();
    await postStatus(api, {
      repo, sha: headSha, context: QUEUE_CONTEXTS[item.reviewer], state: 'success',
      description: formatDescription(item.verdict === 'approve'
        ? 'Review published: approved' : 'Review published: changes requested'),
      targetUrl: review.reviewUrl,
    });
  }
  return results;
}

export async function runCli(argv, overrides = {}) {
  const deps = {
    execFileSync, readFileSync, loadAppConfig, mintInstallationToken, fetchImpl: fetch, now: Date.now, ...overrides,
  };
  const [command, ...args] = argv;
  switch (command) {
    case 'pending': return pending(args, deps);
    case 'claim':
    case 'requeue': return queue(command, args, deps);
    case 'set': return setStatus(args, deps);
    case 'review': return review(args, deps);
    case 'publish': return publish(args, deps);
    default: throw new Error('Expected subcommand pending, claim, requeue, set, review or publish');
  }
}

if (import.meta.main) {
  try {
    console.log(JSON.stringify(await runCli(process.argv.slice(2))));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
