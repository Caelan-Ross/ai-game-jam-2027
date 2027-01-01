# Potential tools for the AI Game Jam

**December 30–31, 2026 · General-purpose pre-jam research only**

> **Project disclosure requirement.** For every AI tool or third-party asset actually used on or after **January 1, 2027 at 12:00 AM CT**, log it in [CREDITS_AND_DISCLOSURES.md](CREDITS_AND_DISCLOSURES.md) and disclose it on the official jam submission form. Record what each AI tool did and retain the source, license and credit for each asset.
>
> The [official jam rules](https://joinaigamejam.com/#/rules) require rights to included work, third-party credits, disclosure of substantial reuse and identification of AI tools and their uses. The local register is our tracking method. Wait until the cutoff for game-specific designs, prompts, code, menus, levels and assets.

## Reading the inventory

This inventory combines two pre-jam digests of the AI Game Jam Discord (`1587446251660644405`) `Development` category (`#ai-tools`, `#resources`, `#programming`, `#art` and `#audio`):

- **Pass 1 (December 30, 2026 through ~`2026-12-31T03:05:00Z`):** Initial sweep across `#ai-tools`, `#resources`, `#programming`, `#art` and `#audio`. The supplied notes attributed individual recommendations only to the first two and `#audio`.
- **Pass 2 (December 31, 2026, `2026-12-31T03:00:00Z` through `2027-01-01T01:04:02Z`):** Incremental scrape of **1,041 messages** across all five `Development` channels (exact UTC watermarks below). Server permissions blocked file/media uploads and most non-YouTube URLs in `Development`, so several tools were shared by project name, GitHub handle or plaintext domain.

Model names, performance reports, prices, API availability, community rule summaries and promotional offers reflect community reports on those dates. Verify current terms, licenses and official rule wording on [joinaigamejam.com](https://joinaigamejam.com/#/rules) before relying on them.

**Already installed / active** status was checked against [package.json](package.json), the local npm installation, [toolkit](toolkit/src/), [skills](.agents/skills/) and [AGENTS.md](AGENTS.md).

- **Installed** means the package or skill files are present. **Active** identifies a documented role or an implementation in this repository.
- **Optional** means no project integration was found. External accounts, machine-wide installations and hosting settings are outside this check.

### Scrape coverage and per-channel watermarks

Use the **Latest Post (UTC)** column as the starting watermark for subsequent Discord scrapes.

| Channel | Channel ID | Earliest Post (`>=` Cutoff, UTC) | Latest Post (UTC) | Scrolled Past Cutoff To (UTC) | Messages `>= 2026-12-31T03:00:00Z` | Active / Archived Threads |
| --- | --- | --- | --- | --- | ---: | --- |
| `#programming` | `1587449585511702589` | `2026-12-31T04:15:32.312Z` | `2027-01-01T01:03:24.907Z` | `2026-12-31T01:50:25.389Z` | 264 | 0 |
| `#art` | `1587449618575270040` | `2026-12-31T09:51:38.565Z` | `2027-01-01T00:23:35.231Z` | `2026-12-30T21:11:15.568Z` | 160 | 0 |
| `#audio` | `1587449648308822026` | `2026-12-31T10:26:35.892Z` | `2026-12-31T23:36:42.391Z` | `2026-12-31T00:42:38.251Z` | 31 | 0 |
| `#ai-tools` | `1587449674930061375` | `2026-12-31T07:44:01.402Z` | `2027-01-01T01:04:02.814Z` | `2026-12-31T01:24:16.461Z` | 534 | 0 |
| `#resources` | `1587449704852230215` | `2026-12-31T11:37:21.148Z` | `2027-01-01T00:12:57.193Z` | `2026-12-30T21:11:23.390Z` | 52 | 0 |
| **Total** | — | **`2026-12-31T04:15:32.312Z`** | **`2027-01-01T01:04:02.814Z`** | — | **1,041** | **0** |

## 1. AI coding models, orchestrators and API gateways

| Tool / Model | Category / Role | Channel Source | Community Notes / Pros & Caveats | Status in This Repo |
| --- | --- | --- | --- | --- |
| Claude Opus 5.6 | Coding and 3D automation | #ai-tools, #art | Praised for economical usage, coding, game feel (“juice”), animation, kitbashing (one report: 154 kitbashed models with zero errors), iterative validation and rigged 3D skeletons (especially with High Thinking, noted as a big jump over 5.5). Caveats: ~2× slower than Codex, poor/slow at flat 2D image gen, stricter refusals on gunpowder/ballistics audio physics, AI training and cryptography, and privacy concerns around “Umber Finch.” The $20 Claude plan reportedly stretches farther than $20 Codex. | Optional |
| Claude Fable 5.2 | Creative direction and review | #ai-tools | Mixed coding reviews against Opus 5.6. Favored for story, dialogue, music and video direction, storyboards, development documents, audits and project management. Not included in the $20 Claude plan. | Optional |
| Claude Duet | Cloud agent & swarm environment | #ai-tools | Newly launched Anthropic cloud-agent environment inside the Claude desktop app running Opus 5.6 with sub-agents/swarms. Reportedly offering $500 in free promo credits through Jan 8, 2027 for paid subscribers (burns before plan limits; reportedly unavailable in Europe). | Optional |
| Claude Sonnet 5.6 | Cost-efficient coding worker | #ai-tools | Recommended for stretching a $20/mo Claude subscription by wiring Claude CLI into Codex and having Codex dispatch tasks to Sonnet 5.6. | Optional |
| GPT-6.3 Astra / Codex | Implementation, audio critique and media assistance | #ai-tools, #audio | Strong for heavy coding, large codebases, SNES/PS1 sprite art, Blender texture-bake → image-gen → re-apply pipelines, creative direction and sound design. **New:** native audio input modality supports closed-loop SFX/music critique, and it allowed ballistics/crypto physics refused by Claude. Plan notes: $20 Plus hits 5-hour/weekly caps quickly (1-month free trial active), while the $100/€100 plan removes the 5-hour cooldown (~2–3 days 24/7 on Medium + Persistent). Fails badly at realistic human faces and hard-surface 3D artifacts need inspection. | **Active** · Astra 6.3 implementation/design & RC review role in [AGENTS.md](AGENTS.md) |
| `codex pooler` | Account management | #ai-tools | Mentioned for managing multiple Codex accounts. Check provider account and quota terms before considering it. | Optional |
| Google Frontier Models (Carbon, Neon, Oxygen, Hydrogen) & Gemma 4 | Frontier coding & local inference | #ai-tools, #programming | **Neon** praised as a strong, low-cost coding model (pair with GPT/Opus for visual/audio checks). Carbon, Neon, Oxygen and Hydrogen unlock inside Antigravity by Google plan tier. **Gemma 4** suggested for 16 GB VRAM local setups (weak vision). | **Active** · Gemini Neon (`gemini-4-neon`) orchestrator/reviewer in [AGENTS.md](AGENTS.md); others Optional |
| Google Antigravity | Agent orchestration | #ai-tools, #programming | Used to coordinate a Vite 8 and Three.js browser project. Dec 31 reports note the free/entry student tier has strict limits and omits newest models; upgrading to Google AI Pro unlocks Carbon, Neon, Oxygen and Hydrogen. | **Unconfirmed** · [AGENTS.md](AGENTS.md) assigns orchestration/review to Gemini Neon without specifying Antigravity. |
| T3 Code | Multi-provider orchestration harness | #ai-tools | Recommended over single-vendor chat apps; highlighted for built-in web tools and multi-machine orchestration (“call other computers you connect to it”). | **Active** · Primary orchestration harness in [docs/AGENTIC_WORKFLOW.md](docs/AGENTIC_WORKFLOW.md) |
| Grok / Grokbot | Coding assistant & prompt conductor | #ai-tools, #audio | Mixed-to-negative feedback on standalone coding coherence, though noted for greater latitude on explicit content. Newly praised as a top **prompt conductor** feeding Codex and for composing NES chiptunes via FamiStudio + Zophar.net NSF archives. | Optional |
| Grok 5 (renamed Grok 4.8) | Coding & rendering generation | #ai-tools, #programming | Newly released/benchmarked; praised for fewer refusals and demos generating custom per-scene rendering engines around a game. | Optional |
| Moonshot / Kimi, DeepSeek, GLM, Mistral (incl. Mistral 5 Nano) & Muse / Muse 2 | Low-cost & open-weight models | #ai-tools, #programming, #resources | Kimi and DeepSeek via OpenRouter/native CLIs cost ~1%–10% of US frontier models (~6 months behind frontier quality) and plug into OpenCode. **Mistral** (incl. Mistral 5 Nano on LocalAI) cited as a non-Chinese local option. **GLM** used in multi-agent setups (`Astra + GLM + local swarm`). **Muse / Muse 2** cited for local Basalt runs and `Muse 2 → Tripo` 3D pipelines. | Optional |
| Cursor | AI IDE | #ai-tools | Paired with Grok and Blender add-ons for character clothing. Also bundled into X Plus ($80/yr) and Pro plans with shared usage and MCP access. Users warned Plus credits burn quickly on long threads. | Optional |
| OpenCode Desktop | Open-source coding client | #ai-tools | Connects to external providers through user-supplied API keys (including Venice and OpenRouter for Kimi/Qwen/DeepSeek) and local inference servers (LM Studio, Ollama, Basalt). | Optional |
| OpenHands | Open-source agent harness | #ai-tools | Open-source agentic coding harness recommended by community members. | Optional |
| Jabali AI | AI game-dev harness & promo | #ai-tools | Game-dev agent platform offering jam builders 30 days free of its top Pro plan (including Astra 6.3) via DM (`ResenhaDoBar`) after sharing prior work; rep states marketing spend with no prize-pool cut. Verify terms before use. | Optional |
| Freebuff | Hosted coding assistant | #ai-tools | Free-tier AI coding tool with paid upgrades; mixed reports on whether it is mainly website-focused. | Optional |
| Relay Desk | Cloud-to-local agent bridge | #ai-tools | Community GitHub project (`/RelayDesk#relaydesk-x-black`, by `Chinez`) bridging cloud agents with local models in a “director” workflow. | Optional |
| [GameStack](https://youtu.be/A2r6FxUGqSs) | Game-dev workflow stack | #ai-tools | Community-built game development workflow/tooling stack shared by `Pvt_Parts` for jam feedback. | Optional |
| [P·A·L (Personal Artificial Lifeform)](https://youtu.be/oaa-NF0Zbis) | Local multimodal AI runner | #ai-tools | One-time-purchase local runner (by `SpicyTunez`) with CUDA + Vulkan (16 GB AMD GPUs), project ZIP RAG ingestion, portable USB mode and Python/Rust/C++/HTML/JS coding across 171 tested models. Caveat: Steam forced removal of unrestricted model access. | Optional |
| [Venice.ai](https://venice.ai/) | Metered API gateway and media platform | #ai-tools, #audio | Described as offering US-hosted, uncensored open models including DeepSeek V4 1214 Unrestricted and Obliteratus Kimi 3.1 Pro. Covers image, video, music and voice, with routing to ElevenLabs, Gemini and xAI. The recommender disclosed holding Venice tokens for daily credits. | Optional |
| OpenRouter & LiteLLM | API router & self-hosted gateway | #ai-tools | **OpenRouter** recommended for cheap hosted Kimi/Qwen/DeepSeek wired into OpenCode. **LiteLLM** recommended as a self-hosted API gateway to route Claude and local models with centralized control. | Optional |
| [UncensoredLLM](https://uncensoredllm.ai/models) | Model aggregator | #ai-tools | Described as an OpenRouter-style directory and gateway for uncensored LLMs. | Optional |
| Unsloth, Qwen 4 and Qwen Image | Local language and image inference | #ai-tools | Budget 16–24 GB+ VRAM; local models are slower/weaker than frontier services for a 4-week jam. Dec 31 update: Unsloth released a **`Q_3` quant of Qwen 4** running reasonably well on 16 GB VRAM (RTX 5070 Ti + Basalt, and potentially 12 GB VRAM / 32 GB RAM via Strata), though consumer 8–16 GB rigs still struggle with UE5/3D, reliable tool calling and throughput (~4 tok/s on 128 GB RAM; Qwen 3.8 27B on RTX 3090 called weak for orchestration). | Optional |
| Local inference stack (Hyperflare, Basalt, Strata, LM Studio + Bionic, Ollama, LocalAI, llama-swap, vLLM, InferenceMAX, Obliteratus) | Local LLM runtimes & abliterated models | #ai-tools, #programming | **Hyperflare** called far better than LM Studio on NVIDIA GPUs. **Basalt & Strata** praised for unified-memory local inference. **LM Studio + Bionic** works for beginners (GPU+RAM layer splitting) but has high overhead, frequent UI churn and one report of Bionic overwriting/deleting local documents. **Obliteratus** (+ Unsloth) noted for uncensored local models; **vLLM** suits server racks; **llama-swap**, **LocalAI**, **Ollama** and **InferenceMAX** also cited. | Optional |
| Custom context and swarm harnesses (incl. Herdr, Agent Hermes, TGRAM, Bridgemind / Strands) | Multi-agent coordination | #ai-tools | Recursive language models, tokenized/symbolized graph memory and compacted tool-call context (one report: ~50,000 → 5,000 tokens/call). Dec 31 mentions: **Herdr**, **Agent Hermes**, **Bridgemind / Strands**, and **TGRAM** (custom Telegram ChatGPT swarm claiming lower token usage than a single Codex message). | Optional · custom harnesses unverified |
| Rising Repos (`risingrepos.com`) & learning guides | Repo discovery & tutorials | #resources, #ai-tools | Daily GitHub star-velocity tracker (`risingrepos.com/search/?topic=game-development`, `risingrepos.com/llms.txt`) for agent repo/skill discovery (**security caveat:** star-botting malware risk — audit code/licenses first). Also cited: `ibmtechnology` YouTube (agentic crash course), `ElodineCodes` YouTube (layered local-to-cloud pipelines), `r/aigamedev`, `r/TopologyAI` and Anthropic’s “Getting the most out of Opus 5.6.” | Optional |

## 2. Agent skills and Model Context Protocol (MCP) servers

| Tool / Model | Category / Role | Channel Source | Community Notes / Pros & Caveats | Status in This Repo |
| --- | --- | --- | --- | --- |
| [ndragun92/gamedev-craft](https://github.com/ndragun92/gamedev-craft) | Modular agent skills | #resources | Twenty independent `SKILL.md` guides cover direction, audits, movement, controls, animation, audio, playtesting, shipping and other disciplines. | **Installed** · [20 skill folders](.agents/skills/) |
| Caveman Compression Skill | Token-compression skill | #ai-tools | Recommended to reduce token spend across coding agents. | Optional |
| Art Crafter Suite | Adobe-replacement MCPs | #resources | Rebuilt equivalents of Adobe Creative Suite apps engineered for AI agents with MCP servers. | Optional |
| MCP-BBQ (Backburner Queue) | Context hygiene MCP | #resources | Free, zero-telemetry MCP server (GitHub `DirkTheMerc/MCP-BBQ`) to park mid-session ideas (`"bbq this ..."`) without derailing an active agent session. | Optional |
| AI Game Jam Rules MCP | Jam compliance MCP | #resources | MCP server (GitHub `DirkTheMerc`, placeholder live, finishing Jan 1) built from the official jam site to check rules/requirements. Always verify authoritative rulings on [joinaigamejam.com](https://joinaigamejam.com/#/rules). | Optional |
| `ionscin.stream` | Team agent conversation MCP | #ai-tools | MCP tool (by `煌心DiedNeSo`) allowing teammates’ agents to converse directly with each other. | Optional |
| Blender MCP and Python asset scripts | 3D automation | #ai-tools, #resources, #art, #programming | Agents drive Blender for GLB generation, kitbashing, clothing add-ons and modular auto-rigging. Dec 31 notes: some experienced builders prefer pure **Codex + Blender** over Tripo/Meshy; for code-first browser projects, iterate procedurally in Three.js first and reserve Blender for final assets. Export is separate from downstream optimization. | Optional |
| Custom Maya MCP and agent skill | Rigging and skin weights | #ai-tools | A builder used Claude to embed a UE5 Mannequin rig in a Maya workflow, reportedly rigging and weight-painting 12–15 modular parts in one request. Pattern can be adapted to Blender. | Optional |
| [SpriteCook MCP](https://www.spritecook.ai/agents) | Coding-agent access to sprite generation | #ai-tools | Lets an agent request 2D or pixel-art sprites and animated sheets. Inspect frame alignment and transparency on export. | Optional |
| Unreal Engine 5.8 MCP | Editor integration | #ai-tools | One developer observed their agent preferring to edit code outside the MCP and launch the engine directly. | Optional |
| Godot MCP | Editor integration | #ai-tools | Mentioned as an agent interface to Godot alongside Unity and Unreal MCPs. | Optional |
| Unity MCP | Editor integration | #ai-tools | Highlighted alongside Godot and Unreal as having MCP servers for agent integration. | Optional |
| MIT Open-Source Local Audio Studio + API/MCP | Local audio MCP & GUI | #audio | Free, local, MIT-licensed audio studio using real recorded sounds with an API/MCP for agent composition plus GUI editing (available via DM to `Magician_LoL` starting Jan 2). | Optional |
| `@sound` in Codex | Built-in Codex audio directive | #audio | Reported available since Dec 22 as the go-to directive for audio/music tasks inside Codex. | Optional |

## 3. 3D modeling, rigging and textures

| Tool / Model | Category / Role | Channel Source | Community Notes / Pros & Caveats | Status in This Repo |
| --- | --- | --- | --- | --- |
| Meshy | AI mesh generation | #ai-tools, #art | Well-regarded paid or freemium option. Check export rights for the chosen plan. Some builders report stronger results from pure Codex + Blender. | Optional |
| Tripo | AI mesh generation | #ai-tools, #art, #resources | Commonly compared or paired with Meshy (or upstream `Nano Banana → Tripo` / `Muse 2 → Tripo`). Dec 31 caveat: hits a wall for modular character gear/outfits due to needing many separate models. | Optional |
| Fuse Forge & Fuse Engine Wardrobe | Free browser 3D creator & rigging | #resources, #art | Free, no-account browser tools (by `SHANE`): **Fuse Forge** handles 3D modeling, sculpting, rigging and animation (GLB/OBJ export); **Fuse Engine Wardrobe** creates swappable-hair/clothing 3D characters exported as rigged + animated GLB/FBX for Unreal, Unity, Godot and Blender (asks for credit). | Optional |
| Trellis 2 & Pixel3D | Local image-to-3D generation | #art, #ai-tools | Local image-to-3D tools running comfortably on a 12 GB VRAM RTX 5070; paired with Ideogram 4.6 or GPT Image 2.3. | Optional |
| Spellcast 3D | Lightweight local 3D suite | #art | WIP local AI 3D suite needing ~8 GB VRAM; recommended for **props** rather than characters unless you want heavy manual cleanup. | Optional |
| [RoboForge](https://youtu.be/Lgw9McP7RqI) | Hybrid AI + manual 3D app | #ai-tools | ~$25 3D modeling app (by `SpicyTunez`) combining built-in AI generation with direct 1-step manual editing for fewer iterations than prompt-only tools. | Optional |
| FreeUSD | Open 3D scene format | #programming | MIT-licensed Universal Scene Description 3D format reported as exceptionally AI-friendly. | Optional |
| Base-mesh character creators and Blender add-ons | Hybrid modeling | #ai-tools | Start with an image-generated reference, sculpt a base mesh, then use agent-driven add-ons for clothing and props. A consistent base simplifies rig reuse. | Optional |
| AccuRIG | Character auto-rigging | #art | Used with Unreal’s human base mesh for character rigging; caveat: still took ~16 hours for one passable 3D character. | Optional |
| Veda Muscle System | Muscle deformation & rigging | #ai-tools | Highlighted as an impressive 3D muscle deformation/rigging system (YouTube demo; anatomical preview). | Optional |
| Eteru VFX by SunneV | Open-source VFX library | #resources | Free Apache 2.0 collection of **5,000+ VFX effects** for reference and inspiration. | Optional |
| Procedural PBR textures, SDF geometry & atlasing | Lightweight materials & geometry | #ai-tools, #art, #programming | Textures are the #1 ZIP size killer under the 512 MB ZIP / 2 GB unpacked cap. Runtime procedural materials (Substance-style), SDF procedural geometry, channel packing, texture atlases and trimsheets keep bundles small (caveat: AI is currently weak at atlasing, trimsheets and channel packing). Check runtime cost on target hardware. | Optional · [GLSL helpers](toolkit/src/shaders/glslSnippets.ts) available |

## 4. 2D art, image generation and motion references

| Tool / Model | Category / Role | Channel Source | Community Notes / Pros & Caveats | Status in This Repo |
| --- | --- | --- | --- | --- |
| [SpriteCook](https://www.spritecook.ai/) | 2D and pixel-art animation | #ai-tools | Generates transparent, grid-aligned animated sprite sheets. The MCP integration is listed in section 2. | Optional |
| Sprite Fusion (`spritefusion.com`) | Pixel art & animation | #ai-tools | Recommended for pixel art and pixel-art animations. | Optional |
| PixelLab (`pixelabs` / `pixallabs`) | Top-down pixel/sprite AI | #art | Praised for style and character continuity; outputs can look generic and benefit from touch-ups in Aseprite. | Optional |
| Aseprite | Pixel-art editor & cleanup | #art | Called a “must have for 2D sprites” to resize AI outputs onto standardized true pixel grids (preventing mismatched pixel densities) and polish animations. | Optional |
| Krea 2 | Image gen, turntables & pixel art | #art, #ai-tools | Praised as “by far” better than OpenAI image gen for character turntables (to feed 3D generators) and pixel art using a palette locker. | Optional |
| Nano Banana / Nano Banana 3 | Gemini image & concept step | #art, #programming | Popular upstream visual step in `sketch → scan → Nano Banana → Tripo 3D` and `Nano Banana 3 → Claude Code` workflows. | Optional |
| Ideogram 4.6 & GPT Image 2.3 | Concept & texture image gen | #art | Combined with local Trellis 2 and Pixel3D for 2D-to-3D art pipelines. | Optional |
| ComfyUI & Fooocus (with custom LoRAs) | Local image generation | #art, #ai-tools, #resources | On 12–16 GB GPUs, have Claude configure ComfyUI + ControlNets and train custom LoRAs ([LoRA workflow demo](https://www.youtube.com/watch?v=OENjI-mbJTQ)) for uncensored, overnight batch generation. **Fooocus** also suggested as an open-source local alternative. | Optional |
| [tldraw Collaboration Board](https://www.youtube.com/watch?v=C3nuKQN_JUE) | Visual moodboard for agents | #ai-tools | Custom tldraw canvas (shown at 50:14) used as a shared visual moodboard to direct AI agents. | Optional |
| [fal.ai](https://fal.ai/) | Image and video API | #ai-tools | Builders described Codex or Claude calling the API for visual concepts and short motion references. | Optional |
| Higgsfield | Video generation | #ai-tools | Used through coding agents to produce motion reference clips. | Optional |
| Seedance 2.0 | Video model | #ai-tools | Discussed for ancillary media. Check usage rights before publication. | Optional |
| ControlNets, gameplay footage and YouTube | Pose and motion references | #ai-tools | Pose conditioning and reference videos help communicate proportions, timing and movement to coding or animation models. Check permissions before uploading or reusing footage. | Optional |

## 5. Audio, music and voice

| Tool / Model | Category / Role | Channel Source | Community Notes / Pros & Caveats | Status in This Repo |
| --- | --- | --- | --- | --- |
| Oubliette (`erudiet/oubliette`) | Adaptive VST/synth music system | #audio | Adaptive game music system (by `Ongediertebestrijder`) using real synths, VSTs and orchestral suites to avoid “AI slop,” with agent setup instructions, upcoming companion DAW and GPT-6.3 Astra audio critique loop. | Optional |
| Splat-Foley (`splat-foley`) | Automated 3D SFX pipeline | #ai-tools | Agent-friendly GitHub tool (by `Gregor`) running 3D assets through Vision LLMs + audio AIs to detect materials, generate/assign matching SFX and export a JSON manifest. | Optional |
| [Chipforge](https://www.youtube.com/watch?v=HNp9vv4Or5A) | Synth & audio workstation | #audio | Steam vibe-coded audio workstation and true synth (by `d3cline`) with both AI and non-AI generation modes. | Optional |
| Earshot by Leon | Open-source SFX tool | #audio | Recommended open-source GitHub tool for sound effects. | Optional |
| `q3danimation` YouTube transcripts | Procedural SFX synthesis | #audio | Point a coding agent at `q3danimation` transcripts so it learns to synthesize sound effects programmatically from scratch. | Optional |
| Stable Audio 3 & MOSS 2.0 | Local CPU-friendly audio models | #audio | Local audio/SFX models praised as solid and runnable even on **CPU-only** setups. | Optional |
| FamiStudio + `zophar.net` NSF archives | Chiptune composition | #audio | Feed NES `.nsf` albums from `zophar.net` to GrokBot to study song structure, then compose directly in FamiStudio. | Optional |
| [Treblo](https://treblo.com) | AI music | #audio | Reported unlimited free generations subject to rate limits. Some listeners found the results less synthetic than Suno. Verify licensing separately. | Optional |
| Suno | AI music | #audio, #programming | Still called “current king” for AI music. No official API reported; musical descriptors (minor key, instrumental, timbre, rhythm, instrumentation) improve consistency. | Optional |
| ElevenLabs / ElevenMusic (`elevenmusic.io`), Udio & Audius | Music, sound effects and voice | #audio, #programming | `elevenmusic.io` praised as easiest for hitting target music on early tries (also available via Venice routing); Udio, Audius and `findtopmusic.com/charts` also cited. **Caveat:** ElevenLabs SFX drew mixed feedback (“AI slop” / hard to dial in vs. one vote as best generative SFX option). Check terms for your access route. | Optional |
| Grok Imagine video-to-audio extraction | Workaround SFX & ambience | #art | Generate short clips in Grok Imagine and strip audio tracks for SFX/ambience. | Optional |
| Material-frequency physics sound simulator (WIP) | Procedural physical audio | #programming | Custom local tool (by `ronokopl`, not yet public) simulating physical material frequencies + stereo ear placement to bake WAVs for agents. Note: Claude refused gunpowder/gunshot physics simulation. | Optional |
| Local music and text-to-speech models | Local audio inference | #audio | Participants reported good results on capable GPUs (see Stable Audio 3 & MOSS 2.0 above for CPU-runnable picks). | Optional |
| [itch.io](https://itch.io/) OST packs | Ready-made soundtracks | #audio | Check each pack’s license, redistribution permissions and attribution requirements. Keep the creator and source link with the credit. | Optional |
| Web Audio API, Howler.js and ZzFX | Browser playback and synthesis | #ai-tools | Browser-native audio with Howler playback and procedural ZzFX effects. The toolkit handles volume, mute and suspended audio contexts. | **Active** · [AudioManager](toolkit/src/audio/AudioManager.ts) uses **installed** howler and zzfx |

## 6. Engines, web stack, testing and hosting

### Browser rendering, UI and storage

| Tool / Model | Category / Role | Channel Source | Community Notes / Pros & Caveats | Status in This Repo |
| --- | --- | --- | --- | --- |
| React 19 | UI components | #ai-tools | UI layer in the shared browser stack. | Optional |
| TypeScript | Static typing | #ai-tools | Typed application and toolkit code. | **Installed** · 7.1.2, typecheck script |
| Vite 8 | Development and build | #ai-tools | Browser dev server, production build and preview. | **Installed** · 8.4.6, all three scripts |
| Three.js (+ Web Worker physics) | Web 3D rendering | #ai-tools, #programming | Core 3D library usable independently of React. Dec 31 tip: offload physics to JS Web Workers to turn Three.js into a full engine, and iterate procedurally in Three.js before moving to Blender for final assets. | **Installed** · 0.187.0, [camera controllers](toolkit/src/camera/) |
| Fuse Engine (`fuse-engine` on npm) | Lightweight WebGL2 engine | #programming, #resources | Zero-dependency MIT WebGL2 browser engine & model viewer (by `SHANE`) for open-world web games with frustum culling, precompiled shaders (prevents first-load stalls), walk floors and fly camera. | Optional |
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
| GetPlaytests (`getplaytests.dev`) | External playtesting service | #resources | Free playtesters offered for jam entries (by `Andrew4Lyf`). Keep playtest requests out of the jam Discord and verify any external playtesting against [joinaigamejam.com](https://joinaigamejam.com/#/rules). | Optional · verify jam rules first |

### Native development, builders and deployment

| Tool / Model | Category / Role | Channel Source | Community Notes / Pros & Caveats | Status in This Repo |
| --- | --- | --- | --- | --- |
| Godot | Engine | #ai-tools, #programming, #resources | Consensus community pick over custom engines and UE5 due to lightweight exports, web support and staying under package size caps. | Optional |
| Unreal Engine 5.8 | Engine and templates | #ai-tools, #art, #programming, #resources | Shooter template cited to cut token use (disclose substantial reuse). **Dec 31 warning:** strong pushback against UE5 for this jam due to package bloat vs. the 512 MB ZIP / 2 GB unpacked cap, C++ friction and poor local-LLM performance. | Optional |
| Omnigei (Rattle language engine) | Experimental engine | #programming | Launching Jan 1 at 9 AM PST (by `CodingCoop`); claims `<100 ms` hot-reload, code-generated 2D/3D assets, infinite worlds, multiplayer and web/mobile/desktop targets. Unverified (no public showcase yet; Rattle is typically used for formal verification). | Optional |
| Web-in-desktop wrappers (Electron) | Desktop packaging | #ai-tools, #programming | Wraps browser games into desktop binaries and simplifies client/server multiplayer; caveat that raw JS/Node inside Electron gets unwieldy for complex RPGs. | Optional |
| C++ and Rust | Native languages | #ai-tools | Native development options. Budget time for builds, distribution and portability checks. | Optional |
| [Remix](https://remix.gg) | Web game builder | #ai-tools | Founder promoted competition-ready exports. Verify the exported package against current rules. | Optional |
| Evergohub | AI game studio and engine | #ai-tools | Self-promoted by its maker. No independent evaluation was supplied. | Optional |
| Cloud hosting & raw GPU rentals | Inference & backend hosting | #ai-tools | Cheap raw GPU rentals (“cents/hr”) run high-quant open models with no token caps or API harvesting. Community cautioned against Azure ($16/hr H100s, fragmented Azure OpenAI) and Railway; AWS/GCP preferred. | Optional |
| GitHub Pages | Static hosting | #ai-tools | Browser build hosting for sharing and testing. | Optional · deployment unconfirmed |
| GitHub Actions | Continuous integration | #ai-tools | Automates checks, builds and deployment. | **Active** · [CI workflow](.github/workflows/ci.yml) and [pipeline gates](.github/workflows/pipeline-gates.yml) (conditional build/ZIP/preview checks, PR source checks and clean-room review statuses, UAT hosting disabled) |

## 7. Workflow advice, offers and risks

| Tool / Model | Category / Role | Channel Source | Community Notes / Pros & Caveats | Status in This Repo |
| --- | --- | --- | --- | --- |
| Rig and animation reuse (+ rig skeleton to outfit) | Asset workflow | #ai-tools | Reuse skeletons and compatible animation sets across enemies to reduce regeneration, skinning and cleanup. Dec 31 tip: in 3D character pipelines, rig the skeleton directly to the outfit mesh instead of fitting outfits onto a rigged base body. | Optional |
| Planning, implementation, COO sessions & structured delegation | Division of work | #ai-tools, #resources, #programming | Separate planning/review from heavy coding with explicit task limits. Dec 31 patterns: run a primary **COO/orchestrator** session opening labeled child sessions in isolated git worktrees from a groomed work-board/ticket queue with verification criteria; avoid blind parallel “swarming” (“the xQc method”), which burns tokens and causes collisions; build audit/self-improvement (“Kaizen”) loops. | **Active** · Neon orchestrates & reviews isolated Astra worktrees in [AGENTS.md](AGENTS.md) |
| Middleman prompt conductor + feasibility pushback | Prompting workflow | #programming, #ai-tools | Dump messy ideas to a middleman AI (e.g., GrokBot or a planning chat) to synthesize clean specs for coding agents, and explicitly instruct it to challenge ideas on feasibility. | Optional |
| Multi-provider CLI chaining & explicit inter-agent trust | Multi-agent efficiency | #ai-tools | Wire Claude CLI / GrokBot CLI into Codex for orchestration, and explicitly tell agents to trust verified peer outputs so they do not waste tokens re-checking each other. | Optional |
| Tiered overnight hybrid pipeline | Quota & batch optimization | #ai-tools | Offload repetitive or overnight batch tasks to local LLMs or ComfyUI queues and reserve frontier tokens (Opus 5.6 / Astra 6.3) for architecture, tool calls and polish. | Optional |
| GPT-6.3 Astra audio self-critique + layering loop | Audio QA workflow | #audio | Feed generated SFX/music back to Astra 6.3’s native audio modality to critique in a loop until `PASS`, and explicitly prompt agents to layer multiple sounds rather than single-shot SFX. | Optional |
| Day-1 in-game screenshot hotkey | Visual debugging workflow | #ai-tools | Add a debug hotkey on day 1 that captures screenshots of glitches/broken sprites to pass visual context directly to coding agents, cutting debugging time and token spend. | Optional |
| Greybox → image-gen → visual target loop | Visual polish workflow | #art | Greybox levels with a coding agent, render polished “target screenshots” through an image model, and feed those targets back to the agent as visual refinement references. | Optional |
| Immutable master reference & 3×3 art direction funnel | Visual consistency workflow | #art, #programming, #ai-tools | Run 3 rounds of 3 variations → pick 1 to lock art direction. Grade every new asset to ~95% match against **one** locked Master Reference (cross-checked by 2–3 separate chats); never let newly approved assets replace the master or style drift compounds. | Optional |
| GIF-to-animation code reproduction | Animation workflow | #resources | Feed reference animation GIFs to coding agents and instruct them to reproduce the motion and keyframes in code. | Optional |
| HTML5 delivery | Portability | #ai-tools | Browser builds reduce native PC installation and dependency problems. Test the packaged build in a browser. | **Active** · [itch.io packaging](scripts/package-itch.mjs) |
| Tight scope, fun first & target-spec discipline | Prioritization & jam constraints | #ai-tools, #art, #programming | Validate enjoyment early and trim features that crowd out playtesting and polish. Dec 31 community reminders (verify exact text on [joinaigamejam.com](https://joinaigamejam.com/#/rules)): stay under **512 MB ZIP / 2 GB unpacked**, target **Windows 10/11, 8 GB RAM, quad-core CPU**, deliver **≥30 min gameplay with a clear beginning and reachable ending**, and start fresh on Jan 1 (do not repackage a December game via AI “build-plan rewrite”). | General advice |
| milton’s multiplayer sponsorship | Community offer | #resources | A San Francisco startup offered Claude access and servers for 12 multiplayer jam builders. **10 of 12 spots were reported open on December 30, 2026.** Confirm availability and terms with milton. | Offer only |
| Time-sensitive promos & freebies (Dec 31) | Community offers | #ai-tools, #resources | Reported active Dec 31: **Claude Duet $500 free credits** through Jan 8 (paid non-EU subs); **Claude Double Tokens** through Jan 3; **ChatGPT Plus 1-month free trial**; **Google AI Pro** student ($5/mo US, £4/mo UK, £10/mo w/ YT Premium) & 6-month phone promos; **Jabali AI 30-day free top Pro** (incl. Astra 6.3, via DM to `ResenhaDoBar`); **X Plus ($80/yr) / Pro** bundled Cursor access; free jam playtesting at `getplaytests.dev`. Verify terms and jam rules before relying on any offer. | Offers only |
| Security, privacy & local-LLM cautions (Dec 31) | Operational risks | #resources, #programming, #ai-tools | Audit code from trending-repo trackers (Rising Repos / Trendshift) due to star-botted malware risk; sandbox untrusted/Chinese LLMs from host files and network if given shell access; commit to Git before testing LM Studio’s **Bionic** (reported deleting/overwriting local docs); note Anthropic “Umber Finch” privacy backlash and stricter refusals; do not rely on 8–16 GB local LLMs for complex orchestration/UE5 tool calls. | Caution |
| Temporary-email free-credit farming | Account and licensing risk | #ai-tools | **Caution / Do Not Use.** Abusing free tiers may violate provider terms and jeopardize rights to generated assets. The [jam rules](https://joinaigamejam.com/#/rules) require rights to everything included. | Avoid |
