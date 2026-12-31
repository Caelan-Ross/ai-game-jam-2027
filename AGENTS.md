# AGENTS.md

## Game Jam Rules — Authoritative Source

- **Always refer to the official game jam website ([joinaigamejam.com](https://joinaigamejam.com/)) for rulings on any questions related to game jam rules**, including eligibility, allowed pre-jam preparation, deadlines, asset/AI disclosures, packaging, trailers, and submission requirements.
- Do not rely solely on memory or local summaries (such as `README.md` or `JAM_LOG.md`) when making a compliance ruling—check the official website directly to verify the current wording and requirements.

## Orchestration & Subagent Workflow

- **Main Orchestrator:** Use **Neon** (Gemini Neon) as the main orchestrator.
- **Task Delegation:** Delegate implementation/execution tasks to **Astra 6.3** subagents.
- **Concurrency Limit:** Do not launch **more than 3** Astra 6.3 subagents at once without asking the user for confirmation first.
- **Review Requirement:** All work produced by Astra 6.3 subagents must be reviewed and verified by the main orchestrator (Neon) before finalizing or reporting back to the user.
- **Reasoning Levels:**
  - **Neon (Orchestrator & Reviewer):** `high`
  - **Astra 6.3 (Subagents):** `medium` for small/scoped tasks, `high` for substantial features, `xhigh` for complex architecture/debugging, and `persistent` only for huge, self-verifiable autonomous runs.

## Version Control & Proof-of-Work

- **Always commit after major steps:** After completing and verifying any major step, milestone, or feature, always stage and commit the work with a clear commit message (and log significant milestones in `JAM_LOG.md`) to maintain a clean, dated proof-of-work history.

## Branching, Pull Requests & Clean-Room Review Gates

- Start each `feature/*` branch from `origin/uat` in a local worktree. Open a PR to `uat` and require `checks` plus clean-room Neon (`high`, `agent-review/neon`).
- Promote only this repository's `uat` to `main` through a release candidate PR. Require `checks`, `rc-source-check` and parallel clean-room reviews by Neon and Astra 6.3 (both `high`, `agent-review/neon` and `agent-review/astra`).
- Keep reviewers isolated from development threads and each other's findings. Follow the [deployment pipeline runbook](docs/DEPLOYMENT_PIPELINE.md).
