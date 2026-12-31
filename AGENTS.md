# AGENTS.md

## Game Jam Rules — Authoritative Source

- **Always refer to the official game jam website ([joinaigamejam.com](https://joinaigamejam.com/)) for rulings on any questions related to game jam rules**, including eligibility, allowed pre-jam preparation, deadlines, asset/AI disclosures, packaging, trailers, and submission requirements.
- Do not rely solely on memory or local summaries (such as `README.md` or `JAM_LOG.md`) when making a compliance ruling—check the official website directly to verify the current wording and requirements.

## User Communication

All agents replying to the user in the main thread should follow these guidelines.

- Lead with the key outcome or next step. Keep details brief unless the user asks for more.
- Use plain, direct language. Avoid academic jargon, excessive formality and wordy explanations.
- Keep replies easy to scan. Break up long paragraphs with short bullets when helpful.

## Orchestration & Subagent Workflow

- **Main Orchestrator and Initial Reviewer** — Neon (`gemini-4-neon`, `high`) defines scope, interfaces and acceptance criteria. Assign each Astra 6.3 (`gpt-6.3-astra`) worker as a **Primary Engineer** for implementation or a **Primary Designer** for design and creative work.
- **Capacity and effort** — Obtain explicit user confirmation before exceeding three concurrent Astra workers across both roles. Use `medium` for scoped tasks, `high` for substantial features or designs, `xhigh` for complex architecture or debugging and `persistent` only for huge, self-verifiable autonomous runs.
- **Worktrees** — Give each major addition or feature its own worktree and each parallel worker an isolated child worktree. Share a feature worktree only with one writer at a time.
- **Review and testing** — Astra returns changes and self-checks to Neon. Neon reviews the integrated diff, then dispatches a separate Neon testing subagent (`high`) after approval to perform literal end-to-end testing of the running game or feature (e.g., driving the live browser build with Playwright to playtest real inputs, gameplay loops, UI/rendering, runtime errors and edge cases—not simply revalidating static checks, unit tests or code). Route failures through the orchestrator for fixes, fresh review and retesting. Only the orchestrator commits and advances the change after both gates pass. Separate clean-room PR gates still apply.
- Follow the [agentic workflow runbook](docs/AGENTIC_WORKFLOW.md) for handoffs, integration and cleanup.

## Version Control & Proof-of-Work

- **Always commit after major steps:** After completing and verifying any major step, milestone, or feature, always stage and commit the work with a clear commit message (and log significant milestones in `JAM_LOG.md`) to maintain a clean, dated proof-of-work history.

## Branching, Pull Requests & Clean-Room Review Gates

- Start each `feature/*` branch from `origin/uat` in a local worktree. Open a PR to `uat` and require `checks` plus clean-room Neon (`high`, `agent-review/neon`).
- Promote only this repository's `uat` to `main` through a release candidate PR. Require `checks`, `rc-source-check` and parallel clean-room reviews by Neon and Astra 6.3 (both `high`, `agent-review/neon` and `agent-review/astra`).
- Keep reviewers isolated from development threads and each other's findings. Follow the [deployment pipeline runbook](docs/DEPLOYMENT_PIPELINE.md).
- **Every reviewed PR targeting `uat` has two possible outcomes** (this rule applies only to `uat`, not `main`).
  1. **Approved** — Squash merge into `uat` once all required checks and clean-room Neon review pass on the current head SHA.
  2. **Denied with actionable notes** — The orchestrator or engineer must review each finding and either post concrete evidence on the PR showing why no change is needed or which assumption is incorrect and requeue review, or fix it as suggested or as the engineer determines best. For fixes, repeat orchestrator review and independent testing before Neon commits, pushes and requests fresh review of the new head SHA.
