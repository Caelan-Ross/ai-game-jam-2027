# Deployment pipeline and clean-room reviews

Production runs on `main` (renamed from `master`), with `uat` as the integration branch. The repository enforces [CI](../.github/workflows/ci.yml), [pipeline gates](../.github/workflows/pipeline-gates.yml), GitHub branch rulesets on `uat` and `main`, a [review and status helper](../scripts/agent-review-status.mjs), and an event-driven T3 Code webhook that launches isolated clean-room reviewer threads.

Before opening or updating a PR, follow the [agentic workflow runbook](AGENTIC_WORKFLOW.md) in the feature worktree. For features and open-ended work, Neon aligns on a brief with the user first and Astra 6.3 runs unit and literal E2E tests during implementation (including Playwright against the live build when available). For small, low-risk tasks on the fast path, Neon edits directly and runs applicable repository checks (docs/config-only) or unit and live E2E tests (runtime/code). The Neon orchestrator reviews the diff and evidence before committing. PR reviewers remain isolated from this development loop and each other.

## Promote a change

1. Fetch `origin` and start each `feature/*` branch from `origin/uat` in its own local worktree. Once required tests/checks pass and Neon reviews and commits the approved change, present the overall changes in the [AGENTS.md Status-Column Dashboard](../AGENTS.md#suggested-format-for-status-updates-and-multi-point-reports) format and wait for explicit user approval before pushing and opening an unstacked PR (`stack: false`) targeting `uat`.
2. Squash merge the approved PR into `uat` once all UAT gates pass so the release candidate has its own SHA. A push to `uat` reserves a staging slot for user acceptance testing.
3. After explicit user approval to open the release candidate, open an RC PR from this repository's `uat` to `main`. Use a merge commit after both reviews and the automated checks pass. Immediately synchronize back to `uat` as described below.

| PR target | Required GitHub checks and commit statuses | Clean-room reviewers |
| --- | --- | --- |
| `uat` | `checks`, `agent-review/neon` | Luna 6 (`gpt-6-luna`, `medium`) for [verified Dependabot bumps](#run-the-review-loop), otherwise Neon (`high`) |
| `main` | `checks`, `rc-source-check`, `agent-review/neon`, `agent-review/astra` | Neon (`high`) and Astra 6.3 (`high`) in parallel |

Configure a [branch ruleset](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-rulesets/available-rules-for-rulesets#require-status-checks-to-pass-before-merging) per target. Require a pull request and the exact checks above, with zero required native approvals. The dedicated GitHub App `ai-game-jam-2027-reviewer[bot]` can submit native **Approved** and **Request changes** reviews on the author's PRs. GitHub prevents authors from approving their own PRs.

All reviewers use that one bot identity. An approval count cannot enforce a separate Neon and Astra verdict on the current head. Keep [commit statuses](https://docs.github.com/en/rest/commits/statuses) as the merge gates. Pin each required `agent-review/*` context to the reviewer App's integration ID in the ruleset. Only the reviewer App publishes final verdicts. Keep the dispatcher's `agent-review-queue/neon` and `agent-review-queue/astra` contexts optional. Restrict access to the App because a single writer can set either required context. Statuses are scoped to a SHA and context across PRs.

### Two-cycle release synchronization (`main` → `uat`)

Allow merge commits on both protected branches. Keep strict up-to-date checks enabled. Pause feature merges between each promotion and its synchronization so the release tip already includes the current `uat`. Never force-push either branch.

1. **First release.** Merge the approved `uat` → `main` RC with a **merge commit** M1. Immediately open a synchronization PR from this repository's `main` to `uat`. Run the normal UAT checks and Neon review, even if the file trees are identical. Merge it with a **merge commit** S1. This PR is exempt from automatic squash.
2. **Second release.** Resume feature squash merges into `uat`. Fetch origin and run `git merge-base --is-ancestor origin/main origin/uat` before opening the second RC. Exit code 0 confirms that M1 remains an ancestor. Promote the reviewed `uat` → `main` RC with merge commit M2. Immediately repeat the reviewed `main` → `uat` synchronization with merge commit S2. Fetch and verify ancestry again before resuming features.

Repeat for each release. Squashing the synchronization can copy identical files while losing the release parent, leaving the next RC behind `main` under strict protection. If the ancestry check fails, stop the next promotion and complete the missing synchronization through review.

### Trusted workflow definitions

GitHub's default public repository policy blocks `pull_request_target` (`startup_failure`). Once the workflow reaches `main`, explicitly allow that event only for `.github/workflows/pipeline-gates.yml` under [Settings → Actions → Policies](https://docs.github.com/en/actions/how-tos/administer/control-workflow-execution).

[Pipeline Gates](../.github/workflows/pipeline-gates.yml) uses [`pull_request_target`](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#pull_request_target). GitHub loads the trusted workflow from the base repository's default branch. The event's PR base determines the policy for `uat` or `main`. A workflow change in a feature PR does not protect that PR itself. Verify rollout on the default branch and confirm the required checks appear for the intended PR before relying on them. The gates never check out or execute PR code. Only the queue job has status write access. It posts pending notices to the PR head SHA. The disabled push placeholder has no deployment action.

[CI](../.github/workflows/ci.yml) runs PR code with read-only contents access on PRs to either branch, pushes to `main` or `uat`, and manual dispatch. Both workflows handle opening, reopening, synchronization, marking ready and `edited`. Required check jobs (`checks` and `rc-source-check`) never use a job-level `edited` skip guard, because GitHub treats a `skipped` conclusion as passing and supersedes prior failures. Only the optional `init-review-gates` job, gate cancellation and webhook dispatch skip title or body edits without `changes.base`. Gate concurrency uses the PR number because multiple PRs can share the same target ref.

Run `node scripts/lint-workflows.mjs` locally and in CI. The dependency-free linter checks the repository's two-space YAML subset, timeouts, immutable action pins, checkout credential settings and privileged workflow restrictions. Use block mappings for jobs and steps. The [policy helper](../scripts/pipeline-gate-policy.mjs) specifies the behavior tested against the inline Bash with mocked GitHub calls. These tests require Bash and jq.

### PR review outcomes

The originating Neon orchestrator thread watches both `uat` PRs and `main` RC PRs (`watch_pull_request`) across checks, clean-room reviews and rework without user intervention. Only `uat` PRs auto-merge; `main` RC PRs stop when green and await explicit human merge approval.

On retries, `publish` always writes `failure` statuses before `success` statuses so a new approval cannot combine with a stale approval to turn the gates green during a partial update. After a same-SHA retry or retarget, wait for publication to finish and verify every required reviewer's fresh review and linked status from that retry for the current base and head before handing off an RC.

1. **Approved**
   - **`uat` PRs** — The originating orchestrator automatically squash merges feature PRs into `uat` once `checks` and `agent-review/neon` pass on the current head SHA. For same-repository `main` → `uat` synchronization PRs, use a merge commit after those gates pass.
   - **`main` RC PRs** — Once `checks`, `rc-source-check`, `agent-review/neon` and `agent-review/astra` all pass on the current head SHA, the orchestrator does **not** merge. It calls `unwatch_pull_request`, reports the verified RC state and awaits explicit human merge approval (merge with a merge commit, then synchronize `main` → `uat`).
2. **Denied with actionable notes or failed checks** — The originating orchestrator examines every finding and failed check.
   - **Counter with evidence** — Post code references, test output, reproduction steps or specification evidence on the PR showing why no change is needed. For a disputed denial on an unchanged head, use [manual reconciliation](#manual-reconciliation) to requeue review. For a transient CI failure, rerun the failed check. Evidence alone cannot satisfy either gate.
   - **Fix the issue** — Coordinate the reviewer's suggested fix or another solution the engineer determines best (directly with required re-verification for small fast-path edits, or through Astra 6.3 with unit and literal E2E retesting). After reviewing and approving the revised diff and verification evidence, the Neon orchestrator commits and pushes the new head SHA for fresh checks and clean-room review (for `main` RC PRs, land fixes via a `feature/*` → `uat` PR so `uat` advances the RC head). Keep watching across retries and new head SHAs until the `uat` PR merges or the `main` RC PR is fully green and handed off for human merge approval.

## Webhook dispatcher

After each RC promotion, fetch and fast-forward trusted dispatcher and publisher checkouts to `origin/main` (or `origin/uat` when running newer reviewed scripts) so `pending`, `claim` and `publish` stay aligned.

GitHub sends repository `pull_request` events to a T3 Code `schedule_task` with `type: "webhook"` via the T3 Connect relay. The relay verifies the HMAC-SHA256 of the raw request body against `x-hub-signature-256` (`sha256=` followed by the hex digest). Keep the signing secret and token-bearing webhook URL outside the repository.

Configure the relay to filter deliveries before starting an agent. Use these conditions for event-scoped dispatch.

- `headers.x-github-event == "pull_request"`
- `body.action in ["opened", "reopened", "synchronize", "ready_for_review", "edited"]`, with `body.changes.base` required for `edited`
- `body.pull_request.base.ref in ["uat", "main"]`
- `body.pull_request.draft == "false"`
- Both `body.repository.full_name` and `body.pull_request.head.repo.full_name` must equal `Caelan-Ross/ai-game-jam-2027`. This excludes forks.

Deduplicate by `x-github-delivery` and coalesce rapid pushes for 120 seconds per PR, base and head SHA. Keep retargets distinct from push deliveries. Use the filtered `pending --pr … --sha …` command below for each event. If a retarget arrives before the workflow writes its retry notices, recheck after the queue job finishes.

Every **30 minutes**, a background `systemd --user` timer or cron job in the trusted environment runs the unfiltered [reconciliation command](#manual-reconciliation) (`node scripts/agent-review-status.mjs pending --repo "$REPO"`). It triggers the on-demand webhook only for pending tasks or claims stale after 30 minutes. An empty result starts no T3 threads and sends no notifications. Apply the same live checks and claim protocol to recovered tasks. Verify the external schedule and relay filters separately.

## Configure the reviewer App

Install the App on the target repository with write access to **Pull requests** and **Commit statuses**. Use Node 24 and authenticated `gh` in a trusted checkout. Keep credentials outside all checkouts. Never run PR-supplied scripts with access to reviewer credentials.

- Store the PEM at `~/.config/ai-game-jam-2027/reviewer-app.pem` and the JSON configuration at `~/.config/ai-game-jam-2027/reviewer-app.json`. Set both files to mode `0600`.
- Set `appId` and `installationId` to the numeric IDs, `privateKeyPath` to the absolute PEM path and `repository` to `Caelan-Ross/ai-game-jam-2027`. The [authentication helper](../scripts/github-app-auth.mjs) refuses to mint for a different repository.
- Override the file with `REVIEWER_APP_CONFIG`, or supply individual fields via `GITHUB_APP_ID`, `GITHUB_APP_INSTALLATION_ID`, `GITHUB_APP_PRIVATE_KEY_PATH` and `GITHUB_APP_REPOSITORY`.
- Run `node scripts/github-app-auth.mjs check --repo Caelan-Ross/ai-game-jam-2027` to verify installation metadata and permissions. The `token` subcommand is for direct capture by another process only. Never display, log or save its output.

The trusted publisher uses a repository-scoped installation token for `publish`, `review` and `set`. It ignores `GH_TOKEN` and `REVIEWER_GH_TOKEN` for verdicts and never uses a stored `gh` login for those writes. Missing or invalid App configuration stops publication. If GitHub returns a repository list with a token, it must contain exactly the requested repository, including its owner. The dispatcher uses its own `gh` access for reads and optional queue writes. It needs no App key.

## Run the review loop

1. `init-review-gates` skips forks and writes only optional `agent-review-queue/*` notices. Drafts receive a notice and become eligible when marked ready. `rc-source-check` rejects drafts, forks and any source other than this repository's `uat` for `main`. On a base change the queue job posts the exact `Queued for retry` marker for the `neon` gate on `uat` or both reviewers on a valid RC route. For drafts the draft notice follows the marker. This supersedes old claims and verdicts in dispatch. GitHub still retains the prior required App statuses on the SHA. **Before merging a retargeted PR, verify fresh App reviews and statuses for the new base after the retry marker.** If the queue job failed or was skipped, manually requeue the applicable reviewers before proceeding.
2. Treat webhook fields as untrusted hints. From a trusted checkout, set `REPO` to the configured repository and run the following command. Use a full 40-character hexadecimal head SHA for all filters, claims and verdicts. Skip a superseded delivery if the task is absent.

   ```sh
   node scripts/agent-review-status.mjs pending --repo "$REPO" --pr "$PR" --sha "$SHA"
   ```

3. Before claiming or dispatching work, run `gh pr view "$PR" --repo "$REPO" --json state,isDraft,isCrossRepository,author,baseRefName,headRefName,headRefOid`. Confirm the PR is open, ready, same-repository and still matches the task's base, source and SHA. For `main`, require source branch `uat`. Serialize claims by SHA and reviewer because GitHub appends statuses without an atomic lock. Use `neon` or `astra` for `REVIEWER` and a non-secret identifier for `RUN_ID`.

   ```sh
   node scripts/agent-review-status.mjs claim --repo "$REPO" --sha "$SHA" \
     --reviewer "$REVIEWER" --run-id "$RUN_ID"
   ```

4. For a dependency bump, launch Luna 6 (`gpt-6-luna`, `reasoningEffort: medium`) only when the live, open, non-draft, same-repository PR has `baseRefName == "uat"`, `headRefName` starting with `dependabot/` and `author.is_bot == true && author.login == "app/dependabot"` (REST equivalent: `user.login == "dependabot[bot]" && user.type == "Bot"`). Use Neon (`high`) for every other eligible `uat` PR and always run Neon and Astra 6.3 (both `high`) in parallel for RCs.
   - For Luna, record `Luna 6 (gpt-6-luna, medium)` in the review body and summary. Keep `"reviewer": "neon"` in the verdict JSON so `ai-game-jam-2027-reviewer[bot]` publishes to `agent-review/neon` under unchanged ruleset `30953007`.
   - Launch each reviewer with `t3_thread_launch`, `reviewPullRequest` set to the PR URL and `workspaceStrategy.type` set to `worktree`. Verify the isolated checkout matches the claimed SHA. Give each reviewer the change, its base, the current review cycle number (`CYCLE`, counting prior review rounds on the PR) and the review criteria. Only on a requeued `uat` review may the assigned reviewer also inspect its own prior review and the orchestrator's public counter-evidence comment on the PR. Exclude development-thread history and the other reviewer's findings. Run PR commands in the [credential-free environment](#run-untrusted-checks).
   - **Tight review scope & 3-cycle cap:** Keep findings grounded in real evidence, not purely theoretical scenarios. Every blocking finding must be one of two things (plus official jam-rule compliance): (1) a **directly provable bug** reproducible with a realistic unit or E2E test, or (2) **consistency with the rest of the codebase's architecture and coding styles**. Cycles 1–3 apply full review under those criteria. Past **3 review cycles** (`CYCLE > 3`), reviewers request changes **only for Critical blockers** (real exploitable security vulnerabilities, deterministic single-run data corruption/loss, broken builds/tests, or official jam-rule violations). Log non-critical or theoretical items (such as contrived multi-process TOCTOU races, stylistic nits, or follow-up hardening) under `Remaining Risks` and approve when no Critical blocker remains.
5. Clean-room reviewers never merge or publish. They return structured verdicts through the review channel and auto-settle their thread (`t3_thread_organize({ action: "settle" })`) once complete; the dispatcher also settles each launched reviewer thread after publishing. The trusted publisher [validates and publishes](#publish-trusted-verdicts) once it has every required verdict. Discard superseded results. The originating orchestrator [handles approvals, denials and failed checks](#pr-review-outcomes) under its existing watch (auto-merging `uat`, or unwatching and awaiting human merge approval once `main` RC gates are all green).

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

For a PR to `uat`, supply one verdict for the `neon` gate. Omit `--verdict-file` to read JSON from stdin.

```sh
node scripts/agent-review-status.mjs publish --repo "$REPO" --verdict-file "$NEON_FILE"
```

For an RC from `uat` to `main`, collect **both** independent verdicts before publishing either. Supply one file per reviewer or a JSON array on stdin.

```sh
node scripts/agent-review-status.mjs publish --repo "$REPO" --verdict-files "$NEON_FILE" "$ASTRA_FILE"
```

The publisher checks the entire batch for one verdict per required reviewer on the same PR, refs and SHA before any writes. Before each write it verifies the live PR is open, ready, in the expected repository on both sides and still matches the submitted refs and head SHA. It pins each [native review](https://docs.github.com/en/rest/pulls/reviews#create-a-review-for-a-pull-request) to the SHA and verifies the author is `ai-game-jam-2027-reviewer[bot]` and a review URL exists.

After all reviews are verified, `publish` writes required `agent-review/*` verdicts [failure first](#pr-review-outcomes), then marks each optional `agent-review-queue/*` as `success` for either verdict. Both statuses link to the review URL and must come from the App. Queue success clears the pending notice even for a change request. A later `requeue` or base retarget reopens dispatch.

An API failure or changed PR can leave a partial batch. Inspect existing reviews and statuses before retrying. For manual recovery only, `review` submits a native review and `set` writes a terminal status. These lower-level commands require the App and do not perform the live batch checks. Recheck the PR first. If only a required status failed, use the verified review URL with `set --target-url`. For an investigation blocker, use `set --state error` with a short description. Never use `set` for queue state.

## Manual reconciliation

Run `node scripts/agent-review-status.mjs pending --repo "$REPO"` on demand. The dispatcher paginates all open PRs and [commit status history](https://docs.github.com/en/rest/commits/statuses#list-commit-statuses-for-a-reference), returning JSON with `repo`, `checkedAt` and `tasks`. Add `--pr` or `--sha` to narrow the results. Each task identifies the required verdict context. Claims and retries always write to its separate queue context.

A pending `In progress:` claim holds work for 30 minutes. Refresh long-running claims with `claim` before expiry. At the timeout (configurable via `pending --stale-minutes`) or with an invalid timestamp the task becomes eligible again. A `success`, `failure` or `error` on the required context ends retries only when its creator is the trusted reviewer App. A missing or unknown creator cannot complete a task.

To retry a disputed denial or resolved blocker on the same SHA, run the following command. For a fresh RC review, requeue both reviewers and collect the pair again.

```sh
node scripts/agent-review-status.mjs requeue --repo "$REPO" --sha "$SHA" --reviewer "$REVIEWER"
```

The newer `Queued for retry` notice opens the task again while preserving the previous required status. Run `pending` and follow steps 3–5 of the [review loop](#run-the-review-loop). A new head SHA gets fresh checks and reviews.

## Safe housekeeping

Fetch and prune remote-tracking refs with `git fetch --prune origin` before planning. Run from a worktree you intend to keep. Compare the plan against active tasks and open PRs. Use repeated `--keep <branch>` flags for active branches outside the current worktree, or lock their worktrees with Git. The CLI uses local Git metadata and cannot detect an idle editor or a running agent.

```sh
node scripts/housekeeping.mjs
node scripts/housekeeping.mjs --remote --keep feature/in-progress
node scripts/housekeeping.mjs --completed-review t3/clean-room-review-pr-123
```

These commands are dry runs. Repeat the reviewed command with `--apply` to remove the selected worktrees. Remote deletions require **both** `--remote` and `--apply`. Only merged `origin/feature/*` branches reachable from `origin/uat` and absent from all worktrees qualify. A lease protects a remote tip that moves after planning. No local branch is deleted.

The tool protects the primary and current worktrees, `main`, `uat`, locked or prunable entries, and trees with tracked changes, untracked files (including `Game-Concepts/`) or ignored files. It checks ancestry against `origin/uat` and `origin/main`, including detached heads, and rechecks cleanliness and identity before each removal without force. Squash merges generally leave unique commits, so ordinary squashed branches may be absent from the plan. T3 and orchestrator worktrees are reserved. Only name a completed `t3/clean-room-*` branch with `--completed-review` after verifying its work is preserved. This exception permits removing its clean worktree even when its tip is outside the target history.

## Reserved UAT slot

`uat-deploy-placeholder` is explicitly disabled (`if: false`). It reserves a future local-server hook for pushes to `uat` after the [build window opens](https://joinaigamejam.com/#/rules) on January 1, 2027 at 00:00 CST (`2027-01-01T06:00:00Z`). No hosting or deployment code is included.
