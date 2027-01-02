# Agentic workflow

Neon owns the feature from dispatch through the PR to `uat`. Review and test the same integrated change before each proof-of-work commit. Follow [AGENTS.md](../AGENTS.md) for repository policy.

## Run the feature loop

```mermaid
flowchart TD
    A["Neon scopes the task"] -->|New feature or open-ended design| A1["Neon posts scope, assumptions and acceptance criteria"]
    A1 -->|User approves brief| B["Astra implements and runs unit and live E2E tests"]
    A -->|Explicit spec or proceed directly| B
    A -->|Small-task fast path| B2["Neon edits directly and runs required checks"]
    B --> C["Neon reviews the integrated diff and test evidence"]
    B2 --> C
    C -->|Changes required| D["Neon fixes tiny issues or assigns rework to Astra"]
    D -->|Astra rework| B
    D -->|Fast-path rework| B2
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
| 1. Scope & Sign-off | Neon orchestrator | For new features or open-ended work, user approves the short brief (scope, assumptions, acceptance criteria). Skipped for explicit specs, direct-build requests or small fast-path tasks. |
| 2. Execute & Verify | Astra 6.3 worker (or Neon on fast path) | Astra returns the diff, unit and live E2E test evidence and remaining risks. On the small-task fast path, Neon edits directly and runs repo checks (docs/config-only) or unit + live E2E tests (runtime/code). |
| 3. Review | Neon orchestrator | Approve the integrated diff and verification evidence against the brief and jam rules, or request corrections and retesting. |
| 4. Commit & Advance | Neon orchestrator | Commit the approved change. For a new PR, present the Status-Column Dashboard and wait for explicit user approval before opening the `uat` PR. |

## Assign roles

| Role | Responsibility | Handoff |
| --- | --- | --- |
| Neon orchestrator, general engineer & reviewer | Align on briefs with the user, handle general gameplay/UI/menu/systems/state/balance/test/docs engineering (directly or via up to 5 Neon subagents), define interfaces, integrate changes, review all diffs/evidence, and own commits and PRs. | Run unit + live E2E tests (or delegate to a Neon E2E subagent), approve the change, and own commits and PRs. |
| Astra 6.3 Primary Visual / 3D Engineer | High-leverage 3D procedural geometry/models, shaders, materials, lighting, complex physics/AI architecture and hard debugging. Run on its main thread (or at most 1–2 targeted Astra subagents) to conserve weekly ChatGPT quota. | Run unit tests, delegate straightforward written-out E2E validation runs to a Neon (`gemini-4-neon`, `high`) leaf subagent, and return the diff and full evidence to Neon. |
| Astra 6.3 Primary Designer | Level and world blueprints, game/art/UX direction, visual readability, polish specifications and visual design representations (SVG schematics, annotated HTML visual sheets, UI/HUD wireframes, silhouette boards and Mermaid diagrams). Run on its main thread (or at most 1–2 targeted Astra subagents). | Delegate straightforward E2E/visual validation runs to a Neon (`gemini-4-neon`, `high`) leaf subagent when applicable, and return design decisions, deliverables, diff and evidence to Neon. |
| Neon E2E Testing & Review Leaf Subagent | Spawned by Astra or Neon to execute straightforward, written-out live E2E and Playwright validation, screenshot/visual audits, and context-rich or minimal-context reviews without consuming ChatGPT quota. | Return concrete E2E verdicts, commands, screenshots/logs and failure reproductions to its parent agent. |
| Clean-room PR reviewers | Inspect the PR head against its base in isolated checkouts after publication. | Return independent verdicts through the [deployment pipeline](DEPLOYMENT_PIPELINE.md). |

**Quota-smart concurrency:** Neon may spawn up to **5 concurrent Neon subagents** at its discretion. Keep **Astra 6.3** focused on visuals, design, and hard 3D/architecture work—prefer Astra's main thread or at most **1–2 targeted Astra subagents** instead of broad Astra fan-out (obtain explicit user confirmation before exceeding 3 concurrent direct Astra workers). Subagents spawned by a direct subagent (sub-subagents) are leaf workers and **must not spawn any further subagents** unless explicitly directed by the user.

| Model | Setting | Use |
| --- | --- | --- |
| `gemini-4-neon` | `thought_level: high` | Orchestration, general gameplay/UI/systems engineering, unit tests, visual/design reviews and all live E2E validation subagents |
| `gpt-6-luna` | `reasoningEffort: medium` | Clean-room review of verified Dependabot dependency bumps to `uat` |
| `gpt-6.3-astra` | `reasoningEffort: medium` | Scoped visual/3D or design tweaks |
| `gpt-6.3-astra` | `reasoningEffort: high` | Primary 3D geometry/shaders/materials, level/visual design and hard architecture/debugging (default for Astra) |
| `gpt-6.3-astra` | `reasoningEffort: xhigh` | Major visual/level design or complex 3D architecture milestones |
| `gpt-6.3-astra` | `reasoningEffort: persistent` | Huge autonomous 3D/visual runs only with explicit owner approval |

## Isolate and integrate work

1. Fetch `origin`. Start each major addition, feature or independent PR in a dedicated local worktree on its own `feature/*` branch from `origin/uat`. Bootstrap gitignored dependencies (such as `npm ci`) in a fresh worktree before running checks.
2. Allow only one writer at a time in the feature worktree. Keep the tree stable during testing and review.
3. For parallel workers, use T3 Code delegation with `isolation: "worktree"` for each child, even for independent areas. Use T3's checkout directly. Do not script child checkouts. Children start at the parent commit and exclude dirty edits. Serialize dependent work if a child needs pending edits.
4. Assign an owner for each shared interface, lockfile and generated output. Agree on integration order for overlapping areas. Keep branches, build outputs and test artifacts separate.
5. Workers leave edits available for Neon and never merge or finalize independently. Neon transfers each complete diff, including new and binary files, into the feature tree. For existing verified worker commits, inspect the SHAs and use `git cherry-pick --no-commit` to integrate without committing before the gates. Resolve conflicts and review the combined result.
6. Compare the integrated files with every worker report. Retain child worktrees until all changes are accounted for and preserved. Remove merged or obsolete worktrees only after checking for remaining edits, untracked files and unique commits.

## Check each handoff

### Feature brief sign-off → user

- [ ] For new features, multi-file changes or open-ended design requests, post a brief summary of proposed scope, key assumptions, owned areas and measurable acceptance criteria.
- [ ] Wait for explicit user approval before dispatching Astra. Skip this gate only when the user already supplied a complete spec or explicitly asked Neon to proceed directly (for example, "just build it").

### Neon general engineering & fast path

- [ ] Use Neon (directly or via Neon subagents) for general gameplay/UI/menu wiring, state machines, balance/loot/audio parameter tweaks, save/load, docs, unit tests, reviews, and live E2E validations. Reserve Astra 6.3 for 3D procedural geometry/models, shaders/materials, level/visual/art design, and genuinely hard architecture or debugging.
- [ ] Work in a dedicated `feature/*` worktree branched from `origin/uat`.
- [ ] For docs/config-only edits, run applicable repository checks (`npm run typecheck`, `npm test`, script syntax, `node scripts/lint-workflows.mjs` and Markdown link checks) instead of browser E2E tests. For runtime or code edits, run unit tests and live E2E tests before committing.
- [ ] Present the verified changes in the Status-Column Dashboard and wait for user approval before opening the `uat` PR. Once opened, the PR still requires `checks` and clean-room `agent-review/neon` before auto-merging into `uat`.

### Orchestrator brief → Astra

- [ ] Specify role, effort, base revision, worktree, owned files and exclusions.
- [ ] Define interfaces, dependencies, acceptance criteria, required checks and jam timing constraints.

### Astra completion & E2E report → orchestrator

- [ ] Identify the worktree, base SHA, runtime environment, changed, deleted and new files, and any existing commits. Return the complete diff and summarize decisions.
- [ ] Run unit tests (`npm test`) and coordinate literal E2E validation during execution. **Delegate straightforward, well-specified E2E validation runs to a Neon (`gemini-4-neon`, `high`) leaf subagent** to boot the live build in Chromium via Playwright, drive real inputs through gameplay loops, inspect UI/HUD and rendering, check console and page errors, and exercise failure and recovery edge cases. Static checks and code reading cannot establish live behavior.
- [ ] Pre-jam, before a playable entry point exists, use the in-memory Playwright smoke harness (`npm run test:smoke`) plus repository and CLI probes. Include supporting checks as applicable (typecheck, lint, script syntax, build, ZIP packaging and Markdown links).
- [ ] Report commands, results, input sequences, expected and observed behavior and a verdict for each criterion. Include logs or captures, failure reproduction steps, skipped or blocked checks and remaining risks.

### Orchestrator review & PR readiness

- [ ] Inspect the integrated diff, untracked files and verification evidence (Astra’s unit/E2E report, or Neon’s fast-path checks) for scope, quality, architecture or design fit, regressions and jam compliance. Check required log and disclosure edits.
- [ ] Fix tiny issues directly or send Astra specific locations, expected behavior and evidence for rework. Rerun required checks or have Astra retest the revised change before reviewing it again.
- [ ] After approval, confirm the staged diff matches the verified change and commit with a clear proof-of-work message. For a new PR, present the verified changes in the [AGENTS.md Status-Column Dashboard](../AGENTS.md#suggested-format-for-status-updates-and-multi-point-reports) and await explicit user approval before pushing and opening the PR.

## Resolve failures and advance

Report failures to Neon. A blocked required check keeps the gate open. If integration or a correction changes the tested result, rerun required checks (or have Astra rerun unit and E2E tests) on the integrated change and review the updated diff and evidence before committing.

Never open PRs automatically. Pass `stack: false` when creating PRs to `uat`. For an existing PR, push the verified fix directly to its branch. Clean-room reviewers never merge PRs. Follow the [review isolation rules](DEPLOYMENT_PIPELINE.md#run-the-review-loop) for initial reviews and retries.

The [deployment pipeline](DEPLOYMENT_PIPELINE.md) requires `checks` and `agent-review/neon` for `uat`. Only this repository's `uat` can advance to `main` through an RC PR. Require `checks`, `rc-source-check` and parallel `agent-review/neon` and `agent-review/astra` verdicts. Clean-room reviewers use `high` except Luna 6 (`medium`) for verified Dependabot bumps to `uat`. Keep blocking findings tightly scoped to (1) directly provable bugs backed by realistic unit or E2E tests, or (2) consistency with the codebase's architecture and coding styles (plus official jam-rule compliance)—never purely theoretical scenarios. Past **3 review cycles** on a PR, clean-room reviewers block only on Critical issues and log non-critical items as follow-ups; completed review threads auto-settle once their verdicts are published.

Once approved by the user and opened to `uat`, the originating Neon orchestrator thread calls `watch_pull_request` with `until: "merged"`. For an approved RC PR to `main`, it also watches the PR across checks, clean-room reviews and rework until all four required gates pass on the current head SHA—never auto-merging `main`. On each wake, it checks the current head SHA and acts without waiting for the user:

- **All required gates pass**
  - **`uat` PR** — Automatically merge the verified head into `uat` (squash for features; merge commit for `main` → `uat` sync PRs).
  - **`main` RC PR** — Do **not** merge. Call `unwatch_pull_request` and hand off for explicit human merge approval.
- **Review denied or checks fail** — Assess every finding. If no change is needed, post concrete counter-evidence on the PR and [requeue review or rerun the failed check](DEPLOYMENT_PIPELINE.md#pr-review-outcomes). Otherwise, coordinate fixes (directly with required re-verification for small fast-path edits, or through Astra with unit and E2E retesting) and review the revised diff and evidence. After approval, commit and push the new head for fresh checks and clean-room review (for `main` RC PRs, land fixes through a `feature/*` → `uat` PR to advance the RC head). Keep watching through retries and pushes until the `uat` PR is merged or the `main` RC PR is green and handed off for human merge approval.

If GitHub rejects a synchronous merge for a PR that belongs or previously belonged to a stack, use `pull_request_merge` with `stack: true` for an [asynchronous merge](https://docs.github.com/en/pull-requests/reference/stacked-pull-requests-apis-and-webhooks). First verify every open layer below it is authorized to merge too. Preserve the required method (`merge` for RCs and syncs, `squash` for features).

## Check the jam window

Check the [official rules](https://joinaigamejam.com/#/rules) and [FAQ](https://joinaigamejam.com/#/faq) directly before making a ruling.

- **Pre-jam** — Keep work general-purpose. Defer game-specific designs, prompts, code, prototypes and assets until January 1, 2027 at 00:00 CST (`2027-01-01T06:00:00Z`).
- **January 1 onward** — Once the window opens, apply the same review loop to game-specific work. Keep dated proof of work. Record significant milestones in [JAM_LOG.md](../JAM_LOG.md) and maintain third-party credits, licenses and AI tool usage in [CREDITS_AND_DISCLOSURES.md](../CREDITS_AND_DISCLOSURES.md) throughout preparation and development.
