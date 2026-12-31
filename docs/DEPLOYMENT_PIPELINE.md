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

Both reviewers use that one bot identity. An approval count cannot enforce a separate Neon and Astra verdict on the current head. Keep [commit statuses](https://docs.github.com/en/rest/commits/statuses) as the merge gates. Select the reviewer App as the expected source for each required `agent-review/*` status once it has published that context. Actions queues pending work, and the App publishes the final verdicts. Restrict access to the App because a single writer can set either context. Statuses are scoped to a SHA and context across PRs.

### UAT PR review outcomes

The main Neon orchestrator thread that opens a PR to `uat` immediately calls `watch_pull_request` with `until: "merged"`. It wakes on check and review results and handles the following outcomes without user intervention. Keep the watch active across retries and pushes until the squash merge completes. RC PRs to `main` are outside this automatic loop.

1. **Approved** — The originating orchestrator automatically squash merges into `uat` once `checks` and `agent-review/neon` pass on the current head SHA.
2. **Denied with actionable notes or failed checks** — The originating orchestrator examines every finding and failed check.
   - **Counter with evidence** — Post code references, test output, reproduction steps or specification evidence on the PR showing why no change is needed. For a disputed denial on an unchanged head, requeue review using the [step 3 status command](#run-the-review-loop) with `--state pending --description "Queued for retry"` in place of the claim flags. Follow [manual reconciliation](#manual-reconciliation) to start re-review. For a transient CI failure, rerun the failed check. Evidence alone cannot satisfy either gate.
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

For `review` and `set`, the CLI uses `REVIEWER_GH_TOKEN` first, then `GH_TOKEN`, then a repository-scoped App installation token. Leave both overrides unset to use the local App. An override selects its own identity. Only `set` retains the stored `gh` login fallback when no reviewer credentials exist. `review` fails in that case. The dispatcher uses its usual read access for `pending` and live PR checks.

## Run the review loop

1. On PR open, reopen, synchronization or readiness, `init-review-gates` initializes missing contexts as `pending` on the head SHA. Drafts get a notice. Existing claims and verdicts survive reruns. The job skips forks and never checks out PR code. `rc-source-check` rejects every other source for `main`, including a fork named `uat`.
2. Treat webhook fields as untrusted hints. Run `node scripts/agent-review-status.mjs pending` against the trusted repository to find eligible tasks. Match the PR number and head SHA to the live results. Skip superseded deliveries.
3. Before claiming or launching work, run `gh pr view "$PR" --repo "$REPO" --json state,isDraft,isCrossRepository,baseRefName,headRefName,headRefOid` using the trusted repository and task number. Confirm the PR is open, ready, same-repository and still matches the task's base, source and head SHA. For `main`, require source branch `uat`. Stop if any check fails. Serialize claims by SHA and context since GitHub appends statuses without an atomic lock. Use the full task SHA and reviewer name (`neon` or `astra`) for every write.

   ```sh
   node scripts/agent-review-status.mjs set --repo "$REPO" --sha "$SHA" --reviewer "$REVIEWER" \
     --state pending --description "In progress: $RUN_ID"
   ```

4. Launch each reviewer with `t3_thread_launch`, `reviewPullRequest` set to the PR URL and `workspaceStrategy.type` set to `worktree`. Verify the isolated checkout matches the claimed SHA. Give each reviewer the change, its base and the review criteria. Only on a requeued `uat` review may Neon also inspect its own prior review and the orchestrator's public counter-evidence comment on the PR. Exclude development-thread history and the other reviewer's findings. Collect both independent RC verdicts before publishing either.
5. Clean-room reviewers never merge PRs. Recheck the live head before reporting and discard superseded results. Include the reviewer name, full SHA, verdict, checks run and remaining risks in the Markdown body. For a denial, include actionable findings with file and line references. Set `VERDICT` to `approve` or `request-changes`. The CLI pins the [native review](https://docs.github.com/en/rest/pulls/reviews#create-a-review-for-a-pull-request) to `commit_id` and sends the body via JSON stdin. Supply either `--body-file` or `--body`.

   ```sh
   REVIEW=$(node scripts/agent-review-status.mjs review --repo "$REPO" --pr "$PR" \
     --sha "$SHA" --reviewer "$REVIEWER" --verdict "$VERDICT" --body-file "$BODY_FILE") || exit 1
   REVIEW_URL=$(node -e '
     const { author, reviewUrl } = JSON.parse(process.argv[1])
     if (author !== "ai-game-jam-2027-reviewer[bot]" || !reviewUrl) process.exit(1)
     console.log(reviewUrl)
   ' "$REVIEW") || exit 1

   case "$VERDICT" in
     approve) STATE=success ;;
     request-changes) STATE=failure ;;
   esac
   node scripts/agent-review-status.mjs set --repo "$REPO" --sha "$SHA" --reviewer "$REVIEWER" \
     --state "$STATE" --description "$SUMMARY" --target-url "$REVIEW_URL"
   ```

   If the review cannot run or publication fails, investigate the error and use `set --state error` with a short description. If only the status write failed, confirm the head is still current and retry that write with the existing review URL.

   For `uat`, the originating orchestrator calls `watch_pull_request` with `until: "merged"` when it opens the PR. It automatically [squash merges on approval or handles denials and failed checks](#uat-pr-review-outcomes) without waiting for the user.

Only a pending description starting with `In progress:` holds a claim. Refresh long-running claims before 30 minutes. At the timeout (configurable via `pending --stale-minutes 30`) or with an invalid timestamp the task is eligible again. All three terminal states stop retries. For an RC PR targeting `main` or an `error`, resolve findings or blockers, push fixes for a new SHA, or requeue with `--state pending --description "Queued for retry"`.

## Manual reconciliation

For a missed delivery, stale claim or deliberate requeue, run `node scripts/agent-review-status.mjs pending` on demand. This same live verification command reads up to 50 open PRs and emits JSON with `repo`, `checkedAt` and `tasks`. Use `--repo owner/name` to override the current repository. For each missing, queued or stale task, follow steps 3–5 above. No recurring schedule is needed.

## Reserved UAT slot

`uat-deploy-placeholder` is explicitly disabled (`if: false`). It reserves a future local-server hook for pushes to `uat` after the [build window opens](https://joinaigamejam.com/#/rules) on January 1, 2027 at 00:00 CST (`2027-01-01T06:00:00Z`). No hosting or deployment code is included.
