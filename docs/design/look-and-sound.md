# Look & sound

**Design Bible · 2027-01-01 · Owner review pending** · [Interactive field board](look-and-sound-visuals.html)

A hand has rubbed the lever bright. A new weld runs straight through someone’s old tally.
See which piece comes off, hear what it does, then decide whether to keep it.

Owner direction covers the look, hardware and combat reads below. **Treat this Design Bible as a general reference point for vibe and direction—not a rigid 1-to-1 3D conversion blueprint.** Always compare live 3D gameplay directly against the locked visual target ([concept-art/01-style-target-yard.jpg](concept-art/01-style-target-yard.jpg)) and bold *Gachiakuta*-inspired trash-world grunge first. Numeric art and mix targets are flexible working targets, not hard barriers against visual quality.
Use the Overview for the campaign, Weapons §2–5 for mounts and framing and Classes §5 for the current status ledger.
Crew, class and status display names remain TBD. Leave plot, lines and consequences to the story page.

## 1 · Plain-language style law

**Reuse this paragraph verbatim in every art brief.**

> Chunky low-poly dieselpunk in one sun-blasted scrapyard. Cut broad flat planes, clip the corners once
> and leave hard breaks at working joints. Give the metal crisp painted chips, brown rust pockets and black soot.
> Keep old maker tallies visible under fresh welds. Hands polish the edges bright. Hard sun cuts deep oily shadows.
> Make the head or helmet the first thing that identifies every NPC. A black head peeking over a barricade
> must give the crew away. Build every tool around its job. Even the cheapest tool looks loved.

### Build the large shapes first

- Block out the head alone first. Keep its defining projections in the far mesh. Never put a shared round helmet under three paint jobs.
- Work in metres. Build the shoulders, pelvis and boots around that head. Cut elbows, knees and cuffs into separate visible steps.
- Use six sides for bolts, eight for distant drums and limbs, twelve for near barrels, sixteen only for the hand-sized ring.
  A pipe bend takes three straight sections. Leave a daylight gap between a moving arm and a tank.
- Clip exposed edges with one bevel strip, 1–2 mm on a hand tool, 5–10 mm on armor and 20–40 mm on heavy yard steel.
  Remove a strip that stays below one pixel at its nearest intended view. Keep square mating faces flush.
- Split normals at corners of 45° or more. Keep armor and bevels flat. Smooth only around hose runs, with sharp cuts at the ferrules.
  Give each broad form a light plane, a middle plane and a dark return. Let a turning part catch real light.
- Paint 256² tiles for small fittings and props, 512² for bodies, large parts and repeating walls.
  Aim for 512 texels/m on hands and guns, 256 on people and benches, 128 on buildings, 64 on distant shells, ±15%.
  Tile long runs. Spend one 128² inset on a player-facing stamp. Pack tiles with 8 px color bleed between islands and generate mips.
- Use a matte painted base, roughness 0.75, dropping to 0.35 on exposed metal. Pack roughness and metal masks together.
  Keep clean paint on at least two thirds of each face. Cut 2–6 texel chips in groups of three along an impact edge.
- Put brown rust under bolt heads and below drains. Put soot above hot outlets. Rub only the thumb latch, grips and step noses bright.
  Run a short bead across one tally, leaving at least three strokes intact. Tape must end in a visible torn flap.
- Allow one deadpan joke per sight. Weld teeth up on the Sawblade Wide Sight and scrawl “KILL THIS WAY” toward the player.
  Etch translucent “NEXT OF KIN” lettering into the cracked spoon of Widow’s Mirror.
  Its hinge tips a live rear view into the player's sightline. At the hip it catches the yard,
  and in aim it frames a goggle and the ground behind the left shoulder. Render the reflection
  only while the player carries the rifle with this sight in view. The 320² reflection
  updates at 30 Hz. The main camera cannot see the face or cap.

### Never do

No rounded subdivision, bevel stacks, hair cards, modeled screw threads or smooth toy shells.
No photographic grime, all-over noise, blurry enlarged labels, baked sun highlights, neon outlines or glowing loot columns.
No color-only upgrades. No clean replacement over an old repair. No silhouette detail that looks like a working latch but does nothing.

## 2 · Browser budget

Desktop browser · Three.js 0.188 · Rapier3D at 60 Hz · 60 FPS · 16.67 ms/frame.
These are ceilings for the 28-day build. Prove them with a populated yard before making variants.

### Export caps

Count triangles after triangulation. Calls are color draws per visible unit including moving pieces.
Each atlas set is one sRGB base color and one linear packed mask of equal dimensions. Share sets across variants.

| Unit | Near / far triangles | Materials / calls | Atlas allowance across the set |
| --- | ---: | ---: | --- |
| Rifle [1–7] · 23 parts | 1,600 / 240 per part | 1 / 2 per part | Two 2048² sets for all 23 |
| Six-shooter [1–3] · 12 parts | 1,200 / 200 per part | 1 / 2 per part | One 2048² set for all 12 |
| Spear [1–2] · 8 parts | 1,200 / 200 per part | 1 / 2 per part | One 2048² set for all eight |
| Chassis, hands, sleeves, wrist tab | 8,000 / omit per active kit | 2 / 4 total | One 1024² set shared |
| Pipe, Flame or Rail trooper including gun | 5,000 / 1,500 per body | 2 / 2 per body | One 1024² set per crew |
| Small prop / cover module | 300 / 60 or 900 / 180 | 1 / 1 per batch | One shared 2048² yard set |
| Vise, table and hanging sign | 2,400 / 450 together | 2 / 3 together | One shared 1024² set |
| Zone shell, skyline and terrain | 70,000 near + 20,000 far visible | 6 / 24 total | Two 2048² sets per loaded area |

- Show only the active weapon set. At most 20k triangles and 18 calls for first person, including dual hands or a swap.
  Lower one kit before raising the next. Ground drops use far meshes plus the hardware tag, ≤300 triangles and one call each.
- Keep eight near enemies and eight far in the stress view. Switch at 14 m with 2 m hysteresis. Keep the crew outline in both.
  Batch static geometry in 12 m cells, instance repeated bins and ties. Use simple Rapier boxes and capsules for collision.
- Load one area’s unique textures at once. Share the Pipe and Flame kit where their routes meet. Unload old materials and buffers.
  Ten resident 2048²-equivalent sets maximum, including smaller pages by area. Budget ≤448 MiB for sampled textures including
  mip chains, sky, effects and UI. Two RGBA8 2048² pages with mips cost about 42.7 MiB before any GPU compression.
- Target ≤220k triangles / 120 color calls including sky, first person, particles and HUD.
  Reserve ≤50k triangles / 36 draws for the sun map and two fullscreen draws. Cap all passes together at 275k / 158.
  Count across renderer resets. Keep HUD and post passes in the capture.

### Frame and effects

- Start at device pixel ratio 1, cap the 3D buffer at 1.0 megapixel. Keep type at native resolution.
  Budget 5 ms CPU for rules, physics and animation, 3 ms for submission and UI, ≤12 ms GPU in parallel.
- Use one 1024² directional shadow map spanning the nearest 28 m. Bake static contact dirt. Cull tiny casters and first-person hands.
  One postprocessing chain, FXAA and fixed grade/output only. Disable bloom, SSAO, motion blur, depth of field and reflections.
- Pool 128 visible particles in four instanced draws. Reserve 80 for status shapes, 32 for impacts and 16 for dust.
  Use opaque chips first, ≤8 translucent puffs, ≤10% combined screen coverage, ≤0.4 s per transient. Keep persistent marks on the model.
  Drop dust then secondary sparks under load. Never erase an active warning or a status direction.
- Run a warm 60 s route three times per aspect, including the crowded vise, eight close attackers, sustained fire and a turn into smoke.
  Record hardware, browser, resolution, calls, triangles, p95 frame time and FPS. Target 60 FPS and p95 ≤16.7 ms on a 60 Hz display.
  If over, cut background casters, then far clutter, then render scale to 0.85. Retest the readability gate. Log any miss.

### Standalone itch.io export

**Quality first, optimize to fit later.** Push visual, geometry, texture, shader and audio fidelity as high as browser WebGL can render cleanly first; trim and compress assets to fit the 512 MiB itch.io ZIP cap later only when approaching the limit.

**First-person asset budget.** Weapons, attachments, player and hand models, and their high-resolution PBR textures
may use up to **10% of the project’s 512 MiB itch.io ZIP cap (about 51 MiB compressed)** in total as a quality floor/headroom guide.
Spend that allowance on close-up geometry and material detail. Measure shared assets once in the packaged ZIP.
The table plans for 40 MiB. Draw up to another 11.2 MiB from the reserve if the close-up assets need it.

| Payload including meshes, clips and maps | ZIP MiB | Unpacked MiB |
| --- | ---: | ---: |
| Weapons, attachments, player, hands, poses and PBR maps | 40 | 160 |
| Three crews and shared rigs | 36 | 144 |
| Reusable props, pickups and benches | 24 | 96 |
| Four lighting stages, including both territory routes | 120 | 480 |
| HDRI, VFX, interface and fonts | 16 | 64 |
| Effects, voices, ambience and music | 84 | 240 |
| Runtime, physics, scripts and data | 32 | 96 |
| **Production target** | **352** | **1,280** |
| **Reserve to project limit** | **160** | **768** |

Keep stage-specific content ≤30 MiB zipped / 120 MiB unpacked per row of the lighting plan. Count shared files once.
Run `npm run package:itch` then `npm run report:budget` on the actual export. Hard project caps are 512 MiB ZIP / 2 GiB unpacked.
Keep source art, design boards, unused packs and trailer out. Make no runtime requests beyond the packaged files.

## 3 · Color law

Values are sRGB paint or display swatches. Light shades the paint. Composite critical UI after the grade.
The neutral family covers scenery. Every other swatch has one job. Check the [board](look-and-sound-visuals.html) in all three modes.

| Use | Hex | Shape and placement |
| --- | --- | --- |
| Oil / steel / dust | `#162125` / `#506064` / `#B5A58B` | Recesses, structural faces and ground |
| Old oxide / worn edge | `#794D39` / `#D7CEB4` | Dry brown stains and narrow rubbed edges |
| Pipe | `#D5A340` | Chipped safety-yellow brow strap, shoulder plates and Pipe parts |
| Flame | `#E06A2B` | Narrow copper visor slit, scorched nozzle mouths and valves |
| Rail | `#C9413B` | Signal-red helmet crest, fins and locking ribs |
| Pull-ring · Fit | `#F2BD55` | Oversized open circular pin on dark backing |
| Vise-jaw · Carry / bench | `#8DD4DC` | Square opposed jaws, two bolt heads and an open slot |
| Objective / route | `#F1EFE4` | Solid arrow with a dark keyline beside the destination shape |
| Incoming danger | `#FF496E` | Paired inward chevrons on the actual strike path, contract until release |
| `rust` | `#FF9554` | Jagged wedge, three falling flat flakes |
| `scorch` | `#131B20` / `#FFCA65` / `#FFFFD5` | Soot collar, rising triangle, white-hot fold on flare only |
| `shear` | `#C2EDFF` | Tilted hex, sideways rivet, bright open seam |

- Keep crew paint at 5–15% of the visible outfit or part. Origin stays through defection. Never infer hostility from paint.
- Background geometry may **never** use crew or signal swatches, bright near-matches, contracting stripes, empty ring tags or paired jaw signs.
  Use dusty ochre for old stripes, brown for dead fires and gray cloth for stalls. Keep environmental sparks low and neutral.
- A painted Pipe plate is broad and fixed. A Fit ring swings clear. A Rail fin stays solid while a danger pair closes.
  Separate like values with a dark 2 px keyline. If two meanings merge in grayscale, change the cut or motion first.

## 4 · One sun across four spaces

Use Poly Haven’s local `kloofendal_48d_partly_cloudy_puresky_1k` for faint reflections throughout.
One Three.js directional key plus hemisphere fill. Fix exposure and world sun bearing at 235° from north.
Walk the elevation down across the basin. Shift fog and sky at gates over 2 s. Preserve the same values on revisits.
Measure key-to-shadow luminance on identical gray cards facing the key, before display mapping. Tune fill to the ratios below.
Linear fog starts beyond the combat lane and ends behind the skyline. Preserve the full 100 m Survey sightline.

| Stage | Sun elevation / key | Sky / fog | Fog start–end · lit/shade | Landmark and shadow cut |
| --- | --- | --- | --- | --- |
| 01 · Rail spike line | 54° · `#FFF1D7` | `#A9C3C5` / `#C7C1AC` | 110–180 m · 5:1 | Hard tie shadows count hammer blows across the forced-labor track. Break the pattern at the escape gap. |
| 02 · Neutral Town Hub | 44° · `#FFE7C0` | `#B2C7C5` / `#D6C6A8` | 110–170 m · 3:1 | Open the Public Vise Yard to sky. Light the jaw gap against one cool shed wall. |
| 03 · Pipe / Flame | 31° · `#FFD19C` | `#BBAE9B` / `#C6A989` | 105–155 m · 5:1 | Pipe gantry slats stripe market canvas. On the oil route, derrick legs divide clear burn lanes. Keep smoke behind heads. |
| 04 · Rail siding | 18° · `#FFBB85` | `#968998` / `#B99484` | 105–145 m · 6:1 | Long freight-car shadows cross the armored siding. Rim pistons against pale steam between cars. |

Keep the darkest playable plane above 12/255 display gray. Give a moving outline ≥30/255 separation from its backdrop.
Limit emissive surfaces to 1% of the frame, ≤2× diffuse white before mapping. Only a flare core may clip.
Light static furnace mouths with paint. No point lights for shots. Keep signals visible on both sides of a sun line.

## 5 · Silhouettes before faces

**Rule 1 · Head / helmet silhouette** · Owner decision, 2027-01-01. Every NPC reads head first, including lights and heavies.
Keep these crew profiles consistent with World. Shoulders, weapons and stance give the second read once the NPC leaves cover.

| Crew | Head / helmet silhouette · primary | Torso and equipment · secondary |
| --- | --- | --- |
| Pipe | Crooked stovepipe cap welded to a patched tin hood. One oversized goggle juts past the cheek. An angled elbow snorkel kicks up on the other side. Chip the yellow brow strap. | Welded pipe over one shoulder with daylight under the bend, rusted bolts and canvas tape on the opposite arm. |
| Flame | Brimless, faceted boiler bell tapering to the crown. Project a thick respirator canister forward in a wedge. Loop two cheek hoses back to the tanks. Keep a thin glowing copper slit. | Twin soot-black tanks with broad valves clear of the hood. Low nozzle and a hose loop a forearm clear of the hip. |
| Rail | Flat-topped iron box with a vertical red crest, square jaw guards and a plow chin. Recess a riveted horizontal visor slit. Heavies may split the crest into twin outer brow blades. | Riveted gunmetal breastplate three heads wide, signal fins, narrow waist and daylight between knee pistons and shins. |

**Chest-high cover peek test** · At 20 m, crouch each NPC behind a barricade and raise only the head above its edge.
Render solid black against pale gray. Hide shoulders, tanks, weapons, labels and face detail. Shuffle front, three-quarter and side views.
Check the crooked cap, bell and snout, or flat top and fin before adding paint. Preserve the outline through the LOD change.
Keep these shapes inside the existing body budget. Cut hidden joints and surface rivets before trimming the profile.

### The twelve mount profiles

Give each ground fitting a short outline of its parent weapon on the tag. Use the same local number in the focused preview.
Keep the latch outside the part contour. Color and lettering can vanish without taking its action with them.

| Mount | Action | Read from the player’s side |
| --- | --- | --- |
| Rifle 1 · Receiver / Core Frame | Carry | Tall cheek block with exposed lever, teeth or piston above the thumb |
| Rifle 2 · Barrel Assembly | Carry | Long bridge ahead of receiver, shoulders narrow to one common collar |
| Rifle 3 · Magazine / Power Feed | Fit | Low box, open-bottom loop or winding disk under breech |
| Rifle 4 · Grip & Stock | Fit | Rear brace and wrist link extending behind trigger |
| Rifle 5 · Sight / Optic | Fit | Raised top notch framed by tube, wire, saw teeth or spoon |
| Rifle 6 · Muzzle | Fit | Short lip, drilled sleeve or bell beyond the collar |
| Rifle 7 · Underbarrel / Side Attachment | Fit | Outboard barb, reel, paired tanks or toothed clamp under rail |
| Six-shooter 1 · Cylinder | Carry | Wide rotating drum with exposed chamber ends |
| Six-shooter 2 · Barrel | Carry | Short forward snout with bead, shroud, funnel or hanging weight |
| Six-shooter 3 · Handle / Grip | Fit | Bent heel below cylinder, knot, bow, latch or cord outside hand |
| Spear 1 · Handle | Carry | Long diagonal shaft with stops, sleeves or counterweight at hand |
| Spear 2 · Tip | Fit | Short keyed ferrule with spike, fork, barb or wedge beyond it |

- Seven Fit sockets share a swinging round pull pin. Five Carry sockets share square bolted jaws. A clamp’s teeth work below its own Fit ring.
  Keep the Magnet’s through-hole under the feed and its smaller latch off the side. The mounting tag always sits above a loose part.
- At 2 m require a ≥24 px tag, ≥10 px ring hole or ≥8 px square slot. Keep a dark backing behind each gap.
  Hang the same jaw silhouette above every workbench on two chains with ≥32 px sign width at 12 m. Leave clear sky around it.
- Keep rifle [6] on [2]’s final straight 40 mm × 50 mm diameter boss. Keep [7] on the chassis with 5 mm moving clearance.
  Share anchors across all 43 parts. Never scale a mount, slide a grip or point the barrel away from the reticle to fix clipping.

### Shooting range · hands, sights and contact

- Match the bootfalls to the hips and the hands. Walk with the rifle shouldered, tuck the Six-Shooter on a run and
  lower the spear into a forward drive. On a spear thrust, the left palm faces up and guides the sliding shaft.
  Keep the rear thumb forward. Let the elbow open under load with both arm segments at their resting lengths.
- Bring either gun up from the hip in 150 ms. Fade the white crosshair with the same motion and leave only the
  physical sight at full aim. Keep firing recoil in the hands. Only the Pile Driver shakes the camera, and only
  with reduced shake off. Keep the hydraulic housing fixed while the inner rod travels.
- Fire the jacket from the fitted muzzle and eject one case from the right side of the rifle per volley.
  The Six-Shooter holds its spent cases until the cylinder swings out. Its open chambers show which rounds
  have seated if the player interrupts the reload. The Magnet accepts loose rounds on the ground.
- Start the spike, cable and flame at their respective fittings. Read the next spike on the rail, cable on
  the moving spool and fuel in the sight glass. The impact tick drives the can's visible motion, sparks,
  sound and score together. A spike stays in the struck surface as the player moves around it.
  The hook drags a loose can or cartridge tray, then reels free. Fixed steel holds its ground.
  A hauled tray keeps its rounds until the player reaches it.
- Lower the eye with the Barrier Clamp until the jaws seat on the striped rail. Show the two-second release
  through three pulls on the cam, flying sparks and the final snap. Keep the sightline free of a countdown.

### Three motion tests · 60 ticks per second

- **Rust** stays stuck as a jagged wedge. Every 30 ticks for 180 ticks drop three chips ≥10 px. Heavy B1 folds them inward
  on a qualifying weak hit and ends the deposit. Leave no flakes ticking in empty space.
- **Scorch** leaves a black collar. Lift one triangle ≥10 px every 30 ticks for 120 ticks with a hiss.
  Tech B1’s successful vent flare folds one tall white-hot tongue into the collar. A jam never gets that flare.
- **Shear** requires Agile B1. Tilt a hex on the first qualifying weak volley. On the second consecutive one on that foe within 90 ticks,
  fling the hex sideways ≥12 px and hold the seam open for 60 ticks. Follow B2/B3’s extended clocks when earned. Close with one clack.
- Attach to the struck plate. Separate coexisting effects above, below and outboard. Hide behind cover. Stop with the authoritative effect.
  Measure travel at 12 m. Reduced motion keeps direction and endpoints in two poses. Never move the camera to sell a pulse.

### Recognize weapons by ear

Use the same parts to identify the weapon in silhouette and in motion. The bolt has two distinct stops,
the pile driver exhales on return and the cylinder rattles as it indexes. The following targets come from the
supplied live *Borderlands 2* measurements on MAIN-PC. All range Foley is synthesized locally from noise,
oscillators and short resonators. No recorded game audio, third-party samples or music enter this mix.

| Reference | MAIN-PC baseline |
| --- | --- |
| Master dynamics | 18–22 dB crest. Asymmetric soft waveshaping per gun, clean summed transients and a −1 dBTP safety ceiling. |
| Bolt, Pile Driver, Slag Three · crack | White noise, 0.3 ms attack (under 1 ms), 12 ms exponential decay, 2.1 kHz band-pass at Q 1.2 and hard waveshaping. |
| Heavy · sub | Dominant sine/triangle, 135 → 58 Hz over 55 ms, 160–220 ms decay. Listen for weight at 59–82 Hz. |
| Heavy · body | Saturated 260 Hz band-pass noise at Q 1.4, 120 ms decay. Cut 4–5 dB at 1.2 kHz with Q 1.0. |
| Heavy · canyon return | Decorrelated stereo, 18 ms left and 27 ms right pre-delay. Low-pass at 2.8 kHz, 350–400 ms decay, 14 dB below the crack. |
| Ratchet, Fan Wheel, Flash Drum · low end | Two-pole 120–140 Hz high-pass. About 7 dB less sub energy than the heavy family. |
| Rapid · body and breech | 320 → 220 Hz over 40 ms. Saturated 250–600 Hz noise for 65–85 ms. Metal at 2.2–2.4 kHz, Q 2.2, 18–25 ms. Deterministic ±6% pitch and filter variation per shot. |
| Can or steel contact | About 20% trigger a metallic FM ricochet, 3.8 → 1.4 → 2.6 kHz, 120–220 ms, 14 dB below shot peak. |
| Reload · dynamics | No reverb. High-pass at 250 Hz, +4 dB presence at 2.5–4.5 kHz, crest at least 20 dB. Leave air for hand travel between clusters. |
| Reload · eject | 3–5 clicks spaced 45–75 ms apart, ring-modulated pings at 2.7, 4.1 and 5.5 kHz. |
| Reload · magazine lock | 60 ms click with a damped 680 Hz thud and 3.8 kHz latch snap. |
| Reload · bolt or cylinder | 3–4 ticks spaced 45–60 ms apart, finishing with a sharp lock clink. |
| Spear, UI and movement | 400 → 1800 → 300 Hz air cut over 120 ms. Crunch on metal contact, small dry detents on controls, gravel under boots and a heavier landing. |

Drive eject from `reloadStart`, each intermediate round from `roundSeat` and the final seat and rack from
`reloadSeat`. A canceled reload never schedules a future lock. The magnet has its own pickup clink.
A trace striking steel gets a lighter tick than a crushed can. Neither sound implies a spear hit on a miss.

Run `node scripts/audit-range-audio.mjs` to render the live mix through Chrome’s stereo OfflineAudioContext.
The WAV and JSON in `test-results/range-audit/` include a 20 Hz burst, same-tick contacts, steps, landings and
both reload patterns. Measure crest as sample peak minus stereo RMS over each complete scene. Compare
59–82 Hz power as a fraction of total power for each 500 ms shot, averaging the fractions in each family
before converting the ratio to dB. The 4× interpolated true peak is an estimate. The reference provides
filter settings and relative sub weight, with no absolute band levels or reference recording.

## 6 · Play-size release gate

Run every candidate mesh, texture and effect at **1280×720 and 1024×768**, 100% scale. Any missed box sends it back.

- [ ] At 20 m, four of five newcomers identify all three crews from head-only black cutouts peeking above chest-high cover in §5.
- [ ] At 2 m pick the correct mount and Fit or Carry. At 12 m find the vise and identify each pulse. At 20 m confirm the full silhouette mid-stride.
- [ ] Cross full sun into deep shade. No lost keyline, shimmering chip, light leak, clipped joint, floating decal or disappearing latch at the LOD change.
- [ ] Fire, thrust, reload, swap, aim and recoil with the largest parts and both hands. No solid pixel enters the target box.
- [ ] Mute and desaturate. Four of five newcomers identify all three motions and reproduce one payoff without coaching.
- [ ] Shuffle one drop per socket. Four of five predict all 12 weapons/actions, Fit in ≤10 s and reach a hidden vise in ≤30 s after Carry.
  Install both rifle cores while retaining muzzle and tool. Refit the revolver and spear. Show zero tutorial popups.
- [ ] Capture a continuous 40 s hook → reel → revolver → brake escape. On mute, the swap and its consequence must read in order.
  Reserve this for the ≥30 s unedited portion of the ≥60 s trailer. Compare with the chosen reference at equal size.
- [ ] Repeat the crowded frame and export checks in §2. Report measured costs alongside the asset, including new atlas pages.

## 7 · Interface built from hardware

Use punched metal tabs, ivory stencils and empty space. Keep health bottom left and loaded / reserve rounds bottom right.
The fixed reticle is **(0.50, 0.50)** from top left. Keep **x 44–56%, y 34–54%** clear through every pose.
Only sight air and reticle marks overlap the box. Use separate viewmodel projection with fixed world aim and hand anchors.

| View | 16:9 | 4:3 |
| --- | --- | --- |
| Rifle | Hip tool x 70–94%, below y 59%. Aimed teeth below y 54%, hose right of x 64%. | Hip tool x 68–92%, lower wrists 4% of height. Fit aimed teeth in x 24–76%. |
| Tech dual stance | Left spear x 6–43%, right six-shooter x 57–94%. Thrust under center. | Left x 4–42%, right x 58–96%. Turn wrists inward and lower elbows. |
| Vise compass | Top center, upper 12%. Jaw, arrow and `1/2 · 28 m`. | Shorten bearing to arrow and metres. Retain jaw and count. |

- On unobstructed focus within 2 m show weapon, local socket, part, one tradeoff and action at the mount. No modal.
  Ring tabs flip on the field outline. The pin seats at tick 18. Bolted jaws open only at a usable dock. Duplicates say **Owned**.
- Carry one or two cores to pin the nearest reachable powered bench by path. Point to the next turn. At zero hide the pin.
  Reroute on access changes. If no path resolves show the town vise and exit direction. Keep both spares visible on exchange.
- Hinge the signature tab below the sightline at y ≥64%. Fold flat during cooldown or invalid use. Raise the current remapped glyph
  when ready, default **C** or gamepad **Y**. One tab even while dual. Never take a socket or steal the trigger.
- Use ≥16 px text, 4.5:1 text contrast, 3:1 icons against backing, optional heavier keylines, 125% type and captioned directional warnings.
  Reduced shake removes cosmetic bob, kick shake and screen jolts. Retain recoil rules, physical displacement, tells and aim input.

## 8 · Sound, music and silence

Put steel close to the ear, boots on the ground and engines beyond the fence. A tool gives itself away before the next shot.
The shooting range synthesizes its mechanical sounds locally with Web Audio. Cache each mix of filtered noise,
bass transients and short metal resonances on first use. Saturate each gun independently before summing voices.
See the [MAIN-PC reference in section 5](#recognize-weapons-by-ear) for the measured profile.
Keep the hammer, bolt and piston timing distinct. The range uses no sampled effects.
Unlock audio on input. Pause on focus loss. Discard stale tails on restore. Keep muted play fully legible.

### Foley score

| Event | Attack, body and release |
| --- | --- |
| Bolt | One hard rifle crack, lever scrape across the thumb, then a dry double stop within the 54-tick cycle. |
| Ratchet Core | One short tooth every 3 ticks. Clean release vents for 6 ticks. Shot 12 stops the wheel for 48 ticks with a steel crash, a short grind and a burst of escaping steam. |
| Pile Driver | A steel die slams against the anvil every 40 ticks. Follow the low impact and iron ring with a pressure release on the return stroke. |
| Six-shooter | Gate Six snaps, Fan Wheel slaps, Slag Three adds a deep impact and a wide 412 ms return, and Flash Drum rattles. Let the brass fall before the first seat. |
| Spear | Swish at release, metallic crunch on contact and a sharp steel clank when the guard comes up. No contact thunk on a miss. |
| Open-Bottom Magnet | Rising metal clink through the hole on accepted collection. Cluster pickups within 60 ms. No hand reload sound. |
| Barrier Clamp | Opposed teeth bite once on latch. Two-second tearing scrape on detach, release clunk at tick 120. |
| Field / vise | Small pin drop on committed Fit. Heavy screw turn on docked exchange. Cancel leaves out the seat. |
| Rust / scorch / shear | Dry flake crunch and inward crush. Short steam hiss and flare bark. Sharp rivet ping then hollow closure clack. |

### Four buses, 24 voices maximum

| Priority | Voice slots | Mix relative to a foreground attack |
| --- | ---: | --- |
| 1 · Weapon and status tells | 10 | 0 dB reference. Protect the next seat, pulse and payoff. Shorten repeated tails first. |
| 2 · Enemy telegraphs | 6 | −3 dB. Preserve wind-ups and direction. Pipe cable whine, Flame pressure gulp, Rail piston lock. |
| 3 · Faction radio | 2 | −8 dB. One intelligible line, one squelch return. Caption, defer chatter during threats. |
| 4 · Ambience and music | 6 | −14 dB. Wind, one machine bed and up to four percussion layers. Steal far loops first. |

On priority 1 or 2 onset duck radio by 4 dB and bed by 9 dB, 10 ms attack, 90 ms hold, 220 ms release.
Take the deepest request once. Never stack attenuation or duck a live warning. Trim the master to ≤−1 dBFS peak under full fire.
Cap decoded clips at 48 MiB. Keep long beds streamed or split into short zone loops. Check mono fold-down and headphones.

Build original industrial percussion from rail-hammer blows, loose chain, a low drum made from a tank and air escaping a valve.
Run a spare 96 BPM pulse. Let the hub keep only chain and wind. Add offbeat pipe taps or valve breaths by route.
At the siding, let a heavy hammer answer the opening rhythm. Leave downbeats open for enemy wind-ups.

### Leave holes in the score

1. **Opening spike line** · After three regular strikes, omit the fourth. Cut the machinery and score for 625 ms.
   Leave the player’s own contact intact. The next unscheduled sound breaks the rhythm.
2. **Act 1** · At the polarizing moment, clear music and radio chatter for 3 s. Leave only near foley, necessary speech and player actions.
   Return with wind before percussion. Give neither neutral crew a musical verdict. Event and dialogue TBD.
3. **Pre-volley** · For the last 300 ms of an authored Rail wind-up, drop the bed and chatter. Preserve piston lock, shots and status cues.
   Restore on release or interruption. Never extend the wind-up to fit the mix.

## 9 · First four concept briefs

**Await owner confirmation of this page.** No images generated. Start with one take per brief, four planned.
Confirm tool, rights and cost before generation. Run 01 alone first. Put the owner’s chosen target beside §1 and reuse it with the style paragraph.
Then queue 02–04 against that target. Keep all four as reference outside the game export.

| Order | Frame to request | Reject if |
| --- | --- | --- |
| 01 · Style Target Yard Shot | 16:9, eye height 1.65 m. A taped Bolt lever in shade, Pipe elbow crossing sun at 12 m, dusty tracks and a patched gantry. Show partial tallies, one bright thumb edge and the chipped shoulder. | Weathering eats the planes or the bend disappears at 720p. |
| 02 · Three-Faction Enemy Orthographic Sheet | Lead with head-only black cutouts peeking over chest-high cover at 20 m. Prove the crooked goggle cap, snouted bell and crested box in §5. Then show front, side and back per crew at one scale, neutral stance, flat light on gray. Clear hands, hoses, elbows and knees. | A peek needs shoulder gear, paint or facial detail to identify the crew, or dramatic lighting contaminates the paint reference. |
| 03 · Neutral Vise Hub | 4:3 approach from 12 m. Hang two square jaws above the public bench. Put a ring and a core in the near tray. Frame five range cans beyond the table. | A stall looks like a second bench or a crew appears to own the hub. |
| 04 · First-Person Rifle + HUD Play-Scale Mockup | 1280×720 with 4:3 safe guides. Bolt, Split Chute, saw, brake and hook. Center a distant plate, raise the wrist glyph and show the jaw bearing. Verify separately at 1024×768. | Teeth enter the box, hand hides the reel, bearing loses count or a joke is misspelled. |

Keep source, tool, model/version, prompt, seed, license, parent references, hash, selector, date and reason beside each take.
Preserve earlier takes. Check every painted word against the bible. Owner selects the target and approves any later shipping use.
