# AI Game Jam 2027 — Compliance & Development Log

Proof-of-work and rule-compliance audit log for **Asmongold's AI Game Jam 2027** ([joinaigamejam.com](https://joinaigamejam.com/)).

## Official Jam Window & Rule Boundary

| Milestone | Central Time (CT) | UTC | Mountain Time (MT) |
| --- | --- | --- | --- |
| **Build Window Opens (Hard Cutoff)** | `2027-01-01 00:00:00 CST` | `2027-01-01T06:00:00Z` | `2026-12-31 23:00:00 MST` |
| **Submission Deadline** | `2027-01-28 23:59:59 CST` | `2027-01-29T05:59:59Z` | `2027-01-28 22:59:59 MST` |
| **Community Trailer Voting** | `2027-01-29` – `2027-01-31` | — | — |
| **Live Finals** | `2027-02-01` | — | — |

### Rule-Compliance Verification Checklist

#### Pre-Jam Period (Before `2027-01-01 00:00:00 CST` / `2027-01-01T06:00:00Z`)
- [x] **No game design documents (GDD)** or game-specific design specs in repo.
- [x] **No project-specific AI prompts** authored or stored.
- [x] **No game code, prototypes, menus, or levels** created.
- [x] **No game-specific art, characters, UI, or music** created.
- [x] **No itch.io page created** prior to Jan 1, 2027.
- [x] Only allowed pre-jam activities logged: workspace/workflow setup, learning tools/engines, team coordination, and collecting **general-purpose** open-source libraries, reusable utility systems, and licensed general-purpose asset packs.

#### Jam Build Period (`2027-01-01 00:00:00 CST` Onward)
- [ ] All game-specific design, prompts, code, art, audio, and levels created on or after `2027-01-01T06:00:00Z`.
- [ ] Dated proof-of-work maintained continuously (git commits, milestone screenshots, exports).
- [ ] All third-party libraries, reusable utilities, and licensed assets credited in [CREDITS_AND_DISCLOSURES.md](CREDITS_AND_DISCLOSURES.md).
- [ ] All AI tools/models disclosed accurately in [CREDITS_AND_DISCLOSURES.md](CREDITS_AND_DISCLOSURES.md) (or `None` selected on submission).
- [ ] New public itch.io page dated `2027-01-01` or later, verified with jam entry code, with a single compliant standalone ZIP (`<= 512 MiB` compressed / `<= 2 GiB` unpacked).
- [ ] Trailer (`60s+` total, `30s+` unedited gameplay) published cleanly with no prohibited links/QR codes/playtest requests.

---

## Reusable Resources, Third-Party Credits & AI Disclosures

All general-purpose open-source libraries, reusable utility systems, licensed general-purpose asset packs, and Jan 1+ AI tool disclosures are tracked in **[CREDITS_AND_DISCLOSURES.md](CREDITS_AND_DISCLOSURES.md)**.

Every addition to `CREDITS_AND_DISCLOSURES.md` must also receive a corresponding timestamped entry in the chronological log below.

---

## Entry Format & Audit Conventions

Each log entry records:
- **Timestamp (CT & UTC):** Exact `YYYY-MM-DD HH:MM:SS CST` and ISO-8601 UTC (`YYYY-MM-DDTHH:MM:SSZ`).
- **Phase:** `Pre-Jam Allowed` (before `2027-01-01T06:00:00Z`) or `Jam Build (Jan 1+)` (on or after `2027-01-01T06:00:00Z`).
- **Task / Action:** Concise description of what was added, changed, or verified.
- **Rule-Compliance Note:** Explicit confirmation of why the action complies with jam boundaries.
- **Git Commit / Evidence:** Commit hash(es), file paths, or dated artifacts providing verifiable proof-of-work.

---

## Timestamped Development & Compliance Log

| Timestamp (CT) | Timestamp (UTC) | Phase | Task / Action | Rule-Compliance Note | Git Commit / Evidence |
| --- | --- | --- | --- | --- | --- |
| `2026-12-30 20:14:58 CST` | `2026-12-31T02:14:58Z` | `Pre-Jam Allowed` | Initialized git repository with starter `README.md` and workspace icon (`assets/icon.svg`). | Allowed workspace/tooling setup only; no game-specific code, design, prompts, or assets. | `c857b1ffcf5ec6de5ab42c0c3c3391ed6b128d55` (`Initial commit`) |
| `2026-12-30 20:15:16 CST` | `2026-12-31T02:15:16Z` | `Pre-Jam Allowed` | Documented official AI Game Jam 2027 rules summary, schedule, eligibility requirements, and submission checklist in `README.md`. | Allowed rules reference & compliance preparation; no game-specific content. | `e8b970d9c440dd4cd1941c553909e7aaadec94c1` (`Add official AI Game Jam 2027 rules summary and checklist`) |
| `2026-12-30 20:38:56 CST` | `2026-12-31T02:38:56Z` | `Pre-Jam Allowed` | Created `JAM_LOG.md` (backfilled from git history) and `CREDITS_AND_DISCLOSURES.md` to track timestamped proof-of-work, general-purpose reusable resources, third-party licenses, and Jan 1+ AI disclosures. | Allowed workflow & compliance documentation only; strictly respects the `2027-01-01 00:00 CT` cutoff. | `499760f5681093b197b9743e645398b83813a0f5` (`Add timestamped compliance log and disclosures tracker`); `JAM_LOG.md`, `CREDITS_AND_DISCLOSURES.md` |
| `2026-12-30 20:40:05 CST` | `2026-12-31T02:40:05Z` | `Pre-Jam Allowed` | Created public GitHub repository `Caelan-Ross/ai-game-jam-2027`, linked `origin`, and pushed initial history (`master`). | Allowed version-control & workflow setup; establishes public, independently dated commit history with zero game-specific content. | `fe2dfb7` — https://github.com/Caelan-Ross/ai-game-jam-2027 |
| `2026-12-30 20:43:05 CST` | `2026-12-31T02:43:05Z` | `Pre-Jam Allowed` | Assembled browser 2D + 3D general-purpose toolkit (`package.json`, `vite.config.ts`, `tsconfig.json`, `toolkit/src/*`, `scripts/package-itch.mjs`), installed open-source 2D/3D engines, physics, audio, and OFL fonts, curated `resources/BROWSER_2D_3D_CATALOG.md`, and logged all licenses in `CREDITS_AND_DISCLOSURES.md`. | Allowed pre-jam collection of general-purpose open-source libraries, reusable utility systems, build tooling, and licensed fonts; zero game design, prompts, menus, levels, or game-specific code/assets. | `45d8b58` (`Add browser 2D and 3D general-purpose toolkit and catalog`); verified via `npm run typecheck` & `node --check scripts/package-itch.mjs` |
| `2026-12-30 20:48:00 CST` | `2026-12-31T02:48:00Z` | `Pre-Jam Allowed` | Added `miniplex` ECS & `@gltf-transform/*` (`scripts/optimize-glb.mjs`), reusable camera controllers (`Camera2DController`, `OrbitCamera3D`, `FirstPersonCamera3D`), reusable GLSL shader snippet library (`glslSnippets.ts`), and vendored CC0 general-purpose starter asset packs (Poly Haven 1K HDRIs & PBR textures; Kenney particle pack, prototype textures, interface SFX, impact SFX) under `assets/third-party/`. | Allowed pre-jam collection of general-purpose open-source libraries, reusable camera/shader utilities, and CC0 general-purpose assets; zero game-specific design, prompts, menus, levels, or code. | Committed with this entry (`Add 2D/3D cameras, GLSL snippets, ECS, GLB optimizer, and CC0 starter packs`); verified via `npm run typecheck` & script syntax checks |
| `2026-12-30 21:05:00 CST` | `2026-12-31T03:05:00Z` | `Pre-Jam Allowed` | Rechecked the live [rules](https://joinaigamejam.com/#/rules) and [FAQ](https://joinaigamejam.com/#/faq) and reconciled `README.md`. Researched community tools and workflows in the AI Game Jam Discord (`#ai-tools`, `#resources`, `#programming`, `#art`, `#audio`) and updated `resources/BROWSER_2D_3D_CATALOG.md`. Installed 20 MIT-licensed `ndragun92/gamedev-craft` skills (`9902ae2`) in `.agents/skills/`. Added `vitest` (`5.1.2`) and `@playwright/test` (`1.66.1`) for 37 toolkit unit tests and a Chromium smoke harness. Recorded all additions in `CREDITS_AND_DISCLOSURES.md`. | Rules reference and reusable tooling only. No game-specific design, prompts, code, menus, levels or assets. | `.agents/skills/LICENSE.gamedev-craft`, `package-lock.json`, `vitest.config.ts`, `playwright.config.ts`, `tests/unit/`, `tests/e2e/`. All 37 tests passed via `npm test`. |
| `2026-12-30 22:01:51 CST` | `2026-12-31T04:01:51Z` | `Pre-Jam Allowed` | Added [general-purpose CI](.github/workflows/ci.yml) and updated `CREDITS_AND_DISCLOSURES.md` and `POTENTIAL-TOOLS.md`. | Reusable checks only under the [jam rules](https://joinaigamejam.com/#/rules). Build, package validation and preview smoke testing require a root `index.html`, planned for the Jan 1 build window. No stub app, game-specific content or deployment. | Verified YAML, absent-entry detection, typecheck, 37 unit tests, both script syntax checks and the in-memory Chromium smoke test. |
| `2026-12-30 22:25:41 CST` | `2026-12-31T04:25:41Z` | `Pre-Jam Allowed` | Recorded the `master` → `main` rename, designed the `feature/*` → `uat` → `main` pipeline and added GitHub Actions gates, a clean-room reviewer status helper, unit tests and documentation. | General-purpose workflow setup under the [jam rules](https://joinaigamejam.com/#/rules). Zero game code and zero UAT hosting code. The staging slot is disabled. | [Gates](.github/workflows/pipeline-gates.yml), [helper](scripts/agent-review-status.mjs), [tests](tests/unit/agentReviewStatus.test.ts), [runbook](docs/DEPLOYMENT_PIPELINE.md) |
| `2026-12-30 22:45:50 CST` | `2026-12-31T04:45:50Z` | `Pre-Jam Allowed` | Documented the switch from interval polling to the event-driven GitHub Webhook → T3 Connect relay dispatcher for clean-room PR reviews. The relay filters out forks before dispatch and incurs zero idle runs. | Workflow documentation only under the [jam rules](https://joinaigamejam.com/#/rules). | Updated [runbook](docs/DEPLOYMENT_PIPELINE.md) with same-repository filters, live verification and manual reconciliation. |
| `2026-12-30 23:03:19 CST` | `2026-12-31T05:03:19Z` | `Pre-Jam Allowed` | Documented Astra engineering and design roles, worktree isolation, Neon review and independent E2E gameplay/Playwright testing before PRs. | General-purpose workflow documentation only under the [jam rules](https://joinaigamejam.com/#/rules). No game-specific content. | [Agent instructions](AGENTS.md), [workflow runbook](docs/AGENTIC_WORKFLOW.md), [deployment pipeline](docs/DEPLOYMENT_PIPELINE.md) |
| `2026-12-30 23:17:31 CST` | `2026-12-31T05:17:31Z` | `Pre-Jam Allowed` | Added two-outcome PR review policy for `uat` PRs (not `main`): squash merge when approved, or counter with evidence / fix on denial with actionable notes before re-review. | General-purpose workflow documentation only under the [jam rules](https://joinaigamejam.com/#/rules). No game-specific content. | [Policy](AGENTS.md), [workflow](docs/AGENTIC_WORKFLOW.md), [pipeline](docs/DEPLOYMENT_PIPELINE.md) |
| `2026-12-30 23:25:04 CST` | `2026-12-31T05:25:04Z` | `Pre-Jam Allowed` | Added guidance for concise, plain-English replies in the main thread. | General communication guidance only. No game-specific content. | [User communication](AGENTS.md#user-communication) |
| `2026-12-30 23:37:18 CST` | `2026-12-31T05:37:18Z` | `Pre-Jam Allowed` | Assigned automatic PR watching, rework and squash merging to the originating Neon orchestrator for `uat` only. | General-purpose workflow documentation only. No game-specific content. | [Policy](AGENTS.md), [workflow](docs/AGENTIC_WORKFLOW.md#resolve-failures-and-advance), [pipeline](docs/DEPLOYMENT_PIPELINE.md#uat-pr-review-outcomes) |
| `2026-12-30 23:55:50 CST` | `2026-12-31T05:55:50Z` | `Pre-Jam Allowed` | Added GitHub App authentication, native PR approvals and change requests pinned to the reviewed SHA, and linked commit statuses. | Reusable governance tooling only under the [jam rules](https://joinaigamejam.com/#/rules). No game-specific content. | [Authentication](scripts/github-app-auth.mjs), [review CLI](scripts/agent-review-status.mjs), [runbook](docs/DEPLOYMENT_PIPELINE.md) |
| `2026-12-31 00:17:42 CST` | `2026-12-31T06:17:42Z` | `Pre-Jam Allowed` | Required a single repository for reviewer App tokens and blocked credential fallback when an explicitly selected configuration file is missing. | Reusable review tooling only under the [jam rules](https://joinaigamejam.com/#/rules). No game-specific content. | [Authentication](scripts/github-app-auth.mjs), [regression tests](tests/unit/githubAppAuth.test.ts) |
| `2026-12-31 00:38:57 CST` | `2026-12-31T06:38:57Z` | `Pre-Jam Allowed` | Fixed five audited toolkit bugs (`SaveStorage` quota fallback precedence, `FixedTimestepLoop` visibility recovery and option validation, `AssetLoader` image abort handling, `InputManager` edge buffering and gamepad permission guard, `Camera2DController` roll transforms) and added six missing unit test suites (`AssetLoader`, `InputManager`, `AudioManager`, `OrbitCamera3D`, `FirstPersonCamera3D`, `PerfOverlay`). | Reusable game-agnostic toolkit fixes and tests only under the [jam rules](https://joinaigamejam.com/#/rules). No game-specific content. | [SaveStorage](toolkit/src/storage/SaveStorage.ts), [FixedTimestepLoop](toolkit/src/loop/FixedTimestepLoop.ts), [AssetLoader](toolkit/src/assets/AssetLoader.ts), [InputManager](toolkit/src/input/InputManager.ts), [Camera2DController](toolkit/src/camera/Camera2DController.ts), `tests/unit/` (130 tests passing) |
| `2026-12-31 00:45:52 CST` | `2026-12-31T06:45:52Z` | `Pre-Jam Allowed` | Isolated untrusted PR check execution with a credential-scrubbed runner (`scripts/clean-room-runner.mjs`), enforced full 40-char SHAs and App-only verdict publication with trusted live-PR re-verification (`publish`), separated optional `agent-review-queue/*` claim contexts from required `agent-review/*` verdict contexts, ignored untrusted status creators, paginated PR/status queries, and added comprehensive CLI unit tests. | Reusable review governance and security tooling only under the [jam rules](https://joinaigamejam.com/#/rules). No game-specific content. | [Runner](scripts/clean-room-runner.mjs), [Review CLI](scripts/agent-review-status.mjs), [App auth](scripts/github-app-auth.mjs), [runbook](docs/DEPLOYMENT_PIPELINE.md), `tests/unit/` |
| `2026-12-31 00:51:52 CST` | `2026-12-31T06:51:52Z` | `Pre-Jam Allowed` | Hardened `scripts/package-itch.mjs` with pre-read size/magic-byte archive checks and streaming ZIP validation, included `src/**` in `tsconfig.json`, added `REQUIRE_GAME_EXPORT` enforcement in CI, upgraded Playwright E2E to test extracted ZIPs in nested-path sandboxed iframes plus 6 generic browser resilience specs, added build-size/perf budget reporting (`scripts/report-build-budget.mjs`), fixed multi-file glTF sidecar accounting in `scripts/optimize-glb.mjs`, and configured `.github/dependabot.yml`. | Reusable packaging, CI, browser testing, and dependency tooling only under the [jam rules](https://joinaigamejam.com/#/rules). No game-specific content. | [Packager](scripts/package-itch.mjs), [Budgets](scripts/report-build-budget.mjs), [GLB optimizer](scripts/optimize-glb.mjs), [CI](.github/workflows/ci.yml), [Dependabot](.github/dependabot.yml), `tests/e2e/`, `tests/unit/` |
