# Reusable Resources, Third-Party Credits & AI Disclosures

Companion registry to [JAM_LOG.md](JAM_LOG.md) for **Asmongold's AI Game Jam 2027** ([joinaigamejam.com](https://joinaigamejam.com/)).

> **Pre-Jam Boundary (`< 2027-01-01 00:00:00 CST` / `2027-01-01T06:00:00Z`):**
> Only **general-purpose** open-source libraries, reusable utility systems, and licensed general-purpose assets may be collected before the build window opens. Do **not** add game-specific code, prompts, art, audio, or designs here before Jan 1, 2027 12:00 AM CT.

---

## 1. Collected Pre-Jam Resources — Libraries & Reusable Tools

Sections 1 and 2 inventory available resources. Confirm actual use in each submitted revision in Section 4.

| Name | Category | Source URL | License | Date Added (CT / UTC) | Intended Reuse Disclosure |
| --- | --- | --- | --- | --- | --- |
| `three` (`0.188.0`) + `@types/three` | 3D Engine (WebGL/WebGPU) | https://github.com/mrdoob/three.js | MIT | `2026-12-30 20:43 CST` / `2026-12-31T02:43Z` | General-purpose browser 3D rendering engine |
| `postprocessing` (`6.39.7`) | 3D Post-Processing | https://github.com/pmndrs/postprocessing | Zlib | `2026-12-30 20:43 CST` / `2026-12-31T02:43Z` | General-purpose bloom/AA/tone-mapping passes for Three.js |
| `pixi.js` (`8.24.0`) | 2D Renderer (WebGL/WebGPU) | https://github.com/pixijs/pixijs | MIT | `2026-12-30 20:43 CST` / `2026-12-31T02:43Z` | General-purpose browser 2D sprite & shader renderer |
| `phaser` (`4.3.0`) | 2D Game Framework | https://github.com/phaserjs/phaser | MIT | `2026-12-30 20:43 CST` / `2026-12-31T02:43Z` | General-purpose browser 2D game framework |
| `@dimforge/rapier2d-compat` (`0.21.0`) | 2D Physics (WASM) | https://github.com/dimforge/rapier | Apache-2.0 | `2026-12-30 20:43 CST` / `2026-12-31T02:43Z` | General-purpose deterministic 2D physics engine |
| `@dimforge/rapier3d-compat` (`0.21.0`) | 3D Physics (WASM) | https://github.com/dimforge/rapier | Apache-2.0 | `2026-12-30 20:43 CST` / `2026-12-31T02:43Z` | General-purpose deterministic 3D physics engine |
| `howler` (`2.2.4`) + `@types/howler` | Browser Audio Engine | https://github.com/goldfire/howler.js | MIT | `2026-12-30 20:43 CST` / `2026-12-31T02:43Z` | General-purpose Web Audio API music/SFX playback |
| `zzfx` (`1.4.0`) | Procedural SFX Synth | https://github.com/KilledByAPixel/ZzFX | MIT | `2026-12-30 20:43 CST` / `2026-12-31T02:43Z` | General-purpose procedural audio synthesizer |
| `simplex-noise` (`4.0.3`) | Noise Math Library | https://github.com/jwagner/simplex-noise.js | MIT | `2026-12-30 20:43 CST` / `2026-12-31T02:43Z` | General-purpose 2D/3D/4D simplex noise |
| `seedrandom` (`3.0.5`) + `@types/seedrandom` | Seeded PRNG | https://github.com/davidbau/seedrandom | MIT | `2026-12-30 20:43 CST` / `2026-12-31T02:43Z` | General-purpose deterministic random number generation |
| `stats.js` (`0.17.0`) + `@types/stats.js` | Performance Monitor | https://github.com/mrdoob/stats.js | MIT | `2026-12-30 20:43 CST` / `2026-12-31T02:43Z` | Dev-time FPS/MS/MB overlay |
| `vite` (`8.4.6`) | Build Tool / Bundler | https://github.com/vitejs/vite | MIT | `2026-12-30 20:43 CST` / `2026-12-31T02:43Z` | Standalone relative-path HTML5 build pipeline |
| `typescript` (`7.1.2`) + `@types/node` | Language / Typechecker | https://github.com/microsoft/TypeScript | Apache-2.0 / MIT | `2026-12-30 20:43 CST` / `2026-12-31T02:43Z` | Static typing & compilation checks |
| `fflate` (`0.8.4`) | ZIP Compression | https://github.com/101arrowz/fflate | MIT | `2026-12-30 20:43 CST` / `2026-12-31T02:43Z` | Stored and Deflate compression for standalone itch.io ZIPs |
| `miniplex` (`2.0.0`) | ECS Library | https://github.com/hmans/miniplex | MIT | `2026-12-30 20:48 CST` / `2026-12-31T02:48Z` | General-purpose TypeScript Entity-Component-System for 2D/3D |
| `@gltf-transform/core`, `functions`, `extensions` (`4.5.1`) | 3D Asset Optimizer | https://github.com/donmccurdy/glTF-Transform | MIT | `2026-12-30 20:48 CST` / `2026-12-31T02:48Z` | Dev-time `.glb`/`.gltf` deduplication, pruning, welding, quantization |
| `toolkit/src/*` (`FixedTimestepLoop`, `InputManager`, `AudioManager`, `SaveStorage`, `Prng`, `CameraShake`, `Camera2DController`, `OrbitCamera3D`, `FirstPersonCamera3D`, `glslSnippets`, `EventBus`, `AssetLoader`, `PerfOverlay`) | Reusable Utility Library (In-Repo) | Local (`toolkit/src/index.ts`) | Project Repo | `2026-12-30 20:43–20:48 CST` / `2026-12-31T02:43–02:48Z` | Game-agnostic reusable browser 2D/3D utility modules & GLSL snippets prepared pre-jam |
| `scripts/package-itch.mjs` & `scripts/optimize-glb.mjs` | Build / Export Utilities (In-Repo) | Local (`scripts/`) | Project Repo | `2026-12-30 20:43–20:48 CST` / `2026-12-31T02:43–02:48Z` | General-purpose itch.io HTML5 ZIP packager/validator & GLB optimizer |
| `ndragun92/gamedev-craft` (`9902ae20f9b7e4fd9680a1e79219818158b66f2e`) | General-Purpose GameDev Agent Skills (20 skills) | https://github.com/ndragun92/gamedev-craft | MIT | `2026-12-30 20:59 CST` / `2026-12-31T02:59Z` | Reusable game-dev methodology & audit skills in `.agents/skills/` (MIT license retained at `.agents/skills/LICENSE.gamedev-craft`) |
| `vitest` (`5.1.2`) | Unit & Simulation Test Runner | https://github.com/vitest-dev/vitest | MIT | `2026-12-30 21:03 CST` / `2026-12-31T03:03Z` | General-purpose headless unit & simulation testing (`npm test`) |
| `@playwright/test` (`1.66.1`) | Browser Smoke Test Runner | https://github.com/microsoft/playwright | Apache-2.0 | `2026-12-30 21:03 CST` / `2026-12-31T03:03Z` | General-purpose Chromium browser smoke & regression checks (`npm run test:smoke`) |
| `tests/unit/*`, `tests/e2e/*`, `vitest.config.ts`, `playwright.config.ts` | Reusable Test & Smoke Harness (In-Repo) | Local (`tests/`) | Project Repo | `2026-12-30 21:03 CST` / `2026-12-31T03:03Z` | General-purpose toolkit unit tests & browser build smoke-verification helpers prepared pre-jam |
| [`.github/workflows/ci.yml`](.github/workflows/ci.yml) | Reusable CI Workflow (In-Repo) | Local (`.github/workflows/`) | Project Repo | `2026-12-30 22:01 CST` / `2026-12-31T04:01Z` | General-purpose GitHub Actions checks for types, unit tests, script syntax and Chromium smoke tests, with build and ZIP validation when a root entry point exists. |
| [Pipeline gates](.github/workflows/pipeline-gates.yml), [review status helper](scripts/agent-review-status.mjs) and [runbook](docs/DEPLOYMENT_PIPELINE.md) | Reusable CI / Governance Tooling (In-Repo) | Local (`.github/workflows/`, `scripts/`, `docs/`) | Project Repo | `2026-12-30 22:25:41 CST` / `2026-12-31T04:25:41Z` | General-purpose PR source checks, clean-room review statuses and branch promotion guidance. UAT hosting is disabled. |
| [Agentic workflow runbook](docs/AGENTIC_WORKFLOW.md) | Reusable Engineering / Design Workflow (In-Repo) | Local (`docs/`) | Project Repo | `2026-12-30 23:03:19 CST` / `2026-12-31T05:03:19Z` | General-purpose worker roles, worktree isolation, orchestrator review and independent pre-commit E2E gameplay testing. |
| [GitHub App authentication](scripts/github-app-auth.mjs) and [native review CLI](scripts/agent-review-status.mjs) | Reusable CI / Governance Tooling (In-Repo) | Local (`scripts/`) | Project Repo | `2026-12-30 23:55:50 CST` / `2026-12-31T05:55:50Z` | Repository-scoped bot authentication, native pull request reviews and linked commit statuses using Node built-ins. |
| [Clean-room runner](scripts/clean-room-runner.mjs) | Review automation | Local (`scripts/`) | Project Repo | `2026-12-31 00:51 CST` / `2026-12-31T06:51Z` | Isolated checks on proposed changes |
| [Build budget report](scripts/report-build-budget.mjs) | Build diagnostics | Local (`scripts/`) | Project Repo | `2026-12-31 00:59 CST` / `2026-12-31T06:59Z` | Report build size and packaging limits |
| [Workflow linter](scripts/lint-workflows.mjs), [pipeline gate policy](scripts/pipeline-gate-policy.mjs) and [housekeeping](scripts/housekeeping.mjs) | Reusable CI / Repository Utilities (In-Repo) | Local (`scripts/`) | Project Repo | `2026-12-31 01:30 CST` / `2026-12-31T07:30Z` | Validate workflow definitions, check release and review rules, and identify completed worktrees for cleanup. |

---

## 2. Collected Pre-Jam Resources — Licensed Assets

See the [Kenney license](assets/third-party/kenney/LICENSE.txt) and [pack provenance](assets/third-party/kenney/PROVENANCE.json) for sources, acquisition times and local file counts.

| Name | Asset Type | Creator | Source URL | License | Date Acquired (CT / UTC) | Attribution / Notes |
| --- | --- | --- | --- | --- | --- | --- |
| `@fontsource/inter` (`6.0.2`) | Font (UI Sans, WOFF2) | Rasmus Andersson (packaged by Fontsource) | https://github.com/fontsource/font-files | OFL-1.1 | `2026-12-30 20:43 CST` / `2026-12-31T02:43Z` | Self-hosted general-purpose UI font (no CDN calls) |
| `@fontsource/space-grotesk` (`6.0.2`) | Font (Geometric Display, WOFF2) | Florian Karsten (packaged by Fontsource) | https://github.com/fontsource/font-files | OFL-1.1 | `2026-12-30 20:43 CST` / `2026-12-31T02:43Z` | Self-hosted general-purpose display font (no CDN calls) |
| `@fontsource/jetbrains-mono` (`6.0.2`) | Font (Monospace HUD, WOFF2) | JetBrains (packaged by Fontsource) | https://github.com/fontsource/font-files | OFL-1.1 | `2026-12-30 20:43 CST` / `2026-12-31T02:43Z` | Self-hosted general-purpose monospace font (no CDN calls) |
| `@fontsource/press-start-2p` (`6.0.1`) | Font (Pixel/Retro, WOFF2) | CodeMan38 (packaged by Fontsource) | https://github.com/fontsource/font-files | OFL-1.1 | `2026-12-30 20:43 CST` / `2026-12-31T02:43Z` | Self-hosted general-purpose retro pixel font (no CDN calls) |
| Poly Haven HDRIs (`studio_small_09_1k`, `kloofendal_48d_partly_cloudy_puresky_1k`) | 3D HDRI Environment Maps (`.hdr`) | Poly Haven | https://polyhaven.com/a/studio_small_09 & https://polyhaven.com/a/kloofendal_48d_partly_cloudy_puresky | CC0 1.0 | `2026-12-30 20:48 CST` / `2026-12-31T02:48Z` | Vendored in `assets/third-party/polyhaven/hdri/` (general-purpose 3D lighting) |
| Poly Haven PBR Textures (`concrete_floor_worn_001`, `metal_plate`, 1K JPG) | 3D PBR Texture Maps (Diffuse/Normal/Roughness) | Poly Haven | https://polyhaven.com/a/concrete_floor_worn_001 & https://polyhaven.com/a/metal_plate | CC0 1.0 | `2026-12-30 20:48 CST` / `2026-12-31T02:48Z` | Vendored in `assets/third-party/polyhaven/textures/` (general-purpose 3D materials) |
| Kenney Particle Pack (80 Transparent PNGs) | 2D/3D Particle Sprites | Kenney | https://kenney.nl/assets/particle-pack | CC0 1.0 | `2026-12-30 20:48 CST` / `2026-12-31T02:48Z` | Vendored in `assets/third-party/kenney/particle-pack/` (universal particle shapes) |
| Kenney Prototype Textures (Dark, Light, Orange — 39 PNGs) | 2D/3D Prototyping Grid Textures | Kenney | https://kenney.nl/assets/prototype-textures | CC0 1.0 | `2026-12-30 20:48 CST` / `2026-12-31T02:48Z` | Vendored in `assets/third-party/kenney/prototype-textures/` (greyboxing textures) |
| Kenney Interface Sounds (100 OGGs) | General UI Audio SFX | Kenney | https://kenney.nl/assets/interface-sounds | CC0 1.0 | `2026-12-30 20:48 CST` / `2026-12-31T02:48Z` | Vendored in `assets/third-party/kenney/interface-sounds/` (UI clicks/toggles/confirms) |
| Kenney Impact Sounds (130 OGGs) | General Physics Impact Audio SFX | Kenney | https://kenney.nl/assets/impact-sounds | CC0 1.0 | `2026-12-30 20:48 CST` / `2026-12-31T02:48Z` | Vendored in `assets/third-party/kenney/impact-sounds/` (thuds/hits/impacts) |

---

## 3. AI Tools Disclosure (Jam Build: Jan 1, 2027+ Compliance)

Record every AI tool used to make the entry and how it contributed to code, art, writing, audio or other work. Use **Other** for unlisted tools.

**Before selecting None**, review every reused AI-assisted tool, script, asset and code contribution included in the submitted build, including pre-jam utilities. Check the development workflow as well as the ZIP. Select **None** only if no AI was used for the entry.

*Note: Workflow/compliance setup prior to Jan 1 is logged in `JAM_LOG.md` and produces no game-specific assets, prompts, or code.*

| Tool / Model Name | Provider | Usage Category (`Code` / `Art` / `Writing` / `Audio` / `Other`) | First Used (CT / UTC) | Scope & Disclosure Notes |
| --- | --- | --- | --- | --- |
| `Gemini Neon` (`gemini-4-neon`, High) | Google / Antigravity | `Code`, `Audio`, `Writing`, `Other` | `2027-01-01 00:35 CST` / `2027-01-01T06:35Z` | Orchestration, concept scoping, design review, procedural foley audio (`src/audio/rangeAudio.ts`), chunky low-poly factory (`src/render/lowPolyFactory.ts`), HUD stylesheet, verification, and documentation maintenance. |
| `Astra 6.3` (`gpt-6.3-astra`, High, Extra High and Persistent) | Codex | `Code`, `Art`, `Writing`, `Audio`, `Other` | `2027-01-01 00:38 CST` / `2027-01-01T06:38Z` | Design Bible specs and visual boards, deterministic 60 Hz simulation, procedural yard, hands and modular weapon meshes, lighting and shaders, original procedural materials and hand-drawn vector marks, HUD and app runtime, procedural Web Audio gun actions, boot steps and interface effects, the animated Bolt guide, spear guard and hand-loaded Harpoon, Combat Annex environment, two articulated rigs with nine enemy loadouts, AI, loot, spatial combat cues, unit and live Playwright tests, visual review and the local gameplay capture script. |
| `Nano Banana` (`generate_image`) | Google / Antigravity | `Art` | `2027-01-01 02:28 CST` / `2027-01-01T08:28Z` | Reference concept art exploration (Style Target Yard Shot takes; kept as reference outside game export unless explicitly approved). |

---

## 4. Shipped Build Manifest & Substantial Reuse

Starting January 1, reconcile each tested ZIP with its bundled dependencies, assets and reused systems. Record the files or versions shipped, confirm permissions, include required notices and credit third-party work. Describe substantial reuse and modifications on the entry form. Cross-check AI contributions against Section 3.

Keep the matching ZIP and its private `release/manifest.json` together outside the build source. Follow the [submission checklist](docs/SUBMISSION_CHECKLIST.md) for each revision.

| Revision | Shipped asset, library or system | ZIP path / bundle | Creator & source | License & notice location | Substantial reuse, changes & disclosure |
| --- | --- | --- | --- | --- | --- |
| Range visual pass | `hdri/kloofendal_48d_partly_cloudy_puresky_1k.hdr` | `assets/kloofendal_48d_partly_cloudy_puresky_1k-C35ymwQp.hdr` | Greg Zaal, sky edit by Jarod Guest · [Poly Haven](https://polyhaven.com/a/kloofendal_48d_partly_cloudy_puresky) | [CC0 1.0](https://polyhaven.com/license) · `ASSET-NOTICES.txt` | The source HDR file ships unchanged. The runtime reduces the solar peak, warms the lower hemisphere and prefilters the sky for world and first-person reflections. |
| Range visual pass | `textures/concrete_floor_worn_001/` · `diff_1k.jpg`, `nor_gl_1k.jpg`, `rough_1k.jpg` | `assets/diff_1k-5XU0sVYe.jpg`, `assets/nor_gl_1k-CXvJtMJ2.jpg`, `assets/rough_1k-BYlVzqU9.jpg` | Dimitrios Savva, processed by Rico Cilliers · [Poly Haven](https://polyhaven.com/a/concrete_floor_worn_001) | [CC0 1.0](https://polyhaven.com/license) · `ASSET-NOTICES.txt` | All three source files ship unchanged. The yard blends the diffuse image with authored dust and uses the OpenGL normal and roughness maps independently. |
| Range visual pass | `textures/metal_plate/` · `diff_1k.jpg`, `nor_gl_1k.jpg`, `rough_1k.jpg` | `assets/diff_1k-BDFqcIP1.jpg`, `assets/nor_gl_1k-B-V-k_xH.jpg`, `assets/rough_1k-Zm_YpI4I.jpg` | Rob Tuytel · [Poly Haven](https://polyhaven.com/a/metal_plate) | [CC0 1.0](https://polyhaven.com/license) · `ASSET-NOTICES.txt` | All three source files ship unchanged. Only ramp and landing surfaces use diamond tread. |
| Range visual pass | Authored surfaces, wear, graffiti, tally marks, stencils and dirt | `assets/range-{color,normal,orm}-*.webp`, `assets/yard-dust-*.webp` | Project artwork generated offline with [the material scripts](scripts/range-materials/generate.mjs) | Project work · AI contribution recorded in Section 3 | Original vector strokes, procedural masks, sRGB paint, tangent-space relief and packed occlusion, roughness and metalness. No reference images ship in the ZIP. |
| Range visual pass | Three.js 0.188.0, postprocessing 6.39.7, seedrandom 3.0.5, simplex-noise 4.0.3 and stats.js 0.17.0 | `assets/*.js` | See Section 1 | MIT or Zlib per dependency · `THIRD-PARTY-NOTICES.md` | Vite bundles the imported library code. The project implements its own dual-camera ink, sunlight and dust passes. |
| Range visual pass | Inter, JetBrains Mono and Space Grotesk | `assets/*.woff2` | See Section 2 | OFL-1.1 · `ASSET-NOTICES.txt` | Locally packaged Fontsource faces for the interface. |

Poly Haven paths in this table are relative to [the vendored directory](assets/third-party/polyhaven/LICENSE.txt). The other available HDRI, `studio_small_09_1k.hdr`, stays outside the export.
