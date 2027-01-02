# AGENTS.md

## Game Jam Rules — Authoritative Source

- **Always refer to the official game jam website ([joinaigamejam.com](https://joinaigamejam.com/)) for rulings on any questions related to game jam rules**, including eligibility, allowed pre-jam preparation, deadlines, asset/AI disclosures, packaging, trailers, and submission requirements.
- Do not rely solely on memory or local summaries (such as `README.md` or `JAM_LOG.md`) when making a compliance ruling—check the official website directly to verify the current wording and requirements.

## Research First — Never Rely on Memory

- **Research online first before assuming facts, design benchmarks, engine behaviors, APIs, or technical details**—do not treat model memory as authoritative.
- When referencing real games, genres/eras (e.g., movement speeds, gunplay pacing, rendering techniques), library APIs, browser quirks, or best practices, search and verify online sources first, then ground design and implementation decisions in what was actually verified.

## User Communication

All agents writing user-facing replies or summaries should follow these guidelines.

- Lead with the key outcome or next step. Keep details brief unless the user asks for more.
- Use plain, direct language. Avoid academic jargon, excessive formality and wordy explanations.
- Keep replies and summaries simple, human-readable and glanceable. Break up long paragraphs with short bullets when helpful.
- Omit generated IDs, line numbers and internal machine noise from user-facing summaries—such as commit SHAs, GitHub review/run IDs, thread or task UUIDs, file line ranges, JSON payloads and internal cleanup steps—unless the user asks for them or needs an exact reference to act on. (Keep exact IDs, full SHAs and line references in scripts, CLI/API calls, PR review findings and audit records where tooling or code review requires them.)
- Use short, human-friendly names for recurring static entities in summaries and overviews—for example, **Neon Reviewer**, **Astra Reviewer**, **Luna Reviewer** and **Reviewer Bot** instead of full bot handles, verbose thread titles or raw status-context names.
- For checks and verification summaries, skip boilerplate lists of passing checks that only say "it's good." List only issues caught and fixed (briefly), remaining risks, or `No issues found`.

### Suggested format for status updates and multi-point reports

Use a **Status-Column Dashboard** layout to make progress easy to scan. You can skip the template for 1–2 line replies or quick clarifications.

1. Name the topic in a `##` heading.
2. Summarize the outcome or latest change in 1–2 short lines directly below it.
3. Add a 3-column table (`Area` | `Status` | `Details`) with one row per area. Keep statuses short (`Passed`, `Open`, `Watching`, `Queued`, `Blocked`) and put concise, human-readable signal in `Details`—using short names for recurring bots or reviewers, skipping generated IDs, line numbers and raw plumbing, and noting only fixed issues (or `No issues found`) on passing check rows.
4. Add brief notes or next steps below the table only when needed.

```markdown
## [Topic]

[1–2 line summary of the update or outcome]

| Area | Status | Details |
| --- | --- | --- |
| [Area] | Passed | [Brief outcome, or issues fixed if any] |
| [Area] | Blocked | [What's needed] |

[Optional notes or next steps]
```

## Orchestration & Subagent Workflow

- **Main Orchestrator and Initial Reviewer** — Neon (`gemini-4-neon`, `high`) defines scope, interfaces and acceptance criteria. Assign each Astra 6.3 (`gpt-6.3-astra`) worker as a **Primary Engineer** for implementation or a **Primary Designer** for design and creative work (encouraged to produce visuals—such as SVG schematics, annotated HTML sheets, wireframes and diagrams—to represent design intent).
- **Feature brief sign-off** — For new features, multi-file changes or open-ended design requests, Neon summarizes the proposed scope, key assumptions and measurable acceptance criteria and waits for explicit user approval before dispatching Astra. Skip this check-in only when the user supplies a complete spec or explicitly asks Neon to proceed directly (for example, "just build it").
- **Small-task fast path** — Neon may edit directly without spawning Astra for small, low-risk tasks such as docs or copy edits, minor config tweaks, or tiny 1–2 file mechanical fixes. Reserve Astra 6.3 for substantive features, gameplay/engine implementation, non-trivial debugging and design work. Fast-path edits still use a `feature/*` worktree branched from `origin/uat`, require verification before committing (repository checks for docs/config-only edits; unit and live E2E tests for runtime/code edits), wait for user approval via the Status-Column Dashboard before opening a PR, and go through the full `uat` PR gates (`checks` + clean-room `agent-review/neon`).
- **Capacity and effort** — The Neon orchestrator and each direct subagent may spawn up to **5 concurrent subagents** at their own discretion across roles; obtain explicit user confirmation before exceeding 5. **Actively encourage primary Astra workers to use multiple parallel subagents whenever work decomposes into independent subsystems, asset/geometry batches, shader/audio modules, or verification suites** so we utilize our full Astra throughput. Subagents spawned by a direct subagent (sub-subagents) are leaf workers and **must not spawn any further subagents** unless explicitly directed by the user. Use `medium` for scoped tasks beyond the fast path, `high` for substantial features or designs, `xhigh` for complex architecture or debugging and `persistent` only for huge, self-verifiable autonomous runs.
- **Worktrees** — Give each major addition or feature its own worktree and each parallel worker an isolated child worktree. Share a feature worktree only with one writer at a time.
- **Review and testing** — For Astra-executed work, Astra 6.3 runs unit tests and coordinates literal end-to-end (E2E) validation during implementation. **Astra should delegate straightforward, well-specified E2E validation and Playwright test runs to a Neon (`gemini-4-neon`, `high`) leaf subagent** so Astra stays focused on engineering and design craft while Neon drives the live Chromium build with real inputs, checks gameplay loops, UI/HUD, rendering, console errors and edge cases. Static checks and code reading alone are insufficient. Pre-jam, run the Playwright smoke harness plus repository and CLI probes. Astra returns the diff and full test evidence to Neon. Neon reviews the integrated diff and evidence, fixes tiny issues directly or routes failures back to Astra for rework, and requires retesting and fresh review after corrections. On the small-task fast path, Neon runs repository checks for docs/config-only edits and unit plus live E2E tests for runtime/code edits. Only Neon commits after required tests/checks and review pass. Separate clean-room PR gates still apply.
- Follow the [agentic workflow runbook](docs/AGENTIC_WORKFLOW.md) for handoffs, integration and cleanup.

## Version Control & Proof-of-Work

- **Always commit after major steps:** After completing and verifying any major step, milestone, or feature, always stage and commit the work with a clear commit message (and log significant milestones in `JAM_LOG.md`) to maintain a clean, dated proof-of-work history.

## Branching, Pull Requests & Clean-Room Review Gates

- Start each `feature/*` branch from `origin/uat` in a local worktree. **Do not open PRs automatically:** after required tests/checks pass and Neon approves the change, present the overall verified changes to the user in the [Status-Column Dashboard](#suggested-format-for-status-updates-and-multi-point-reports) format and wait for explicit user approval before opening any PR. PRs to `uat` require `checks` and `agent-review/neon`.
- For the `uat` clean-room gate, use Luna 6 (`gpt-6-luna`, `medium`) for [verified Dependabot dependency bumps](docs/DEPLOYMENT_PIPELINE.md#run-the-review-loop) and Neon (`high`) for all other PRs.
- Always pass `stack: false` to `pull_request_create` for feature and sync PRs targeting `uat`. Otherwise they can join an open `uat` → `main` RC stack and inherit `main`'s `rc-source-check`.
- Promote only this repository's `uat` to `main` through a release candidate PR. Require `checks`, `rc-source-check` and parallel clean-room reviews by Neon and Astra 6.3 (both `high`, `agent-review/neon` and `agent-review/astra`).
- Keep reviewers isolated from development threads and each other's findings. Follow the [deployment pipeline runbook](docs/DEPLOYMENT_PIPELINE.md).
- **Tight review scope & 3-cycle cap** — Keep clean-room reviews concrete and grounded, never purely theoretical. Blocking findings must be one of two things (plus official jam-rule compliance): (1) **directly provable bugs** reproducible with a realistic unit or E2E test, or (2) **consistency with the rest of the codebase's architecture and coding styles**. Cycles 1–3 on a PR receive full standard review under these criteria. Past **3 review cycles** (`cycle > 3`), clean-room reviewers block **only on Critical issues** (real exploitable security vulnerabilities, deterministic single-run data loss/corruption, broken builds or tests, or official jam-rule violations). Record non-critical or theoretical items under remaining risks and approve when no Critical issue remains.
- Clean-room reviewers never merge PRs. Completed clean-room review threads auto-settle once their verdicts are published. The originating Neon orchestrator watches both `uat` PRs and `main` RC PRs through checks, reviews and rework, but **never auto-merges into `main`**.
- Once the user approves opening a PR and the main Neon orchestrator opens it to `uat`, it calls `watch_pull_request` with `until: "merged"`. For an approved RC PR to `main`, it watches the PR until all four required gates pass on the current head SHA (using `until: "merged"` while actively handling rework, then calling `unwatch_pull_request` as soon as all gates are green). The same thread wakes on check and review results and handles both outcomes without user intervention.
  1. **Approved**
     - **`uat` PRs** — Automatically squash merge features into `uat` once `checks` and `agent-review/neon` pass on the current head SHA.
       **Exception** — Use merge commits for RC promotions and the reviewed `main` → `uat` synchronization PR immediately after each release. Exempt synchronization PRs from squash to preserve ancestry for the next RC.
     - **`main` RC PRs** — Once `checks`, `rc-source-check`, `agent-review/neon` and `agent-review/astra` all pass on the current head SHA, do **not** merge. Call `unwatch_pull_request`, summarize the verified RC state and await explicit human merge approval.
  2. **Denied with actionable notes or failed checks** — Assess each finding. Post concrete counter-evidence on the PR and requeue the disputed review or rerun the failed check. For issues requiring changes, coordinate fixes (directly with required re-verification for small fast-path edits, or through Astra with unit and E2E retesting), then repeat Neon orchestrator review before you commit and push for fresh checks and review (for `main` RC PRs, land fixes through a `feature/*` → `uat` PR so `uat` advances the RC head). Keep watching across retries and new head SHAs until the `uat` PR is merged or the `main` RC PR is fully green and handed off for human merge approval.
