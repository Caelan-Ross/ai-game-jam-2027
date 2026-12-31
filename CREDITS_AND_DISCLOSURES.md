# Reusable Resources, Third-Party Credits & AI Disclosures

Companion registry to [JAM_LOG.md](JAM_LOG.md) for **Asmongold's AI Game Jam 2027** ([joinaigamejam.com](https://joinaigamejam.com/)).

> **Pre-Jam Boundary (`< 2027-01-01 00:00:00 CST` / `2027-01-01T06:00:00Z`):**
> Only **general-purpose** open-source libraries, reusable utility systems, and licensed general-purpose assets may be collected before the build window opens. Do **not** add game-specific code, prompts, art, audio, or designs here before Jan 1, 2027 12:00 AM CT.

---

## 1. General-Purpose Open-Source Libraries & Reusable Utility Systems

Track engine plugins, open-source packages, and reusable game-agnostic systems (e.g., input wrappers, camera rigs, audio managers, save/serialization helpers, UI utilities) gathered prior to or during the jam.

| Name | Category | Source URL | License | Date Added (CT / UTC) | Intended Reuse Disclosure |
| --- | --- | --- | --- | --- | --- |
| `three` (`0.187.0`) + `@types/three` | 3D Engine (WebGL/WebGPU) | https://github.com/mrdoob/three.js | MIT | `2026-12-30 20:43 CST` / `2026-12-31T02:43Z` | General-purpose browser 3D rendering engine |
| `postprocessing` (`6.39.6`) | 3D Post-Processing | https://github.com/pmndrs/postprocessing | Zlib | `2026-12-30 20:43 CST` / `2026-12-31T02:43Z` | General-purpose bloom/AA/tone-mapping passes for Three.js |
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
| `fflate` (`0.8.4`) | ZIP Compression | https://github.com/101arrowz/fflate | MIT | `2026-12-30 20:43 CST` / `2026-12-31T02:43Z` | Deflate-only itch.io standalone ZIP packaging script |
| `toolkit/src/*` (`FixedTimestepLoop`, `InputManager`, `AudioManager`, `SaveStorage`, `Prng`, `CameraShake`, `EventBus`, `AssetLoader`, `PerfOverlay`) | Reusable Utility Library (In-Repo) | Local (`toolkit/src/index.ts`) | Project Repo | `2026-12-30 20:43 CST` / `2026-12-31T02:43Z` | Game-agnostic reusable browser utility modules prepared pre-jam |
| `scripts/package-itch.mjs` | Build / Export Utility (In-Repo) | Local (`scripts/package-itch.mjs`) | Project Repo | `2026-12-30 20:43 CST` / `2026-12-31T02:43Z` | General-purpose itch.io HTML5 ZIP packager & size/rule validator |

---

## 2. General-Purpose Licensed Assets

Track general-purpose third-party assets (fonts, SFX packs, music packs, shaders, textures, icon sets) with verifiable licensing and attribution requirements.

| Name | Asset Type | Creator | Source URL | License | Date Acquired (CT / UTC) | Attribution / Notes |
| --- | --- | --- | --- | --- | --- | --- |
| `@fontsource/inter` (`6.0.2`) | Font (UI Sans, WOFF2) | Rasmus Andersson (packaged by Fontsource) | https://github.com/fontsource/font-files | OFL-1.1 | `2026-12-30 20:43 CST` / `2026-12-31T02:43Z` | Self-hosted general-purpose UI font (no CDN calls) |
| `@fontsource/space-grotesk` (`6.0.2`) | Font (Geometric Display, WOFF2) | Florian Karsten (packaged by Fontsource) | https://github.com/fontsource/font-files | OFL-1.1 | `2026-12-30 20:43 CST` / `2026-12-31T02:43Z` | Self-hosted general-purpose display font (no CDN calls) |
| `@fontsource/jetbrains-mono` (`6.0.2`) | Font (Monospace HUD, WOFF2) | JetBrains (packaged by Fontsource) | https://github.com/fontsource/font-files | OFL-1.1 | `2026-12-30 20:43 CST` / `2026-12-31T02:43Z` | Self-hosted general-purpose monospace font (no CDN calls) |
| `@fontsource/press-start-2p` (`6.0.1`) | Font (Pixel/Retro, WOFF2) | CodeMan38 (packaged by Fontsource) | https://github.com/fontsource/font-files | OFL-1.1 | `2026-12-30 20:43 CST` / `2026-12-31T02:43Z` | Self-hosted general-purpose retro pixel font (no CDN calls) |

---

## 3. AI Tools Disclosure (Jam Build: Jan 1, 2027+ Compliance)

Track every AI tool or model used for game creation on or after `2027-01-01 00:00:00 CST` (`2027-01-01T06:00:00Z`) so the official submission disclosure matches actual usage (or confirm `None` if no AI tools are used during the build).

*Note: Workflow/compliance setup prior to Jan 1 is logged in `JAM_LOG.md` and produces no game-specific assets, prompts, or code.*

| Tool / Model Name | Provider | Usage Category (`Code` / `Art` / `Writing` / `Audio` / `Other`) | First Used (CT / UTC) | Scope & Disclosure Notes |
| --- | --- | --- | --- | --- |
| *(Ready for Jan 1, 2027+ build)* | — | — | — | — |
