# East Spur · Combat Annex

Open `?dev=1&space=annex` to start in the pit. From Demo Basin, use `?dev=1` and press **F9** or **Backquote** to open the Admin Menu. Choose **Dev: Combat Annex**. Returning to **Demo Map** ends the developer session and clears both bays.

From `?dev=1&space=range`, press **G** for the pit or walk east to the **Combat Annex** shutter. Press **E** at each gate and follow the signs through the blind bend. The two shutters interlock. Shots, enemies and salvage stay on their own side.

## Try a two-minute drill

1. In the pit, open **N** or press **E** by the Deploy stand. Choose **Three-way skirmish** and deploy. Watch Pipe and Flame trade fire while the Rail surveyor takes the high lane. The player can spectate until a direct hit, hook or shove provokes a squad.
2. Open **N**, choose **Fan Gunner**, **AI Off** and **Guaranteed drops**, then deploy. The bright fastener above the split barrel takes double firearm damage. Use the starter Bolt for a 144-point hit. Try the **F** harpoon before firing or borrow the Tow Hook from the **Q** field roll.
3. Look down at the gold pull-ring within 2 m. Press **E** to collect the Sawblade Wide Sight. Repeat with the cyan vise jaws to carry Split Chute. An owned duplicate stays on the ground.
4. Follow the vise bearing, press **E** near the bench and select **Install Split Chute**. The old barrel takes its place in the satchel. Undock with **E** and shoot five lanes. The stand and vise are beside each other on the south wall.
5. To test ammunition, switch to the Open-Bottom Magnet Magazine with **Q**. Walk at 1 m/s or faster with the rifle out within 3 m of loose cartridges. A regular feed collects rounds into reserve on contact.
6. Switch to **Hostile to player** for a captain duel. Aim at an exposed fastener, circle the guard or charge the Breaker Wedge for 24 ticks. Try two weak-point shots within 90 ticks to open the plate. Hold steady aim for 24 ticks before a Bolt finisher to extend the opening from 60 to 96 ticks.

**I** toggles enemy AI in the pit, the Pit Console and the Admin Menu. Turning AI back on restores the previous hostile or skirmish mode. **Invulnerable** starts on. Live damage gives the player 100 HP. Defeat restores HP at the pit spawn with 120 ticks of protection. The console and Annex vise suspend combat. A field refit takes 18 live ticks. **T** or **Clear pit** removes the active encounter and ground items, resets health and counters, and preserves acquired equipment. Deploying a new squad retains ground items and counters.

## Isolation and tuning

- [RangeSession](../src/sim/range/rangeSession.ts) keeps separate simulations and clocks. First entry copies the equipped kit and ammunition. **G** returns to the saved firing-line state. A walk back rejoins at the gate. At the bend, the departing room stays visible until its shutter seals. Walking and sprinting continue uninterrupted. The pit uses 10× and restores the previous detail tier on exit. All inventory is in memory for this play session.
- The [28 × 24 m pit](../src/sim/range/annexGeometry.ts) uses world coordinates x 18…46 and z −18…6. The east gantry is 2.35 m high. The north–south spur has low cover, high bulkheads and a dedicated striped clamp rail. [Airlock](../src/sim/range/airlock.ts) owns the player passage. AI, projectiles and drops always see a solid inner boundary.
- [The registry](../src/sim/enemies/registry.ts) defines the nine loadouts, 60 Hz timings and captain sequences. [Tactics](../src/sim/enemies/tactics.ts) chooses a visible aggressor, then a visible hunt target, resolving ties by ID. Pipe and Flame hunt one another. Rail hunts Pipe. Retaliation is squad-local. Gunfire reports reach 12 m or 24 m with Whistle Cap. Last-seen and noise memory lasts 180 ticks.
- [Navigation](../src/sim/enemies/navigation.ts) scores hiding and firing positions separately, reserves cover and checks sight at the peek. Telegraph sounds come from the attacker. The first half of the wind-up tracks aim. The second half lets the target dodge. A planted Rail volley has a limited tracking arc and a 120-tick release.
- Near cover, a Light turns the gun across the chest before crouching. During the wind-up the weapon clears the lip before it swings toward the target. The [cover pose](../src/sim/enemies/targeting.ts) drives the exposed fastener, weapon and both hands. The [geometry tests](../tests/unit/enemyModels.test.ts) check the fitted lids, grips, fastener placement and muzzle clearance through a full reload.
- [Enemy anatomy](../src/sim/enemies/anatomy.ts) supplies head and weak-point positions to both combat and the [articulated rigs](../src/render/enemies/motion.ts). Raised guards stop frontal body and head hits. Visible weak points remain vulnerable. Heavy enemies resist displacement, pin and stagger. The sandbox enables the precision pair and shear duration rules directly for testing. It grants no class points or progression.
- [LootTable](../src/sim/loot/lootTable.ts) uses the live attachment registry. Normal kills select a candidate, then roll its socket chance, from 10% for receivers and cylinders to 40% for rifle grips and stocks. Selection favors carried hardware 60% of the time when available and gives missing parts fourfold weight. The first kill and rolls after three dry kills prefer unowned carried parts, with the same socket odds. A duplicate counts as dry. Guaranteed mode draws one missing Fit and one missing Carry when available. Each kill also ejects six rifle rounds.
- The [satchel](../src/sim/loot/lootSim.ts) physically ejects the oldest spare on a third pickup. A vise exchange replaces the installed core and returns the old one to the same cell. Loan fittings are available for repeatable weapon tests. The [ground models](../src/render/lootRenderer.ts) reuse the registered 10× meshes and share geometry across duplicate pickups.
- Reload the page to restart both seeded streams. Clearing the pit leaves their sequences running. The selection stream is independent of physical scatter.

## Reproduction

Run the six verification commands from the worktree. The last command checks the extracted ZIP and records real presentation intervals for a six-actor Chrome skirmish in `test-results/enemy-sandbox/perf.json`. Read the reported resolution, hardware and frame times together. The browser suite can also run under software rendering without requiring that it reach the hardware target.

```sh
npm run typecheck
npm test
npm run build
npm run package:itch
npm run report:budget
npm run test:smoke
```

Use the [browser tests](../tests/e2e/enemy-sandbox.spec.ts) for keyboard, mouse, console and vise examples. `window.__RANGE_DEBUG__.getAnnex()` is null on the firing line. In the Annex it reports each enemy's state, target, cover, guard and status, plus projectiles, recent cues, loot, satchel and settings. The debug API includes `jumpToGate()`, `configureAnnex({ mode, liveDamage, guaranteed })`, `deploy(preset, role)`, `spawnEnemy(role, position, yaw, squad)`, `setAnnexPose(position, yaw, pitch)` and `clearPit()`. Use the normal trigger, auxiliary and interaction bindings to cause damage and collect parts.

For visual evidence, build once and run these individually with Chrome and FFmpeg available.

```sh
node scripts/capture-enemy-sandbox.mjs --stills
node scripts/capture-enemy-sandbox.mjs --heads
node scripts/capture-enemy-sandbox.mjs --proof
node scripts/capture-enemy-sandbox.mjs --demo
```

The [capture driver](../scripts/annex-capture/driver.mjs) advances the production bundle at 60 Hz and records native 1920 × 1080 Chrome frames. It stages viewpoints, uses real controls and mixes the game's procedural voices against the captured frame clock. The proof run checks the same 1,800 frames without encoding. Stills, state logs, keyframes and the 30-second MP4 stay in `test-results/enemy-sandbox/`, outside the export. Use the separate Playwright timing test for live FPS.

The [helmet study](../scripts/annex-capture/head-study.mjs) uses the same head and lens meshes with flat black ink at 20 m, an 82° vertical field of view and no bodies or markers. Inspect the native sheets in `head-study/` first. Each pair of rows shows the close and distant meshes, facing forward, then at 45° and 90°. Try to identify all nine before checking the shuffled answer key in `key.json`. The enlarged sheets repeat the same pixels at 6×. The automated check catches identical masks. It cannot judge human recognition.

## Design references

- The [Killzone tactical position paper](https://cse.unl.edu/~choueiry/Documents/straatman_remco_killzone_ai.pdf#page=5) informs the separation of cover, line of fire and travel cost. [Enemy Attacks and Telegraphing](https://www.gamedeveloper.com/design/enemy-attacks-and-telegraphing) informed the pre-attack pose, directional cue and dodge window.
- [Gearbox's discussion of Borderlands 2 loot pools](https://www.gamebanshee.com/news/112395-borderlands-2-creative-director-on-loot.html) informed the split between role-specific salvage and the common pool. [Epic's projectile movement reference](https://dev.epicgames.com/documentation/unreal-engine/API/Runtime/Engine/GameFramework/UProjectileMovementComponent?application_version=5.5) informed bounce damping and the stop threshold. All geometry, code, cue recipes, timings and roll weights are local to this project.
