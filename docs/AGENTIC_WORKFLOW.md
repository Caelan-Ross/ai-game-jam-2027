# Agentic workflow

Neon owns the feature from dispatch through the PR to `uat`. Review and test the same integrated change before each proof-of-work commit. Follow [AGENTS.md](../AGENTS.md) for repository policy.

## Run the feature loop

```mermaid
flowchart TD
    A["Neon scopes the task and assigns roles"] --> B["Astra executes and reports self-checks"]
    B --> C["Neon integrates and reviews the diff"]
    C -->|Changes required| D["Neon fixes a small issue or returns feedback to Astra"]
    D -->|Worker rework| B
    D -->|Direct fix| C
    C -->|Approved| E["A separate Neon subagent runs E2E game and verification tests"]
    E -->|Failure or regression| D
    E -->|Pass| F["Neon commits and presents Status-Column Dashboard for user PR approval"]
    F -->|User approves opening PR| F2["Neon pushes and opens unstacked PR to uat"]
    F2 --> G["Originating Neon orchestrator watches CI and clean-room Neon review until merged"]
    G -->|Both pass on current head| H["Orchestrator automatically squash merges into uat"]
    G -->|Denial or failed checks| I["Orchestrator assesses each finding"]
    I -->|Fix required| D
    I -->|No change needed| J["Post counter-evidence and requeue review or rerun checks"]
    J --> G
```

| Stage | Owner | Exit condition |
| --- | --- | --- |
| 1. Dispatch | Neon orchestrator | Each worker has a brief, a worktree and measurable acceptance criteria. |
| 2. Execute | Astra 6.3 worker | Neon receives the complete change, self-checks and remaining risks. |
| 3. Review | Neon orchestrator | The integrated diff meets scope, quality, architecture or design requirements and jam rules. |
| 4. Verify | Neon testing subagent | Literal end-to-end playtesting of the running game or feature (e.g., Playwright in the browser)—not merely revalidating static checks or code—proves the acceptance criteria and catches regressions. |
| 5. Loop or advance | Neon orchestrator | Resolve failures and repeat review and testing, or commit the verified change, present the Status-Column Dashboard and wait for explicit user approval before opening a PR to `uat`. |

## Assign roles

| Role | Responsibility | Handoff |
| --- | --- | --- |
| Neon orchestrator and initial reviewer | Define interfaces, coordinate writers, integrate changes and review the full diff. | Dispatch the tester after approval. Own fixes, final verification, commits and PRs. |
| Astra 6.3 Primary Engineer | Architecture, implementation, gameplay and engine systems, tooling, shaders, physics, debugging and integration. | Return implementation and evidence to Neon. |
| Astra 6.3 Primary Designer | Game systems, level and encounter layout, UX and HUD, art and audio direction, visual readability, polish specifications and assets. | Return design decisions, deliverables and validation evidence to Neon. |
| Neon testing subagent | Perform literal end-to-end (E2E) testing of the actual running game or feature—not simply revalidating static tests or reading code. Boot the live build (e.g., in Chromium via Playwright or an equivalent browser harness) and test it like a player: real controls/inputs, gameplay loops, UI/HUD, visual rendering, console/runtime errors and edge cases. Pre-jam (before a game entry point exists), run the Playwright in-memory browser smoke harness plus repo checks. | Report live E2E findings, captures/logs and reproduction steps to Neon without editing the approved feature files. |
| Clean-room PR reviewers | Inspect the PR head against its base in isolated checkouts after publication. | Return independent verdicts through the [deployment pipeline](DEPLOYMENT_PIPELINE.md). |

Count both Astra roles together. Queue additional work unless the user explicitly confirms more than three concurrent Astra workers.

| Model | Setting | Use |
| --- | --- | --- |
| `gemini-4-neon` | `thought_level: high` | Orchestration, initial review and separate testing assignment |
| `gpt-6-luna` | `reasoningEffort: medium` | Clean-room review of verified Dependabot dependency bumps to `uat` |
| `gpt-6.3-astra` | `reasoningEffort: medium` | Small, scoped tasks |
| `gpt-6.3-astra` | `reasoningEffort: high` | Substantial features or designs |
| `gpt-6.3-astra` | `reasoningEffort: xhigh` | Complex architecture or debugging |
| `gpt-6.3-astra` | `reasoningEffort: persistent` | Huge, self-verifiable autonomous runs only |

## Isolate and integrate work

1. Fetch `origin`. Start each major addition, feature or independent PR in a dedicated local worktree on its own `feature/*` branch from `origin/uat`. Bootstrap gitignored dependencies (such as `npm ci`) in a fresh worktree before running checks or dispatching the read-only tester.
2. Share that worktree with one sequential worker at a time. Stop all writers before the tester inspects the integrated tree, including uncommitted and new files.
3. For parallel workers, use T3 Code delegation with `isolation: "worktree"` for each child, even for independent areas. Use T3's checkout directly. Do not script child checkouts. Children start at the parent commit and exclude dirty edits. Serialize dependent work if a child needs pending edits.
4. Assign an owner for each shared interface, lockfile and generated output. Agree on integration order for overlapping areas. Keep branches, build outputs and test artifacts separate.
5. Workers leave edits available for Neon and never merge or finalize independently. Neon transfers each complete diff, including new and binary files, into the feature tree. For existing verified worker commits, inspect the SHAs and use `git cherry-pick --no-commit` to integrate without committing before the gates. Resolve conflicts and review the combined result.
6. Compare the integrated files with every worker report. Retain child worktrees until all changes are accounted for and preserved. Remove merged or obsolete worktrees only after checking for remaining edits, untracked files and unique commits.

## Check each handoff

### Orchestrator brief → Astra

- [ ] Specify role, effort, base revision, worktree, owned files and exclusions.
- [ ] Define interfaces, dependencies, acceptance criteria, required checks and jam timing constraints.

### Astra completion report → orchestrator

- [ ] List changed, deleted and new files, worktree, base SHA and any existing commit references.
- [ ] Summarize decisions, self-check commands and results, skipped checks, uncertainties and risks.

### Orchestrator review → tester

- [ ] Inspect the integrated diff and untracked files for scope, quality, architecture or design fit, regressions and jam compliance. Include any required log and disclosure edits.
- [ ] Fix tiny findings directly or return specific locations, expected behavior and evidence to Astra. Re-review every correction before dispatching a separate Neon tester.
- [ ] Give the tester the approved worktree, revision, pending changes, target gameplay/user flows, acceptance criteria and relevant risks. Keep the tree stable during verification.

### Neon verification report → orchestrator

- [ ] Identify the tested tree, revision and runtime environment (e.g., Chromium/Playwright against dev/preview build or in-memory harness). Record commands, E2E scenarios exercised, expected and observed behavior, and a verdict for each criterion.
- [ ] Do **not** treat re-running static checks (`tsc`, linters, unit tests) or rereading code as a substitute for live E2E testing. When a playable build or interactive feature exists, boot the running game in a browser (via Playwright or equivalent automation), drive real player inputs and gameplay flows, inspect rendering/HUD state and console/page errors, and probe failure/recovery edge cases. Run supporting hygiene checks (`npm run test:smoke`, `npm run typecheck`, `npm test`, script syntax, build/ZIP packaging, Markdown links) only in addition to live E2E verification (or, pre-jam before an entry point exists, run the Playwright in-memory smoke harness and repo checks).
- [ ] Provide concrete reproduction steps, input sequences, logs or screenshots for failures. Identify blocked or skipped checks and remaining coverage gaps.

## Resolve failures and advance

Route failures to the orchestrator. Reproduce the issue, assign the correction and repeat review and independent testing. A blocked required check keeps the gate open. If the tree changes after approval, review and test the revised change again.

After both passes, Neon confirms the staged diff matches the verified change, commits with a clear proof-of-work message, presents the overall verified changes to the user in the [AGENTS.md Status-Column Dashboard](../AGENTS.md#suggested-format-for-status-updates-and-multi-point-reports) format and waits for explicit user approval before opening a new PR to `uat` (never open PRs automatically; always pass `stack: false` when creating `uat` PRs). On already-open PRs undergoing rework, push the verified fix directly to the PR branch. The development tester never sets PR statuses. Clean-room reviewers never merge PRs. Follow the [review isolation rules](DEPLOYMENT_PIPELINE.md#run-the-review-loop) for initial reviews and retries.

The [deployment pipeline](DEPLOYMENT_PIPELINE.md) requires `checks` and `agent-review/neon` for `uat`. Only this repository's `uat` can advance to `main` through an RC PR. Require `checks`, `rc-source-check` and parallel `agent-review/neon` and `agent-review/astra` verdicts. Clean-room reviewers use `high` except Luna 6 (`medium`) for verified Dependabot bumps to `uat`. Keep blocking findings tightly scoped to (1) directly provable bugs backed by realistic unit or E2E tests, or (2) consistency with the codebase's architecture and coding styles (plus official jam-rule compliance)—never purely theoretical scenarios. Past **3 review cycles** on a PR, clean-room reviewers block only on Critical issues and log non-critical items as follow-ups; completed review threads auto-settle once their verdicts are published.

Once approved by the user and opened to `uat`, the originating Neon orchestrator thread calls `watch_pull_request` with `until: "merged"`. For an approved RC PR to `main`, it also watches the PR across checks, clean-room reviews and rework until all four required gates pass on the current head SHA—never auto-merging `main`. On each wake, it checks the current head SHA and acts without waiting for the user:

- **All required gates pass**
  - **`uat` PR** — Automatically merge the verified head into `uat` (squash for features; merge commit for `main` → `uat` sync PRs).
  - **`main` RC PR** — Do **not** merge. Call `unwatch_pull_request` and hand off for explicit human merge approval.
- **Review denied or checks fail** — Assess every finding. If no change is needed, post concrete counter-evidence on the PR and [requeue review or rerun the failed check](DEPLOYMENT_PIPELINE.md#pr-review-outcomes). Otherwise, coordinate fixes and repeat orchestrator review and independent Neon E2E testing. Once both pass, commit and push the new head for fresh checks and clean-room review (for `main` RC PRs, land fixes through a `feature/*` → `uat` PR to advance the RC head). Keep watching through retries and pushes until the `uat` PR is merged or the `main` RC PR is green and handed off for human merge approval.

If GitHub rejects a synchronous merge for a PR that belongs or previously belonged to a stack, use `pull_request_merge` with `stack: true` for an [asynchronous merge](https://docs.github.com/en/pull-requests/reference/stacked-pull-requests-apis-and-webhooks). First verify every open layer below it is authorized to merge too. Preserve the required method (`merge` for RCs and syncs, `squash` for features).

## Check the jam window

Check the [official rules](https://joinaigamejam.com/#/rules) and [FAQ](https://joinaigamejam.com/#/faq) directly before making a ruling.

- **Pre-jam** — Keep work general-purpose. Defer game-specific designs, prompts, code, prototypes and assets until January 1, 2027 at 00:00 CST (`2027-01-01T06:00:00Z`).
- **January 1 onward** — Once the window opens, apply the same review loop to game-specific work. Keep dated proof of work. Record significant milestones in [JAM_LOG.md](../JAM_LOG.md) and maintain third-party credits, licenses and AI tool usage in [CREDITS_AND_DISCLOSURES.md](../CREDITS_AND_DISCLOSURES.md) throughout preparation and development.
