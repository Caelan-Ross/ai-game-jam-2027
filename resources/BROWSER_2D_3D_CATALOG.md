# Browser 2D & 3D General-Purpose Resource Catalog

Curated, game-agnostic library & asset reference for **AI Game Jam 2027** pre-jam preparation.
Check each tool’s terms and each pack’s license before use. Optional services and third-party packs may have separate usage and attribution requirements.

> **Reminder:** When any external pack below is downloaded into the repository, log the exact pack name, creator, URL, license, and timestamp in [CREDITS_AND_DISCLOSURES.md](../CREDITS_AND_DISCLOSURES.md) and [JAM_LOG.md](../JAM_LOG.md).

---

## 1. Installed Browser 2D & 3D Stack (`package.json`)

| Domain | Package | License | Why It's Included |
| --- | --- | --- | --- |
| **3D Engine** | `three` + `@types/three` | MIT | Standard WebGL/WebGPU 3D renderer, GLTF/GLB loader, lights, shadows, custom shaders |
| **3D Post-Processing** | `postprocessing` | Zlib | High-performance bloom, SMAA, vignette, tone mapping, depth/outline passes for Three.js |
| **2D Renderer** | `pixi.js` | MIT | Fast WebGL/WebGPU 2D sprite batching, filters, masks, particle containers, spine/atlas support |
| **2D Full Framework** | `phaser` | MIT | Batteries-included 2D scenes, tilemaps, arcade physics, tweens, cameras, sprite animations |
| **2D Physics** | `@dimforge/rapier2d-compat` | Apache-2.0 | Deterministic Rust/WASM 2D rigid-body physics & collision detection (single-file compat bundle) |
| **3D Physics** | `@dimforge/rapier3d-compat` | Apache-2.0 | Deterministic Rust/WASM 3D rigid-body physics, raycasts, and kinematic character controller |
| **Audio Playback** | `howler` + `@types/howler` | MIT | Reliable Web Audio API playback, audio sprites, spatial sound, autoplay unlock |
| **Procedural SFX** | `zzfx` | MIT | Zero-asset procedural arcade/UI/impact sound synthesizer (~1 KB) |
| **Noise & PRNG** | `simplex-noise`, `seedrandom` | MIT | Seeded 2D/3D/4D noise (terrain, shake, textures) & reproducible RNG |
| **ECS Architecture** | `miniplex` | MIT | Ergonomic TypeScript Entity-Component-System for 2D or 3D |
| **3D Asset Optimizer** | `@gltf-transform/core`, `functions`, `extensions` | MIT | Deduplicate, prune, weld, quantize, and resample `.glb`/`.gltf` assets (`npm run optimize:glb`) |
| **Perf Overlay** | `stats.js` | MIT | Lightweight FPS / frame-time / memory monitor (`F3` toggle via `PerfOverlay`) |
| **Offline Fonts** | `@fontsource/inter`, `@fontsource/space-grotesk`, `@fontsource/jetbrains-mono`, `@fontsource/press-start-2p` | OFL-1.1 | Self-hosted WOFF2 fonts (UI sans, geometric display, mono HUD, pixel retro) — zero CDN calls in itch.io ZIPs |
| **Build & Export** | `vite`, `typescript`, `fflate` | MIT / Apache-2.0 | Relative-path (`base: './'`) HTML5 builds + validated Deflate itch.io ZIP packager |
| **Unit & Simulation Tests** | `vitest` (`5.1.2`) | MIT | Headless unit and simulation tests via `npm test` |
| **Browser Smoke Tests** | `@playwright/test` (`1.66.1`) | Apache-2.0 | Chromium smoke and regression tests via `npm run test:smoke`. Set `SMOKE_URL` to target a URL or `SMOKE_SCREENSHOT=1` to capture screenshots. |

### Installed Agent Skills (`.agents/skills/`)

[ndragun92/gamedev-craft](https://github.com/ndragun92/gamedev-craft/tree/9902ae20f9b7e4fd9680a1e79219818158b66f2e) provides 20 general-purpose game development skills pinned to `9902ae20f9b7e4fd9680a1e79219818158b66f2e`. The MIT license is retained at [`.agents/skills/LICENSE.gamedev-craft`](../.agents/skills/LICENSE.gamedev-craft).

The installed directories share the `gamedev-craft-` prefix.

- **Planning & review** — audit, director, concept, vertical-slice, playtesting, shipping
- **Interaction & systems** — movement, controls, encounters, feedback, loot, onboarding, recovery, coop
- **Presentation & performance** — frame-pacing, visual-readability, audio, character-animation, level-design, loading

**Wait until Jan 1, 2027 at 12:00 AM CT** to apply any skill to the entry, especially `concept`, `level-design` and `vertical-slice`.

---

## 2. Reusable Toolkit Modules (`toolkit/src/`)

All modules are strictly game-agnostic and work across Three.js, PixiJS, Phaser, or Canvas2D:

- `FixedTimestepLoop` — Fixed-Hz simulation accumulator, render interpolation alpha, delta clamping, tab-visibility auto-pause.
- `InputManager` — Action-mapped Keyboard + Mouse + Pointer Lock + Gamepad polling with edge triggers (`wasActionPressed` / `wasActionReleased`).
- `AudioManager` — Master / Music / SFX volume buses wrapping Howler.js + ZzFX procedural playback.
- `SaveStorage` — Versioned JSON persistence with schema migration and automatic in-memory fallback for restricted itch.io iframes.
- `Prng` & math helpers — Seeded RNG (`range`, `intRange`, `pick`, `weightedPick`, `shuffle`) + `clamp`, `lerp`, `remap`, `damp`, `smoothstep`.
- `CameraShake` — Trauma-based 2D/3D camera offset generator powered by Simplex noise.
- `Camera2DController` — Smooth-follow 2D camera with deadzone, bounds clamping, damped zoom, shake, and screen/world conversions.
- `OrbitCamera3D` — Damped spherical orbit / third-person Three.js camera controller with shake.
- `FirstPersonCamera3D` — Pointer-lock yaw/pitch FPS Three.js camera controller with XZ movement basis vectors and shake.
- `glslSnippets` — Reusable GLSL helpers (hash/value noise/FBM, Fresnel rim, noise dissolve, vignette, pixelate UV, chromatic aberration, toon stepping).
- `EventBus` — Strongly-typed pub/sub event dispatcher.
- `AssetLoader` — Parallel manifest preloader (`json`, `text`, `arrayBuffer`, `blob`, `image`) with progress callbacks.
- `PerfOverlay` — Toggleable `stats.js` FPS/MS/MB overlay.

---

## 3. Vetted General-Purpose 2D Asset Sources (Pre-Jam Pull List)

| Source | Content Types | License | URL |
| --- | --- | --- | --- |
| **Kenney — 2D & UI Packs** | UI packs, input prompts (KB/mouse/gamepad icons), particle pack, cursor pack, 2D sprites & tilesets | CC0 1.0 | https://kenney.nl/assets |
| **Kenney — Prototype Textures** | Grid/checkerboard prototyping textures (PNG) for greyboxing | CC0 1.0 | https://kenney.nl/assets/prototype-textures |
| **Game-Icons.net** | 4,000+ crisp SVG/PNG general-purpose UI & HUD icons | CC BY 3.0 | https://game-icons.net/ |
| **Lospec Palette List** | Curated color palettes for cohesive 2D/stylized shaders | Public Domain / CC0 | https://lospec.com/palette-list |
| **OpenGameArt (CC0 filter)** | General-purpose sprites, tiles, VFX sheets, seamless backgrounds | CC0 1.0 (verify per pack) | https://opengameart.org/ |

---

## 4. Vetted General-Purpose 3D Asset & Shader Sources (Pre-Jam Pull List)

| Source | Content Types | License | URL |
| --- | --- | --- | --- |
| **Poly Haven** | HDRI environment maps (EXR/HDR), seamless PBR texture sets, 3D GLTF/GLB props | CC0 1.0 | https://polyhaven.com/ |
| **ambientCG** | 2,000+ seamless PBR materials (albedo/normal/roughness/AO) for 3D meshes | CC0 1.0 | https://ambientcg.com/ |
| **Kenney — 3D Asset Kits** | Modular stylized low-poly GLTF/GLB kits (nature, buildings, props, primitives) | CC0 1.0 | https://kenney.nl/assets/category:3D |
| **Quaternius Universal 3D Packs** | Stylized low-poly GLTF/GLB characters, animations, environment kits | CC0 1.0 | https://quaternius.com/ |
| **KayKit 3D Packs** | Stylized low-poly GLTF/FBX modular kits & rigs | CC0 1.0 (free packs) | https://kaylousberg.itch.io/ |
| **The Book of Shaders / Three.js ShaderLib** | General-purpose GLSL math, noise, toon/fresnel/dissolve shader references | MIT | https://thebookofshaders.com/ |

---

## 5. Vetted General-Purpose Audio Sources (SFX & Music)

| Source | Content Types | License | URL |
| --- | --- | --- | --- |
| **Kenney — Audio Packs** | UI clicks, interface, impact, digital, sci-fi, casino, RPG SFX packs (OGG/WAV) | CC0 1.0 | https://kenney.nl/assets/category:Audio |
| **ZzFX Sound Designer** | Browser tool to generate parameter arrays for our installed `zzfx` package | MIT | https://killedbyapixel.github.io/ZzFX/ |
| **Freesound (CC0 filter)** | Foley, ambience, mechanical, UI, nature SFX | CC0 1.0 (filter required) | https://freesound.org/ |
| **Sonniss GDC Free Audio Bundles** | High-production royalty-free general SFX libraries | Royalty-Free (no attribution required) | https://sonniss.com/gameaudiogdc |
| **Incompetech (Kevin MacLeod)** | General-purpose background music across all genres | CC BY 4.0 (attribution) | https://incompetech.com/music/royalty-free/ |

---

## 6. Vendored CC0 General-Purpose Starter Packs (`assets/third-party/`)

Already downloaded locally (all **CC0 1.0 Universal**; tracked in [CREDITS_AND_DISCLOSURES.md](../CREDITS_AND_DISCLOSURES.md)):

- `assets/third-party/polyhaven/hdri/` — `studio_small_09_1k.hdr` & `kloofendal_48d_partly_cloudy_puresky_1k.hdr` (1K Three.js PBR environment lighting)
- `assets/third-party/polyhaven/textures/` — `concrete_floor_worn_001` & `metal_plate` (1K Diffuse, OpenGL Normal, Roughness maps)
- `assets/third-party/kenney/particle-pack/` — Transparent white particle sprites (2D & 3D billboards)
- `assets/third-party/kenney/prototype-textures/` — Dark, Light, and Orange grid prototyping textures
- `assets/third-party/kenney/interface-sounds/` — General UI interaction SFX (`.ogg`)
- `assets/third-party/kenney/impact-sounds/` — General physical impact SFX (`.ogg`)

---

## 7. Optional Browser & AI Pipeline Tooling to Consider

These optional references include suggestions from the AI Game Jam Discord (`#ai-tools`, `#resources`, `#programming`, `#art`, `#audio`). **Entry-specific use starts Jan 1, 2027 at 12:00 AM CT.** Log tools and assets actually used in [CREDITS_AND_DISCLOSURES.md](../CREDITS_AND_DISCLOSURES.md) and [JAM_LOG.md](../JAM_LOG.md), including AI models and applicable licenses.

- **2D sprites & animation** — [SpriteCook](https://www.spritecook.ai/agents) offers an MCP server for transparent, grid-aligned pixel art and animated sprite sheets.
- **3D meshes & rigging** — Meshy or Tripo can generate base `.glb` meshes. Use Blender MCP and reusable Python asset or auto-rigging scripts before running `npm run optimize:glb`.
- **Visual & motion references** — Short concept images or video clips from Fal.ai, Higgsfield or Venice.ai can establish visual and motion targets before coding character animations. Another option is to use authorized gameplay footage with ControlNets.
- **Audio & music** — Options include [Treblo](https://treblo.com) (free AI music generation), Suno, ElevenLabs, Venice.ai audio routing and licensed itch.io OST packs. General background music cues include `minor key`, `instrumental` and explicit descriptions of timbre, rhythm and instrumentation.
- **UI motion & ZIP size** — GSAP supports UI/HUD tweening. Procedural PBR textures can reduce the size of packaged assets.
- **Automated QA & quotas** — Use `npm test` for headless simulation and hitbox assertions. Run `npm run test:smoke` to check startup, visible canvas dimensions and browser frame delivery (FPS). Without `SMOKE_URL`, the harness previews `dist/index.html` if available or checks an in-memory canvas. Reuse assets and rigs across similar entities to conserve generation quotas.

- **2D Sprite Atlas Packing:** Free Texture Packer or ShoeBox / `spritesmith` for combining 2D sprites into single draw-call atlases.
- **Browser Audio Conversion:** `ffmpeg` batch script to normalize general SFX/music to `.ogg` / `.mp3` for smallest ZIP footprint.
