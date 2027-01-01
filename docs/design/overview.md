# [Title TBD]

**Design Bible · Overview · 2027-01-01 · Direction approved** · [Visual companion](overview-visuals.html) · [Weapons spec](systems-weapons.md)

In this first-person looter shooter, rebuild a rifle, six-shooter and spear from battlefield scrap, pick a side in a dieselpunk feud and live with the rift you open between two neutral crews.

## Production Constraints & Locked Decisions (2027-01-01)

| Area | Owner decision |
| --- | --- |
| Game | 3D story-based FPS looter shooter in a desktop browser. Mouse and keyboard first, gamepad second. |
| Team and window | Solo owner with agent support. 28 days, 2027-01-01 through 2027-01-28 23:59:59 CST. |
| Runtime | Three.js, Rapier3D and postprocessing. One free standalone itch.io browser ZIP, ≤512 MiB compressed and ≤2 GiB unpacked. |
| Campaign | Town hub and three zones. At least 30 minutes of gameplay with a clear beginning and ending. |
| Trailer | At least 60 seconds including 30+ seconds of unedited gameplay. Make the action readable on a first viewing. |
| World | One ruined scrap basin, three infighting dieselpunk factions. Cherished machinery, petty town politics, real consequences. |
| Starting kit | 12 modular sockets from the start. AR-style rifle (7), six-shooter revolver (3) and spear (2). |
| Rifle | Fixed hand anchors and firing axis. Two bench-only cores and five field fittings. All three weapons teach swaps without popups. |
| Builds | Target three playable base classes with medium depth. Builds come online early and mature by early-mid campaign. |

[Official jam rules](https://joinaigamejam.com/#/rules) and [schedule](https://joinaigamejam.com/#/schedule) checked 2027-01-01.
The schedule lists the deadline to the minute, 11:59 PM Central. The seconds above reflect the project calendar.

## Target Audience

- **Action FPS players** want to yank a shooter off a roof, skewer a rusher and get back on target before the next volley.
- **Loot tinkerers** want a find they can recognize on the rifle and feel on the next trigger pull.
- **Short-campaign players** want to pick a side, regret it a little and see who still turns up for them at the end.

## Three Pillars (Pass/Fail Rules)

Every feature must pass at least one test and preserve the other two. Cut or rethink anything that fails.

1. **Make the repair visible.** Pass if a player can point to what changed and demonstrate a new move or tradeoff in one fight.
   Fail a cosmetic reskin, a percentage-only upgrade or a class that plays the same route with larger numbers.
2. **Let the hardware teach the swap.** Pass if players can distinguish pull rings from bolted jaws across all 12 sockets and fit the right part without coaching.
   Fail if a popup, a color key or a rejected equip attempt has to explain the split.
3. **Make the feud playable.** Pass if backing a crew, defecting or driving two neutrals apart changes who trusts you, which benches open, who fights or what drops.
   Fail if different dialogue leads to identical encounters, routes and rewards.

## Core Loop

**Take a job → fight through scrap → loot and refit → rebuild at a bench → pick a side → see the next job change.**

1. Take a crew’s job in town or by radio. Check the route, promised hardware and whose turf you’ll cross.
2. Fight directly. Clear a rooftop with the rifle, draw the revolver when dry or thrust the spear in tight quarters.
3. Strip the wreckage. Fit ring-pinned parts anywhere, even under fire. Carry bolted parts to a town or checkpoint bench.
4. Clamp the gun in the vise. Change the receiver or barrel, keep the fittings and test-fire at a row of cans.
5. Decide who gets the haul. Friendly crews open shortcuts, benches and parts bins. Rivals put their best hardware on patrol.

### Three crews, one scrap basin

Three rebellious settlements share a dieselpunk scrapyard. Hard sunlight catches polished handholds against oily shadows.
Keep old tally marks under new welds. Even the cheapest tool looks loved.

| Faction placeholder | Silhouette and material | Combat and salvage |
| --- | --- | --- |
| **Pipe Crew (TBD)** · *pipe-town militia* | Welded pipe elbows over one shoulder, rusty makeshift bolts, canvas tape and chipped safety-yellow plates `#D5A340`. Yard Dog Bolt Carbine visual benchmark. | Leapfrog between barricades. Reel exposed runners out of cover with the **Tow Hook**. |
| **Flame Crew (TBD)** · *oil-rig flame crew* | Twin soot-black pressure tanks, looping hoses, industrial valves and scorched copper-orange nozzles. | Sweep burning lanes to herd targets into the **Split Chute** scrap fan. |
| **Rail Crew (TBD)** · *armored rail barons* | Broad riveted gunmetal chests, locomotive pistons at the knees and signal-red fins. | Plant a **Spade Stock** for a piercing volley. Flank them while their feet are set. |

### Opening imbalance and the rift

Each crew attacks one enemy on sight and holds fire on one neutral unless provoked. Pipe lets Rail pass. Rail hunts Pipe.

```mermaid
flowchart TD
    P["Pipe · 1"] <-->|Enemy| F["Flame · 2"]
    P -. Neutral .-> R["Rail · 3"]
    R -->|Enemy| P
    F -. Neutral .-> R
    R -. Neutral .-> F
```

**Locked campaign structure** · The specific event, dispute, climax and ending are TBD in `story.md`.

- **Act 1.** Pipe offers to work together, then does something some players can defend and others cannot forgive. Back Pipe or defect to Flame.
- **Act 2.** Shortly afterward, meet Rail, Flame’s neutral. Choose between them. The choice drives them apart. Trust erodes before anyone fires.
- **Act 3.** Both decisions must change the endgame and the ending. Test all four paths for differences in allies, access, encounters and consequences.

```mermaid
flowchart TD
    A["Act 1 · Pipe offers help, then divides opinion · event TBD"] -->|Stay| P["Back Pipe"]
    A -->|Defect| F["Join Flame"]
    P & F --> D{"Act 2 · Meet Rail · dispute TBD"}
    D -->|Favor Flame| L["Rail pulls away"]
    D -->|Favor Rail| R["Flame pulls away"]
    L & R --> T["Rift · distrust without open war"]
    T --> E["Act 3 · Both choices shape climax and ending · TBD"]
```

### Three weapons, 12 sockets

Socket numbers restart on each weapon. Pull rings mean **Fit** anywhere. Bolted jaws mean **Carry** to a vise.

| Starting weapon | Bench only · bolted jaws | Field · pull rings |
| --- | --- | --- |
| AR-style rifle · 7 | [1] Receiver / Core Frame, [2] Barrel Assembly | [3] Magazine / Power Feed, [4] Grip & Stock, [5] Sight / Optic, [6] Muzzle, [7] Underbarrel / Side Attachment |
| Six-shooter revolver · 3 | [1] Cylinder, [2] Barrel | [3] Handle / Grip |
| Modular spear · 2 | [1] Handle | [2] Tip, including a rusted impalement tip |

All 12 socket assignments, the 5 bolted bench-core / 7 pull-ring field split, and the 2-slot shared bench-part satchel cap are locked in [systems-weapons.md](systems-weapons.md).

### Seven shared rifle sockets

Every class can mix crew parts. One part per socket. Each swap changes the first-person silhouette and a combat decision. The table below highlights representative examples across the seven rifle sockets; see [systems-weapons.md](systems-weapons.md) for the complete 43-part catalog (23 rifle, 12 six-shooter, 8 spear).

| Socket | Where | Visible change and playable difference |
| --- | --- | --- |
| [1] Receiver / Core Frame | Bench | **Bolt** cycles once per shot. **Ratchet Core** spins a toothed wheel under sustained fire—time a release to vent and avoid a jam. **Pile Driver** hammers slow, dead-straight automatic shots with a huge kick. |
| [2] Barrel Assembly | Bench | **Welded Pipe** sends one bolt downrange. **Split Chute** flares wide to fan scrap across a row. |
| [3] Magazine / Power Feed | Field | Reload the **Box Mag** by hand or run over scattered rounds with the **Open-Bottom Magnet Magazine**. |
| [4] Grip & Stock | Field | Shoot on the move with the **Tubular Stock** or plant the **Spade Stock** foot on the ground to pierce aligned targets. |
| [5] Sight / Optic | Field | **Tube Sight** magnifies weak points. **Wire Cage** trades zoom for marks that persist through cover. **Sawblade Wide Sight** frames a spread. |
| [6] Muzzle | Field | A perforated **Scrap Brake** kicks you backward. A **Choke Cone** holds the shot tight until it bursts at distance. |
| [7] Underbarrel / Side Attachment | Field | Reel enemies in with a **Tow Hook**, sweep a doorway with a **Flame Lance** side flamethrower, skewer with a **Rusted Harpoon** or brace with a **Barrier Clamp**. |

Every rifle barrel, including the flared Split Chute, ends in a **standardized front collar**.
Every [6] muzzle seats flush without clipping. The [7] attachment rides a separate chassis rail. Both stay fitted across barrel swaps.

- **[3] Open-Bottom Magnet Magazine.** A large ring magnet at the open base pulls loose bullets from the ground and enemy drops through its central hole as you move. No manual reload.
- **[5] Sawblade Wide Sight.** A jagged sawblade welded teeth-up across the top rail. The center notch lines up bolts. Outer teeth bracket the fan at close range. Someone scrawled **“KILL THIS WAY”** on the side facing you.
- **[7] Rusted Harpoon.** Leave the barb in the target and move on. Rusted impalements, including thrusts with the rusted spear tip, inflict a rust-poison damage-over-time effect (name TBD).
- **[7] Barrier Clamp.** Bite into a short barrier or thin wall for near-zero recoil. Ripping free takes about two seconds. Only the Spade Stock grants piercing.

### Hybrid swap language across the kit

| Surface | Pull ring · Fit | Bolted jaws · Carry |
| --- | --- | --- |
| Ground pickup | An oversized ring marks **Fit**. Preview the part on its mount. | Square jaws mark **Carry**. Stow the part and pin a vise icon, count and bearing to the nearest usable bench. |
| Field overlay | Flip a matching latch on the weapon outline anywhere. | Closed jaws bracket bench sockets. Keep the satchel count visible. |
| Bench docking | Keep existing fittings or swap them here. | Follow the vise sign. Dock the matching weapon. Jaws open on the model and bench UI. **Fit** a carried part. |

**Locked satchel cap** · Two spare bench parts shared across the kit ([systems-weapons.md](systems-weapons.md)). Installing one returns the old one to the satchel. When full, offer an explicit exchange.

**Acceptance test.** Give five first-time players 12 shuffled drops, one per socket, in a muted grayscale yard. Hide the bench around a corner. Keep action labels. No coaching.

- Pass if at least four of five predict every weapon and swap location. Then time the first field fit (≤10 seconds from sight) and first vise visit (≤30 seconds from taking a bolted part).
- Those players must meet both times, install both rifle cores in one visit, keep the muzzle and rail tool attached and swap a part on both revolver and spear.
- Fail on any tutorial popup, blocked field latch, field install of a bolted part or missing bearing while carrying a bench part.

### Three class trees · all identities and names TBD

Each medium-depth tree links a weapon or combo branch, a rifle assembly and a unique debuff. Pick a first interaction by minute five and a complementary branch by minutes 10–15.
The pairings below are examples. Every class can equip all three weapons.

| Provisional class | Weapon or combo branch | AR assembly branch | Debuff focus |
| --- | --- | --- | --- |
| **Heavy Bruiser (TBD)** | **“Unga Bunga” spear** · Chain heavy thrusts into a follow-through that catches a second foe. | **Full-auto thumper** · Run the **Pile Driver** receiver for slow, dead-straight automatic hammer blows with a huge kick. Plant the Spade Stock for piercing. | Rust-poison damage over time. A Rusted Harpoon hit refreshes the rusted tip’s effect. |
| **Tech Rigger (TBD)** | **Spear + six-shooter dual-wield** · Pin with the offhand spear and fire without switching weapons. | **Heavy spray** · Run the Ratchet Core at extreme speed and high recoil. Anchor the Barrier Clamp to hold a lane. | Distinct effect TBD. Test triggering it by shooting a pinned enemy. |
| **Agile Outrider (TBD)** | **Gunslinger** · A revolver weak-point hit lets you cock the next shot during a dodge. | **Precision long-gun** · Pair Bolt, Welded Pipe and Tube Sight for slow, deliberate weak-point shots. | Distinct effect TBD. Test triggering it on consecutive weak-point hits. |

All three debuff names and two effect types are TBD in `systems-classes.md`. Rusted weapons apply rust for any class. The specialist builds on it.

## Minute-by-Minute First Session (Minutes 0–10)

Proposed gameplay timing with guaranteed drops. Specific story beats stay TBD in `story.md`.

| Minute | What the player sees and does |
| --- | --- |
| 0–1 | Pick a provisional class. Shoulder the rifle, draw the six-shooter and try a spear thrust. All three are ready. |
| 1–2 | Meet Pipe first. Hear the offer to work together. Spot the crew’s yellow plates and hooked rifles before the first fight. |
| 2–3 | Fire through gaps in the scrap. One bolt, one dent. Draw the revolver when dry and spear a flanker at the stairs. |
| 3–4 | Spot a ring-pinned Tow Hook. **Fit** lights the side rail. Snap it on and yank a gunner off the catwalk. |
| 4–5 | Try the first class branch on the exposed target. Fit a Scrap Brake with the reel still attached. Fire to kick clear of a flame sweep. |
| 5–6 | Witness Pipe’s polarizing act (event TBD). Reconsider the offer while the consequences are in view. |
| 6–7 | Find a Split Chute. Its bolted jaws mark **Carry**. The satchel reads 1/2 and a vise bearing points around the corner. |
| 7–8 | Dock the rifle. **Fit** the barrel. One shot now sweeps a row of cans off the bench. The brake and hook stay attached. |
| 8–9 | Meet Flame as a potential ally. Compare the jobs, routes and salvage each side offers. |
| 9–10 | Back Pipe or defect to Flame. Check which patrol now lets you through and which bench you can reach. Meet Rail shortly afterward on either route. |

**Unedited trailer take, 3:35–4:15.** Snap on the hook, yank a gunner through fire, land a revolver shot, switch back, fit the brake and kick clear.
Keep the reel and new muzzle in view. The 40 seconds must read muted.

## What Players Would Tell a Friend

> “I switched sides, and the crew that used to wave me through was guarding the bench I needed.”

> “I pinned him with the spear and shot him with my other hand. I didn’t even have to put the spear down.”

## What Exists vs. What Is Needed

| Area | In the repository | Still needed |
| --- | --- | --- |
| Browser foundation | Vite 8, TypeScript, Three.js 0.188, Rapier3D, postprocessing, Miniplex ECS, seedrandom and simplex-noise. | Game entry point (`index.html`, `src/`), scene integration and FPS physics controller. |
| Player and runtime | [Toolkit](../../toolkit/src/) with FirstPersonCamera3D, InputManager, FixedTimestepLoop, SaveStorage, PerfOverlay and AssetLoader. | Three modular viewmodels, 12 mounts, dual-wield poses, projectile and alt-fire interactions, swap UX, class trees and debuffs. |
| Encounters and story | General-purpose building blocks only. | Directional hostility, persistent choices, hub, three zones, 30+ playable minutes, radio and town NPCs, ending. |
| Art and audio | GLSL snippets, AudioManager, Howler, ZzFX and [CC0 assets](../../assets/third-party/) from Kenney (prototype textures, particles, UI and impact sounds) and Poly Haven (1K HDRIs and PBR textures). | Original modular dieselpunk meshes and textures, enemy silhouettes, animations, gun sounds and final mix. |
| Delivery | [Package scripts](../../package.json) for Vitest, Playwright smoke tests, `optimize:glb`, `report:budget` and `package:itch` ZIP validation. | Playable browser export, campaign tests and trailer capture hooks. |

## Top 3 Production Risks & Cheapest Falsification Tests

1. **Players mistake a core for a broken pickup.** Day 1, two hours. Mock the drops, HUD and vise with paper cutouts and a timed walk.
   Run the test above with five private testers outside the jam community. On failure, reshape the cues before modeling parts.
2. **Twelve mounts and dual-wield crowd the camera.** Days 2–3, half a day. Script box proxies for all 3,888 rifle combinations (3 × 3 × 3 × 3 × 4 × 3 × 4), plus the 64 six-shooter and 16 spear combinations across all 43 parts in [systems-weapons.md](systems-weapons.md).
   Swap each of the three revolver and two spear sockets. Test both weapons alone and the spear + six-shooter dual-wield pose at 16:9 and 4:3.
   Aim, thrust, fire, reload and switch. Fail on hand drift, clipping, blocked targets, shifted aim or lost effects. Fix mounts and camera framing first.
3. **Four paths feel identical or cost four campaigns.** By day 5, one day. Toggle both choices in one graybox encounter and compare all four outcomes.
   Fail if either decision changes nothing, a route loses every vise or the rift instantly starts a war. Reuse geometry and vary access and patrols.
   Time the full route later for 30+ minutes excluding menus and retries.

## Open Questions & Decision Record

**Locked by the owner · 2027-01-01**

- Three starting weapons, 12 sockets, the full 5 bolted bench-core / 7 pull-ring field hardware split across rifle, revolver and spear, the quarter-speed field overlay, the 2-slot shared bench-part satchel cap, and consistent physical swap cues across the kit ([systems-weapons.md](systems-weapons.md)).
- Pipe → Flame → Rail introduction order, directional hostility, a polarizing first allegiance and a second choice that strains neutrality. Both affect the ending.
- Three class trees targeted, each with weapon combos, assembly-driven rifle builds and a distinct debuff. One specializes in rust-poison.

**Open for the owner**

| Call | Decision needed |
| --- | --- |
| Title and names | Should the title emphasize scrap craft, faction loyalty or the rift? Title, all three faction names and final part names remain TBD. |
| Classes | Which identities, branch pairings and class status specializations fit? Finalize the remaining class debuffs and all names in `systems-classes.md`. |
| Story | Define the polarizing event, Flame–Rail dispute, climax and ending in `story.md`. |

Concept art waits for an agreed visual direction.

## Reference Techniques (Originality Boundary)

| Reference | Technique learned | Keep original |
| --- | --- | --- |
| *Gachiakuta* | Show care through repeated repairs, bold silhouettes and forceful movement. | Every tool, material treatment, silhouette and animation. |
| *Fallout* TV series | Let petty civic disputes reveal who controls a necessity. | Towns, politics, characters, dialogue, lore and consequences. |
| *Borderlands 2* | Let visible component families suggest how a weapon handles. | Chassis, mounts, part shapes, names, behaviors and swap interface. |

Borrow no characters, names, lore, artwork, logos, music or other content from these references.
