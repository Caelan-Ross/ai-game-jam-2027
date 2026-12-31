# Deployment pipeline and clean-room reviews

Production runs on `main` (renamed from `master`), with `uat` as the integration branch. The repository enforces [CI](../.github/workflows/ci.yml), [pipeline gates](../.github/workflows/pipeline-gates.yml), GitHub branch rulesets on `uat` and `main`, a [review and status helper](../scripts/agent-review-status.mjs), and an event-driven T3 Code webhook that launches isolated clean-room reviewer threads.

Before opening or updating a PR, follow the [agentic workflow runbook](AGENTIC_WORKFLOW.md) in the feature worktree. Astra 6.3 hands off to the Neon orchestrator for review, then a Neon testing subagent runs literal E2E testing (such as Playwright browser testing of the running game) and automated verification on the approved change. PR reviewers remain isolated from this development loop and each other.

## Promote a change

1. Fetch `origin` and start each `feature/*` branch from `origin/uat` in its own local worktree. Push the branch and open a PR targeting `uat`.
2. Squash merge the approved PR into `uat` once all UAT gates pass so the release candidate has its own SHA. A push to `uat` reserves a staging slot for user acceptance testing.
3. Open a release candidate (RC) PR from this repository's `uat` to `main`. Merge to production after both reviews and the automated checks pass.

| PR target | Required GitHub checks and commit statuses | Clean-room reviewers |
| --- | --- | --- |
| `uat` | `checks`, `agent-review/neon` | Neon (`high`) |
| `main` | `checks`, `rc-source-check`, `agent-review/neon`, `agent-review/astra` | Neon (`high`) and Astra 6.3 (`high`) in parallel |

Configure a [branch ruleset](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-rulesets/available-rules-for-rulesets#require-status-checks-to-pass-before-merging) per target. Require a pull request and the exact checks above, with zero required native approvals. The dedicated GitHub App `ai-game-jam-2027-reviewer[bot]` can submit native **Approved** and **Request changes** reviews on the author's PRs. GitHub prevents authors from approving their own PRs.

Both reviewers use that one bot identity. An approval count cannot enforce a separate Neon and Astra verdict on the current head. Keep [commit statuses](https://docs.github.com/en/rest/commits/statuses) as the merge gates. Pin each required `agent-review/*` context to the reviewer App's integration ID in the ruleset. Only the reviewer App publishes final verdicts. Keep the dispatcher's `agent-review-queue/neon` and `agent-review-queue/astra` contexts optional. Restrict access to the App because a single writer can set either required context. Statuses are scoped to a SHA and context across PRs.

### UAT PR review outcomes

The main Neon orchestrator thread that opens a PR to `uat` immediately calls `watch_pull_request` with `until: "merged"`. It wakes on check and review results and handles the following outcomes without user intervention. Keep the watch active across retries and pushes until the squash merge completes. RC PRs to `main` are outside this automatic loop.

1. **Approved** — The originating orchestrator automatically squash merges into `uat` once `checks` and `agent-review/neon` pass on the current head SHA.
2. **Denied with actionable notes or failed checks** — The originating orchestrator examines every finding and failed check.
   - **Counter with evidence** — Post code references, test output, reproduction steps or specification evidence on the PR showing why no change is needed. For a disputed denial on an unchanged head, use [manual reconciliation](#manual-reconciliation) to requeue review. For a transient CI failure, rerun the failed check. Evidence alone cannot satisfy either gate.
   - **Fix the issue** — Coordinate the reviewer's suggested fix or another solution the engineer determines best. Repeat orchestrator review and independent Neon E2E testing. After both pass, the orchestrator commits and pushes the new head SHA for fresh checks and clean-room review.

## Webhook dispatcher

GitHub sends repository `pull_request` events to a T3 Code `schedule_task` with `type: "webhook"` via the T3 Connect relay. The relay verifies the HMAC-SHA256 of the raw request body against `x-hub-signature-256` (`sha256=` followed by the hex digest). Keep the signing secret and token-bearing webhook URL outside the repository.

The relay drops deliveries unless all server-side filters match, before any LLM turn runs.

- `headers.x-github-event == "pull_request"`
- `body.action in ["opened", "reopened", "synchronize", "ready_for_review"]`
- `body.pull_request.base.ref in ["uat", "main"]`
- `body.pull_request.draft == "false"`
- Both `body.repository.full_name` and `body.pull_request.head.repo.full_name` must equal `Caelan-Ross/ai-game-jam-2027`. This excludes forks.

The relay deduplicates deliveries by `x-github-delivery` and coalesces rapid pushes for 120 seconds per `PR#-SHA` key. Different head SHAs have distinct keys. There are zero idle LLM turns.

## Configure the reviewer App

Install the App on the target repository with write access to **Pull requests** and **Commit statuses**. Use Node 24 and authenticated `gh` in a trusted checkout. Keep credentials outside all checkouts. Never run PR-supplied scripts with access to reviewer credentials.

- Store the PEM at `~/.config/ai-game-jam-2027/reviewer-app.pem` and the JSON configuration at `~/.config/ai-game-jam-2027/reviewer-app.json`. Set both files to mode `0600`.
- Set `appId` and `installationId` to the numeric IDs, `privateKeyPath` to the absolute PEM path and `repository` to `Caelan-Ross/ai-game-jam-2027`. The [authentication helper](../scripts/github-app-auth.mjs) refuses to mint for a different repository.
- Override the file with `REVIEWER_APP_CONFIG`, or supply individual fields via `GITHUB_APP_ID`, `GITHUB_APP_INSTALLATION_ID`, `GITHUB_APP_PRIVATE_KEY_PATH` and `GITHUB_APP_REPOSITORY`.
- Run `node scripts/github-app-auth.mjs check --repo Caelan-Ross/ai-game-jam-2027` to verify installation metadata and permissions. The `token` subcommand is for direct capture by another process only. Never display, log or save its output.

The trusted publisher uses a repository-scoped installation token for `publish`, `review` and `set`. It ignores `GH_TOKEN` and `REVIEWER_GH_TOKEN` for verdicts and never uses a stored `gh` login for those writes. Missing or invalid App configuration stops publication. If GitHub returns a repository list with a token, it must contain exactly the requested repository, including its owner. The dispatcher uses its own `gh` access for reads and optional queue writes. It needs no App key.

## Run the review loop

1. The `init-review-gates` workflow queues missing work without checking out PR code. Drafts get a notice. Skip forks. During migration the dispatcher also understands pending notices and claims on legacy `agent-review/*` contexts. Move workflow queue notices to `agent-review-queue/*` when updating the workflow. The `rc-source-check` gate rejects any source for `main` except this repository's `uat`.
2. Treat webhook fields as untrusted hints. From a trusted checkout, set `REPO` to the configured repository and run the following command. Use a full 40-character hexadecimal head SHA for all filters, claims and verdicts. Skip a superseded delivery if the task is absent.

   ```sh
   node scripts/agent-review-status.mjs pending --repo "$REPO" --pr "$PR" --sha "$SHA"
   ```

3. Before claiming or dispatching work, run `gh pr view "$PR" --repo "$REPO" --json state,isDraft,isCrossRepository,baseRefName,headRefName,headRefOid`. Confirm the PR is open, ready, same-repository and still matches the task's base, source and SHA. For `main`, require source branch `uat`. Serialize claims by SHA and reviewer because GitHub appends statuses without an atomic lock. Use `neon` or `astra` for `REVIEWER` and a non-secret identifier for `RUN_ID`.

   ```sh
   node scripts/agent-review-status.mjs claim --repo "$REPO" --sha "$SHA" \
     --reviewer "$REVIEWER" --run-id "$RUN_ID"
   ```

4. Launch each reviewer with `t3_thread_launch`, `reviewPullRequest` set to the PR URL and `workspaceStrategy.type` set to `worktree`. Verify the isolated checkout matches the claimed SHA. Give each reviewer the change, its base and the review criteria. Only on a requeued `uat` review may Neon also inspect its own prior review and the orchestrator's public counter-evidence comment on the PR. Exclude development-thread history and the other reviewer's findings. Run PR commands in the [credential-free environment](#run-untrusted-checks).
5. Clean-room reviewers never merge or publish. They return structured verdicts through the review channel. The trusted publisher [validates and publishes](#publish-trusted-verdicts) once it has every required verdict. Discard superseded results. For `uat`, the originating orchestrator [handles approvals, denials and failed checks](#uat-pr-review-outcomes) under its existing watch.

### Run untrusted checks

Use a disposable container or separate account that cannot access publisher processes, credentials, sockets, trusted checkout or writable shared Git metadata. Give it a disposable copy of the PR head, a trusted toolchain and the [runner](../scripts/clean-room-runner.mjs) from a trusted revision. Keep secrets out of the checkout, arguments and command output. Environment scrubbing alone cannot prevent access to absolute paths, other processes or the network.

Run these commands inside that environment. Set `RUNNER` to the trusted runner's absolute path and `CHECKOUT` to the PR copy. For browser tests, provide a preinstalled browser directory via `PLAYWRIGHT_BROWSERS_PATH` if needed.

```sh
node "$RUNNER" --cwd "$CHECKOUT" -- npm ci
node "$RUNNER" --cwd "$CHECKOUT" -- npm run typecheck
node "$RUNNER" --cwd "$CHECKOUT" -- npm test
node "$RUNNER" --cwd "$CHECKOUT" --timeout-ms 600000 -- npm run test:smoke
```

Each command gets a new temporary `HOME`, `XDG_CONFIG_HOME` and `GH_CONFIG_DIR`. The runner passes only selected environment variables and rejects pre-existing credential paths such as `~/.config/ai-game-jam-2027` and `~/.config/gh` in that home. It removes the home on completion, passes through command exit codes and fails on timeout (default 10 minutes). Treat output as untrusted evidence. Never use command output or files from the PR as a reviewer's verdict.

### Publish trusted verdicts

The publisher runs in a separate trusted checkout. Collect JSON directly from each assigned reviewer, validate the assignment against the dispatch record and keep the files outside the PR checkout. Include the reviewer name, full SHA, checks, risks and verdict in the body. For `request-changes`, include actionable findings with file and line references. Use `approve` for approval.

```json
{
  "pr": 123,
  "repo": "Caelan-Ross/ai-game-jam-2027",
  "baseRef": "uat",
  "headRef": "feature/tooling",
  "headSha": "0123456789abcdef0123456789abcdef01234567",
  "reviewer": "neon",
  "verdict": "approve",
  "summary": "Tooling checks passed",
  "body": "Neon approves 0123456789abcdef0123456789abcdef01234567. Unit tests and type checking passed. No outstanding risks."
}
```

For a PR to `uat`, supply one Neon verdict. Omit `--verdict-file` to read JSON from stdin.

```sh
node scripts/agent-review-status.mjs publish --repo "$REPO" --verdict-file "$NEON_FILE"
```

For an RC from `uat` to `main`, collect **both** independent verdicts before publishing either. Supply one file per reviewer or a JSON array on stdin.

```sh
node scripts/agent-review-status.mjs publish --repo "$REPO" --verdict-files "$NEON_FILE" "$ASTRA_FILE"
```

The publisher checks the entire batch for one verdict per required reviewer on the same PR, refs and SHA before any writes. Before each write it verifies the live PR is open, ready, in the expected repository on both sides and still matches the submitted refs and head SHA. It pins each [native review](https://docs.github.com/en/rest/pulls/reviews#create-a-review-for-a-pull-request) to the SHA and verifies the author is `ai-game-jam-2027-reviewer[bot]` and a review URL exists. After all reviews pass those checks, it writes the corresponding linked `success` or `failure` statuses and checks the returned creator.

GitHub processes writes separately. An API failure or changed PR can leave a partial batch. Inspect existing reviews and statuses before retrying. For manual recovery only, `review` submits a native review and `set` writes a terminal status. These lower-level commands require the App and do not perform the live batch checks. Recheck the PR first. If only a status failed, use the verified review URL with `set --target-url`. For an investigation blocker, use `set --state error` with a short description. Never use `set` for queue state.

## Manual reconciliation

Run `node scripts/agent-review-status.mjs pending --repo "$REPO"` on demand. The dispatcher paginates all open PRs and [commit status history](https://docs.github.com/en/rest/commits/statuses#list-commit-statuses-for-a-reference), returning JSON with `repo`, `checkedAt` and `tasks`. Add `--pr` or `--sha` to narrow the results. Each task identifies the required verdict context. Claims and retries always write to its separate queue context.

A pending `In progress:` claim holds work for 30 minutes. Refresh long-running claims with `claim` before expiry. At the timeout (configurable via `pending --stale-minutes`) or with an invalid timestamp the task becomes eligible again. A `success`, `failure` or `error` on the required context ends retries only when its creator is the trusted reviewer App. A missing or unknown creator cannot complete a task.

To retry a disputed denial or resolved blocker on the same SHA, run the following command. For a fresh RC review, requeue both reviewers and collect the pair again.

```sh
node scripts/agent-review-status.mjs requeue --repo "$REPO" --sha "$SHA" --reviewer "$REVIEWER"
```

The newer `Queued for retry` notice opens the task again while preserving the previous required status. Run `pending` and follow steps 3–5 of the [review loop](#run-the-review-loop). A new head SHA gets fresh checks and reviews.

## Reserved UAT slot

`uat-deploy-placeholder` is explicitly disabled (`if: false`). It reserves a future local-server hook for pushes to `uat` after the [build window opens](https://joinaigamejam.com/#/rules) on January 1, 2027 at 00:00 CST (`2027-01-01T06:00:00Z`). No hosting or deployment code is included.
