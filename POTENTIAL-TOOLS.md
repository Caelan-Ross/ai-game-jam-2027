# Potential tools for the AI Game Jam

**December 30, 2026 · General-purpose pre-jam research only**

> **Project disclosure requirement.** For every AI tool or third-party asset actually used on or after **January 1, 2027 at 12:00 AM CT**, log it in [CREDITS_AND_DISCLOSURES.md](CREDITS_AND_DISCLOSURES.md) and disclose it on the official jam submission form. Record what each AI tool did and retain the source, license and credit for each asset.
>
> The [official jam rules](https://joinaigamejam.com/#/rules) require rights to included work, third-party credits, disclosure of substantial reuse and identification of AI tools and their uses. The local register is our tracking method. Wait until the cutoff for game-specific designs, prompts, code, menus, levels and assets.

## Reading the inventory

The December 30 Discord digest covered `#ai-tools`, `#resources`, `#programming`, `#art` and `#audio`. The supplied notes attributed individual recommendations only to the first two and `#audio`. Channel labels preserve those attributions. Model names, performance reports, prices, API availability and offers reflect community reports on that date. Check current terms and availability before relying on them.

**Already installed / active** status was checked against [package.json](package.json), the local npm installation, [toolkit](toolkit/src/), [skills](.agents/skills/) and [AGENTS.md](AGENTS.md).

- **Installed** means the package or skill files are present. **Active** identifies a documented role or an implementation in this repository.
- **Optional** means no project integration was found. External accounts, machine-wide installations and hosting settings are outside this check.

## 1. AI coding models, orchestrators and API gateways

| Tool / Model | Category / Role | Channel Source | Community Notes / Pros & Caveats | Status in This Repo |
| --- | --- | --- | --- | --- |
| Claude Opus 5.6 | Coding and 3D automation | #ai-tools | Praised for economical usage, coding, game feel (“juice”), animation and kitbashing. One developer reported 154 kitbashed models with zero errors in a run. | Optional |
| Claude Fable 5.2 | Creative direction and review | #ai-tools | Mixed coding reviews against Opus 5.6. Favored for story, dialogue, music and video direction, storyboards, development documents, audits and project management. | Optional |
| GPT-6.3 Astra / Codex | Implementation and media assistance | #ai-tools | Strong reports for heavy coding, sound design and realistic visuals or textures via image generation. Unconstrained sessions can exhaust quota quickly. Inspect hard-surface 3D output for artifacts. | **Active** · Astra 6.3 implementation role in AGENTS.md |
| `codex pooler` | Account management | #ai-tools | Mentioned for managing multiple Codex accounts. Check provider account and quota terms before considering it. | Optional |
| Google Antigravity | Agent orchestration | #ai-tools | One builder used it to coordinate a Vite 8 and Three.js browser project. | **Unconfirmed** · AGENTS.md assigns orchestration and review to Gemini Neon. It does not specify Antigravity. |
| Grok / Grokbot | Coding assistant | #ai-tools | Mostly negative feedback on coding coherence. One VRC game builder reported using it and described greater latitude for explicit content. | Optional |
| Cursor | AI IDE | #ai-tools | Paired with Grok and Blender add-ons for character clothing. Users warned that Plus credits can disappear quickly. | Optional |
| OpenCode Desktop | Open-source coding client | #ai-tools | Connects to external providers through user-supplied API keys, including Venice. | Optional |
| [Venice.ai](https://venice.ai/) | Metered API gateway and media platform | #ai-tools, #audio | Described as offering US-hosted, uncensored open models including DeepSeek V4 1214 Unrestricted and Obliteratus Kimi 3.1 Pro. Covers image, video, music and voice, with routing to ElevenLabs, Gemini and xAI. The recommender disclosed holding Venice tokens for daily credits. | Optional |
| [UncensoredLLM](https://uncensoredllm.ai/models) | Model aggregator | #ai-tools | Described as an OpenRouter-style directory and gateway for uncensored LLMs. | Optional |
| Unsloth, Qwen 4 and Qwen Image | Local language and image inference | #ai-tools | An RTX 4090 experiment explored assembly-level weight activation and expert pruning. Participants suggested budgeting 16–24 GB or more of VRAM and generally found local models slower or weaker than frontier services for a four-week jam. | Optional |
| Custom context and swarm harnesses | Multi-agent coordination | #ai-tools | Recursive language models, tokenized or symbolized graph memory and compacted tool-call context supported agent swarms. One report put the reduction at about 50,000 to 5,000 tokens per call. | Optional · custom harness unverified |

## 2. Agent skills and Model Context Protocol (MCP) servers

| Tool / Model | Category / Role | Channel Source | Community Notes / Pros & Caveats | Status in This Repo |
| --- | --- | --- | --- | --- |
| [ndragun92/gamedev-craft](https://github.com/ndragun92/gamedev-craft) | Modular agent skills | #resources | Twenty independent SKILL.md guides cover direction, audits, movement, controls, animation, audio, playtesting, shipping and other disciplines. | **Installed** · [20 skill folders](.agents/skills/) |
| Blender MCP and Python asset scripts | 3D automation | #ai-tools | Agents drive Blender for GLB generation, kitbashing, clothing add-ons and modular auto-rigging. The export step is separate from downstream optimization. | Optional |
| Custom Maya MCP and agent skill | Rigging and skin weights | #ai-tools | A builder used Claude to embed a UE5 Mannequin rig in a Maya workflow. They reported rigging and weight-painting 12–15 modular parts in one request. The same pattern could be adapted to Blender. | Optional |
| [SpriteCook MCP](https://www.spritecook.ai/agents) | Coding-agent access to sprite generation | #ai-tools | Lets an agent request 2D or pixel-art sprites and animated sheets. Inspect frame alignment and transparency on export. | Optional |
| Unreal Engine 5.8 MCP | Editor integration | #ai-tools | One developer observed their agent preferring to edit code outside the MCP and launch the engine directly. | Optional |
| Godot MCP | Editor integration | #ai-tools | Mentioned as an agent interface to Godot. No comparative test was reported. | Optional |

## 3. 3D modeling, rigging and textures

| Tool / Model | Category / Role | Channel Source | Community Notes / Pros & Caveats | Status in This Repo |
| --- | --- | --- | --- | --- |
| Meshy | AI mesh generation | #ai-tools | Well-regarded paid or freemium option. Check export rights for the chosen plan. | Optional |
| Tripo | AI mesh generation | #ai-tools | Commonly compared or paired with Meshy. Compare exported geometry and cleanup effort. | Optional |
| Base-mesh character creators and Blender add-ons | Hybrid modeling | #ai-tools | Start with an image-generated reference, sculpt a base mesh, then use agent-driven add-ons for clothing and props. A consistent base simplifies rig reuse. | Optional |
| Procedural PBR textures | Physically based rendering | #ai-tools | Code or shaders can replace large texture downloads to keep HTML5 ZIPs small. Check runtime cost on target hardware. | Optional · [GLSL helpers](toolkit/src/shaders/glslSnippets.ts) available |

## 4. 2D art, image generation and motion references

| Tool / Model | Category / Role | Channel Source | Community Notes / Pros & Caveats | Status in This Repo |
| --- | --- | --- | --- | --- |
| [SpriteCook](https://www.spritecook.ai/) | 2D and pixel-art animation | #ai-tools | Generates transparent, grid-aligned animated sprite sheets. The MCP integration is listed in section 2. | Optional |
| [fal.ai](https://fal.ai/) | Image and video API | #ai-tools | Builders described Codex or Claude calling the API for visual concepts and short motion references. | Optional |
| Higgsfield | Video generation | #ai-tools | Used through coding agents to produce motion reference clips. | Optional |
| Seedance 2.0 | Video model | #ai-tools | Discussed for ancillary media. Check usage rights before publication. | Optional |
| ControlNets, gameplay footage and YouTube | Pose and motion references | #ai-tools | Pose conditioning and reference videos help communicate proportions, timing and movement to coding or animation models. Check permissions before uploading or reusing footage. | Optional |

## 5. Audio, music and voice

| Tool / Model | Category / Role | Channel Source | Community Notes / Pros & Caveats | Status in This Repo |
| --- | --- | --- | --- | --- |
| [Treblo](https://treblo.com) | AI music | #audio | Reported unlimited free generations subject to rate limits. Some listeners found the results less synthetic than Suno. Verify licensing separately. | Optional |
| Suno | AI music | #audio | Popular choice. Contributors reported no official API and discussed musical descriptors such as minor key, instrumental format, timbre, rhythm and instrumentation. | Optional |
| ElevenLabs | Music, sound effects and voice | #audio | A leading community pick, also reportedly available through Venice routing. Check the terms for the access route used. | Optional |
| Local music and text-to-speech models | Local audio inference | #audio | Participants reported good results on capable GPUs. No specific model or hardware benchmark was supplied. | Optional |
| [itch.io](https://itch.io/) OST packs | Ready-made soundtracks | #audio | Check each pack’s license, redistribution permissions and attribution requirements. Keep the creator and source link with the credit. | Optional |
| Web Audio API, Howler.js and ZzFX | Browser playback and synthesis | #ai-tools | Browser-native audio with Howler playback and procedural ZzFX effects. The toolkit handles volume, mute and suspended audio contexts. | **Active** · [AudioManager](toolkit/src/audio/AudioManager.ts) uses **installed** howler and zzfx |

## 6. Engines, web stack, testing and hosting

### Browser rendering, UI and storage

| Tool / Model | Category / Role | Channel Source | Community Notes / Pros & Caveats | Status in This Repo |
| --- | --- | --- | --- | --- |
| React 19 | UI components | #ai-tools | UI layer in the shared browser stack. | Optional |
| TypeScript | Static typing | #ai-tools | Typed application and toolkit code. | **Installed** · 7.1.2, typecheck script |
| Vite 8 | Development and build | #ai-tools | Browser dev server, production build and preview. | **Installed** · 8.4.6, all three scripts |
| Three.js | Web 3D rendering | #ai-tools | Core 3D library usable independently of React. | **Installed** · 0.187.0, [camera controllers](toolkit/src/camera/) |
| React Three Fiber (R3F) | React renderer for Three.js | #ai-tools | Declarative scene management within React. | Optional |
| Drei | R3F helpers | #ai-tools | Reusable components and utilities for the React layer. | Optional |
| Postprocessing | Rendering effects | #ai-tools | Effects passes for Three.js. The standalone library and React bindings are separate packages. | **Installed** · postprocessing 6.39.6 only |
| Tailwind CSS v4 | UI styling | #ai-tools | Utility classes for browser UI. | Optional |
| GSAP | Motion and timing | #ai-tools | Tweening and timeline sequencing. | Optional |
| Lucide React | Icons | #ai-tools | React icon components. | Optional |
| Custom `.glb` models | Binary glTF assets | #ai-tools | Portable 3D delivery format. Optimization tooling does not create models. | **Installed** · [GLB optimizer](scripts/optimize-glb.mjs) and glTF Transform. No tracked GLBs. |
| Browser `localStorage` | Local persistence | #ai-tools | Browser storage may be unavailable. The wrapper falls back to memory. | **Active** · [SaveStorage](toolkit/src/storage/SaveStorage.ts) |

### Quality assurance

| Tool / Model | Category / Role | Channel Source | Community Notes / Pros & Caveats | Status in This Repo |
| --- | --- | --- | --- | --- |
| Vitest | Unit testing | #ai-tools | Fast checks for individual modules. | **Installed** · 5.1.2, [unit tests](tests/unit/) |
| React Testing Library | UI testing | #ai-tools | Checks rendered React components through user-facing behavior. | Optional |
| Playwright | Browser automation | #ai-tools | Tests the running browser build. | **Installed** · @playwright/test 1.66.1, [smoke tests](tests/e2e/) |
| Headless match simulation | Automated behavior checks | #ai-tools | Repeat simulations without rendering to catch unexpected outcomes. | Optional |
| Explicit hitbox assertions | Collision verification | #ai-tools | Check expected hits and misses directly alongside visual testing. | Optional |

### Native development, builders and deployment

| Tool / Model | Category / Role | Channel Source | Community Notes / Pros & Caveats | Status in This Repo |
| --- | --- | --- | --- | --- |
| Godot | Engine | #ai-tools | Recommended over writing a custom engine under a short deadline. | Optional |
| Unreal Engine 5.8 | Engine and templates | #ai-tools | A shooter template was cited as a way to reduce token use. Check licensing and disclose substantial reuse. | Optional |
| C++ and Rust | Native languages | #ai-tools | Native development options. Budget time for builds, distribution and portability checks. | Optional |
| [Remix](https://remix.gg) | Web game builder | #ai-tools | Founder promoted competition-ready exports. Verify the exported package against current rules. | Optional |
| Evergohub | AI game studio and engine | #ai-tools | Self-promoted by its maker. No independent evaluation was supplied. | Optional |
| GitHub Pages | Static hosting | #ai-tools | Browser build hosting for sharing and testing. | Optional · deployment unconfirmed |
| GitHub Actions | Continuous integration | #ai-tools | Automates checks, builds and deployment. | **Active** · [CI workflow](.github/workflows/ci.yml) and [pipeline gates](.github/workflows/pipeline-gates.yml) (conditional build/ZIP/preview checks, PR source checks and clean-room review statuses, UAT hosting disabled) |

## 7. Workflow advice, offers and risks

| Tool / Model | Category / Role | Channel Source | Community Notes / Pros & Caveats | Status in This Repo |
| --- | --- | --- | --- | --- |
| Rig and animation reuse | Asset workflow | #ai-tools | Reuse skeletons and compatible animation sets across enemies to reduce regeneration, skinning and cleanup. | Optional |
| Planning, implementation and audits | Division of work | #ai-tools | Separate planning and review from heavy coding. Give each implementation task a clear limit to control quota use. | **Active** · Neon directs and reviews Astra work |
| HTML5 delivery | Portability | #ai-tools | Browser builds reduce native PC installation and dependency problems. Test the packaged build in a browser. | **Active** · [itch.io packaging](scripts/package-itch.mjs) |
| Tight scope, fun first | Prioritization | #ai-tools | Validate enjoyment early and trim features that would crowd out playtesting and polish. | General advice |
| milton’s multiplayer sponsorship | Community offer | #resources | A San Francisco startup offered Claude access and servers for 12 multiplayer jam builders. **10 of 12 spots were reported open on December 30, 2026.** Confirm availability and terms with milton. | Offer only |
| Temporary-email free-credit farming | Account and licensing risk | #ai-tools | **Caution / Do Not Use.** Abusing free tiers may violate provider terms and jeopardize rights to generated assets. The [jam rules](https://joinaigamejam.com/#/rules) require rights to everything included. | Avoid |
