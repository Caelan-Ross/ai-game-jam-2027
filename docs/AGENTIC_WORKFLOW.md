# Agentic workflow

Neon owns the feature from dispatch through the PR to `uat`. Review and test the same integrated change before each proof-of-work commit. Follow [AGENTS.md](../AGENTS.md) for repository policy.

## Run the feature loop

```mermaid
flowchart TD
    A["Neon scopes the task and assigns roles"] --> B["Astra implements and runs unit and live E2E tests"]
    B --> C["Neon reviews the integrated diff and test evidence"]
    C -->|Changes required| D["Neon fixes tiny issues or assigns rework to Astra"]
    D -->|Retest| B
    C -->|Approved| E["Neon commits the verified change"]
    E -->|New PR| F["Neon presents the Status-Column Dashboard"]
    E -->|Existing PR| K["Neon pushes the verified fix"]
    K --> G
    F -->|User approves opening PR| F2["Neon pushes and opens unstacked PR to uat"]
    F2 --> G["Originating Neon orchestrator watches CI and clean-room review until merged"]
    G -->|Both pass on current head| H["Orchestrator automatically squash merges into uat"]
    G -->|Denial or failed checks| I["Orchestrator assesses each finding"]
    I -->|Fix required| D
    I -->|No change needed| J["Post counter-evidence and requeue review or rerun checks"]
    J --> G
```

| Stage | Owner | Exit condition |
| --- | --- | --- |
| 1. Dispatch | Neon orchestrator | Each worker has a brief, a worktree and measurable acceptance criteria. |
| 2. Execute & Test | Astra 6.3 worker | Return the diff, unit and live E2E test evidence and remaining risks to Neon. |
| 3. Review | Neon orchestrator | Approve the integrated diff and test evidence against the brief and jam rules, or request corrections and retesting. |
| 4. Commit & Advance | Neon orchestrator | Commit the approved change. For a new PR, present the Status-Column Dashboard and wait for explicit user approval. |

## Assign roles

| Role | Responsibility | Handoff |
| --- | --- | --- |
| Neon orchestrator and initial reviewer | Define interfaces, coordinate writers, integrate changes and review the full diff and test evidence. | Coordinate fixes and retesting, approve the change and own commits and PRs. |
| Astra 6.3 Primary Engineer | Architecture, implementation, gameplay and engine systems, tooling, shaders, physics, debugging and integration. | Run unit and live E2E tests and return the diff and evidence to Neon. |
| Astra 6.3 Primary Designer | Game systems, level and encounter layout, UX and HUD, art and audio direction, visual readability, polish specifications and assets. | Run unit and live E2E tests and return design decisions, deliverables, diff and evidence to Neon. |
| Clean-room PR reviewers | Inspect the PR head against its base in isolated checkouts after publication. | Return independent verdicts through the [deployment pipeline](DEPLOYMENT_PIPELINE.md). |

Count both Astra roles together. Queue additional work unless the user explicitly confirms more than three concurrent Astra workers.

| Model | Setting | Use |
| --- | --- | --- |
| `gemini-4-neon` | `thought_level: high` | Orchestration and initial review |
| `gpt-6-luna` | `reasoningEffort: medium` | Clean-room review of verified Dependabot dependency bumps to `uat` |
| `gpt-6.3-astra` | `reasoningEffort: medium` | Small, scoped tasks |
| `gpt-6.3-astra` | `reasoningEffort: high` | Substantial features or designs |
| `gpt-6.3-astra` | `reasoningEffort: xhigh` | Complex architecture or debugging |
| `gpt-6.3-astra` | `reasoningEffort: persistent` | Huge, self-verifiable autonomous runs only |

## Isolate and integrate work

1. Fetch `origin`. Start each major addition, feature or independent PR in a dedicated local worktree on its own `feature/*` branch from `origin/uat`. Bootstrap gitignored dependencies (such as `npm ci`) in a fresh worktree before running checks.
2. Allow only one writer at a time in the feature worktree. Keep the tree stable during testing and review.
3. For parallel workers, use T3 Code delegation with `isolation: "worktree"` for each child, even for independent areas. Use T3's checkout directly. Do not script child checkouts. Children start at the parent commit and exclude dirty edits. Serialize dependent work if a child needs pending edits.
4. Assign an owner for each shared interface, lockfile and generated output. Agree on integration order for overlapping areas. Keep branches, build outputs and test artifacts separate.
5. Workers leave edits available for Neon and never merge or finalize independently. Neon transfers each complete diff, including new and binary files, into the feature tree. For existing verified worker commits, inspect the SHAs and use `git cherry-pick --no-commit` to integrate without committing before the gates. Resolve conflicts and review the combined result.
6. Compare the integrated files with every worker report. Retain child worktrees until all changes are accounted for and preserved. Remove merged or obsolete worktrees only after checking for remaining edits, untracked files and unique commits.

## Check each handoff

### Orchestrator brief → Astra

- [ ] Specify role, effort, base revision, worktree, owned files and exclusions.
- [ ] Define interfaces, dependencies, acceptance criteria, required checks and jam timing constraints.

### Astra completion & E2E report → orchestrator

- [ ] Identify the worktree, base SHA, runtime environment, changed, deleted and new files, and any existing commits. Return the complete diff and summarize decisions.
- [ ] Run unit tests (`npm test`) and literal E2E tests during execution. Boot the live build in Chromium via Playwright, drive real inputs through gameplay loops, inspect UI/HUD and rendering, check console and page errors, and exercise failure and recovery edge cases. Static checks and code reading cannot establish live behavior.
- [ ] Pre-jam, before a playable entry point exists, use the in-memory Playwright smoke harness (`npm run test:smoke`) plus repository and CLI probes. Include supporting checks as applicable (typecheck, lint, script syntax, build, ZIP packaging and Markdown links).
- [ ] Report commands, results, input sequences, expected and observed behavior and a verdict for each criterion. Include logs or captures, failure reproduction steps, skipped or blocked checks and remaining risks.

### Orchestrator review & PR readiness

- [ ] Inspect the integrated diff, untracked files and Astra’s unit and E2E evidence for scope, quality, architecture or design fit, regressions and jam compliance. Check required log and disclosure edits.
- [ ] Fix tiny issues directly or send Astra specific locations, expected behavior and evidence for rework. Have Astra retest the revised change before reviewing it again.
- [ ] After approval, confirm the staged diff matches the verified change and commit with a clear proof-of-work message. For a new PR, present the verified changes in the [AGENTS.md Status-Column Dashboard](../AGENTS.md#suggested-format-for-status-updates-and-multi-point-reports) and await explicit user approval before pushing and opening the PR.

## Resolve failures and advance

Report failures to Neon. A blocked required check keeps the gate open. If integration or a correction changes the tested result, Astra reruns unit and E2E tests on the integrated change and Neon reviews the updated diff and evidence before committing.

Never open PRs automatically. Pass `stack: false` when creating PRs to `uat`. For an existing PR, push the verified fix directly to its branch. Clean-room reviewers never merge PRs. Follow the [review isolation rules](DEPLOYMENT_PIPELINE.md#run-the-review-loop) for initial reviews and retries.

The [deployment pipeline](DEPLOYMENT_PIPELINE.md) requires `checks` and `agent-review/neon` for `uat`. Only this repository's `uat` can advance to `main` through an RC PR. Require `checks`, `rc-source-check` and parallel `agent-review/neon` and `agent-review/astra` verdicts. Clean-room reviewers use `high` except Luna 6 (`medium`) for verified Dependabot bumps to `uat`. Keep blocking findings tightly scoped to (1) directly provable bugs backed by realistic unit or E2E tests, or (2) consistency with the codebase's architecture and coding styles (plus official jam-rule compliance)—never purely theoretical scenarios. Past **3 review cycles** on a PR, clean-room reviewers block only on Critical issues and log non-critical items as follow-ups; completed review threads auto-settle once their verdicts are published.

Once approved by the user and opened to `uat`, the originating Neon orchestrator thread calls `watch_pull_request` with `until: "merged"`. For an approved RC PR to `main`, it also watches the PR across checks, clean-room reviews and rework until all four required gates pass on the current head SHA—never auto-merging `main`. On each wake, it checks the current head SHA and acts without waiting for the user:

- **All required gates pass**
  - **`uat` PR** — Automatically merge the verified head into `uat` (squash for features; merge commit for `main` → `uat` sync PRs).
  - **`main` RC PR** — Do **not** merge. Call `unwatch_pull_request` and hand off for explicit human merge approval.
- **Review denied or checks fail** — Assess every finding. If no change is needed, post concrete counter-evidence on the PR and [requeue review or rerun the failed check](DEPLOYMENT_PIPELINE.md#pr-review-outcomes). Otherwise, coordinate fixes, have Astra rerun unit and E2E tests and review the revised diff and evidence. After approval, commit and push the new head for fresh checks and clean-room review (for `main` RC PRs, land fixes through a `feature/*` → `uat` PR to advance the RC head). Keep watching through retries and pushes until the `uat` PR is merged or the `main` RC PR is green and handed off for human merge approval.

If GitHub rejects a synchronous merge for a PR that belongs or previously belonged to a stack, use `pull_request_merge` with `stack: true` for an [asynchronous merge](https://docs.github.com/en/pull-requests/reference/stacked-pull-requests-apis-and-webhooks). First verify every open layer below it is authorized to merge too. Preserve the required method (`merge` for RCs and syncs, `squash` for features).

## Check the jam window

Check the [official rules](https://joinaigamejam.com/#/rules) and [FAQ](https://joinaigamejam.com/#/faq) directly before making a ruling.

- **Pre-jam** — Keep work general-purpose. Defer game-specific designs, prompts, code, prototypes and assets until January 1, 2027 at 00:00 CST (`2027-01-01T06:00:00Z`).
- **January 1 onward** — Once the window opens, apply the same review loop to game-specific work. Keep dated proof of work. Record significant milestones in [JAM_LOG.md](../JAM_LOG.md) and maintain third-party credits, licenses and AI tool usage in [CREDITS_AND_DISCLOSURES.md](../CREDITS_AND_DISCLOSURES.md) throughout preparation and development.
