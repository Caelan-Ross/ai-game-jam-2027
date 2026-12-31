# Deployment pipeline and clean-room reviews

Production runs on `main` (renamed from `master`), with `uat` as the integration branch. The repository enforces [CI](../.github/workflows/ci.yml), [pipeline gates](../.github/workflows/pipeline-gates.yml), GitHub branch rulesets on `uat` and `main`, a [status helper](../scripts/agent-review-status.mjs), and a 2-minute T3 Code interval poller that spawns isolated clean-room reviewer threads.

## Promote a change

1. Fetch `origin` and start each `feature/*` branch from `origin/uat` in its own local worktree. Push the branch and open a PR targeting `uat`.
2. Merge after the UAT gates pass. Use a merge or squash commit so the release candidate has its own SHA. A push to `uat` reserves a staging slot for user acceptance testing.
3. Open a release candidate (RC) PR from this repository's `uat` to `main`. Merge to production after both reviews and the automated checks pass.

| PR target | Required GitHub checks and commit statuses | Clean-room reviewers |
| --- | --- | --- |
| `uat` | `checks`, `agent-review/neon` | Neon (`high`) |
| `main` | `checks`, `rc-source-check`, `agent-review/neon`, `agent-review/astra` | Neon (`high`) and Astra 6.3 (`high`) in parallel |

Configure a [branch ruleset](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-rulesets/available-rules-for-rulesets#require-status-checks-to-pass-before-merging) per target. Require a pull request and the exact names above, with zero required native approvals. A single GitHub account cannot approve its own PR. Separate [commit status contexts](https://docs.github.com/en/rest/commits/statuses) let GitHub require both verdicts on the current head SHA. Allow the actual status writer as a source. Restrict write access because contexts alone cannot authenticate separate reviewers. Statuses are scoped to a SHA and context across PRs.

## Run the review loop

Use Node 24 and authenticated `gh` in a trusted checkout. The poller needs read access to PRs and statuses, plus permission to write statuses and review comments.

1. On PR open, reopen, synchronization or readiness, `init-review-gates` initializes missing contexts as `pending` on the head SHA. Drafts get a notice. Existing claims and verdicts survive reruns. The job skips forks and never checks out PR code. `rc-source-check` rejects every other source for `main`, including a fork named `uat`.
2. Configure one T3 Code `schedule_task` with `{"type":"interval","everyMs":120000}`. Run `node scripts/agent-review-status.mjs pending` every two minutes. It reads up to 50 open PRs and emits JSON with `repo`, `checkedAt` and `tasks`. Use `--repo owner/name` to override the current repository. Only ready, same-repository PRs (`!isCrossRepository`) are eligible. Never send fork code to a local reviewer.
3. Recheck the PR source, readiness and head SHA before claiming each missing, queued or stale task. Serialize claims by SHA and context since GitHub appends statuses without an atomic lock. Use the full task SHA and reviewer name (`neon` or `astra`) for every write.

   ```sh
   node scripts/agent-review-status.mjs set --sha "$SHA" --reviewer "$REVIEWER" \
     --state pending --description "In progress: $RUN_ID"
   ```

4. Launch each reviewer with `t3_thread_launch`, `reviewPullRequest` set to the PR URL and `workspaceStrategy.type` set to `worktree`. Verify the isolated checkout matches the claimed SHA. Give each reviewer only the change, its base and the review criteria. Exclude development-thread history and the other reviewer's findings. Collect both independent RC verdicts before publishing either.
5. Recheck the head before reporting. Discard superseded results. Post a structured PR review comment for each reviewer covering the SHA, verdict, findings with file and line references, checks run and remaining risks. Set the corresponding status to `success` or `failure` and link the comment with `--target-url`. Use `error` for a review that could not run.

   ```sh
   node scripts/agent-review-status.mjs set --sha "$SHA" --reviewer "$REVIEWER" \
     --state "$VERDICT" --description "$SUMMARY" --target-url "$COMMENT_URL"
   ```

Only a pending description starting with `In progress:` holds a claim. Refresh long-running claims before 30 minutes. At the timeout (configurable via `pending --stale-minutes 30`) or with an invalid timestamp the task is eligible again. All three terminal states stop retries. Push a fix for a new SHA, or deliberately requeue a failed run on the same SHA with `--state pending --description "Queued for retry"`.

A future `schedule_task` with `type: "webhook"` can replace interval polling. Verify GitHub's HMAC using `x-hub-signature-256`, prefix `sha256=` and hex encoding. Keep the secret outside the repository, deduplicate deliveries and repeat the same eligibility and SHA checks against GitHub.

## Reserved UAT slot

`uat-deploy-placeholder` is explicitly disabled (`if: false`). It reserves a future local-server hook for pushes to `uat` after the [build window opens](https://joinaigamejam.com/#/rules) on January 1, 2027 at 00:00 CST (`2027-01-01T06:00:00Z`). No hosting or deployment code is included.
