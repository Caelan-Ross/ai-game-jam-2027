# Weapons & hybrid swaps

**Design Bible · 01 Jan 2027 · Design specification** · [Interactive weapon board](systems-weapons-visuals.html)

Drive a spike for Rail. Pull it up during the Pipe–Flame clash and put it on the business end of a spear.
The same scarred steel should still be visible when you pull a gunner off a gantry and run him through.

**Decision for implementation.** Start with all three weapons assembled. Seven pull rings mean **Fit** anywhere.
Five sets of square bolted jaws mean **Carry** to a vise. Share **two spare core slots** across all three weapons.
This page sets defaults for the first playable build. Timings, damage and distances are playtest targets.

## 1 · Feel contract

| Action | Must feel like | Must never do |
| --- | --- | --- |
| Shoot | A trigger break, one bright strike on metal and an immediate dent on the aimed plate. Show the spent round leaving. | Wait for animation to decide a hit, fire through nearby cover or spend a cartridge twice. |
| Recover | See the hit before the piston rears up. The muzzle follows the kick and the hand can fight it. | Move the ray before the shot, erase mouse input on recovery or add random camera roll. |
| Thrust | The left hand guides the point. Wood stops short on armor, bites into flesh and needs pulling back. | Sweep through walls, hit behind the player or damage the same body every contact frame. |
| Reload | Watch the box seat or count individual rounds into open chambers. Draw steel if rushed. | Fill on button down, discard seated rounds on cancel or fake a hand reload on the magnet. |
| Fit | See the latch lift, the old shape leave and the new one settle against the same hand. Hear the pin drop. | Hide a percentage bonus under a new paint job, pause the battlefield indefinitely or move the crosshair. |

A muted take must read in order. Fit the hook, reel a rooftop gunner, draw and fire the six-shooter, return to the rifle,
snap on the brake and blast backward out of the flame lane. Keep the hook drum visible through the last shot.

## 2 · One chassis, seven decisions

### Geometry contract

- Model in metres. The chassis owns the shoulder, trigger hand, support hand, eye line and forward firing axis. Never scale a parent to fit a part.
- [1] and [2] bolt to indexed chassis faces. A barrel exposes one **front collar** transform, coaxial with the bore, +Z outward in mount space.
- Every barrel ends in the same last 40 mm, a straight 50 mm diameter boss. Even the Split Chute necks back down before that segment.
- The [6] rear face sits at collar Z = 0. All its mesh lies forward of the face. Snap to the new collar on a barrel change, preserving part ID.
- [7] lives under or outboard of the chassis, never on [2] or [6]. Reserve the widest chute envelope and 5 mm air between moving parts.
- [3] clears the reload hand. [4] changes the cheek plate, wrist wrap and lower brace in view. [5] aligns its notch with the shared eye line.
- Author low-poly clearance volumes for moving jaws, muzzle, hose, teeth, hands and magazine. Only named mating faces and grip contacts may touch.

### Data and resolution order

Use a typed record keyed by weapon and local socket. Part definitions are immutable. Store runtime state separately by weapon and part ID.
Reject unknown IDs, wrong sockets, missing anchors and duplicate socket assignments before changing equipment. All valid combinations work.

```ts
type Rifle = readonly [Receiver, Barrel, Feed, Stock, Sight, Muzzle, Auxiliary]
type ShotPlan = {
  trigger: 'press' | 'hold', interval: number, damage: number, pitch: number,
  yaw: number, lanes: readonly number[], range: number, settle: number,
  feed: Feed, stock: Stock, sight: Sight, muzzle: Muzzle, alt: Auxiliary
}
function resolve([r, b, f, s, o, m, a]: Rifle): ShotPlan {
  return {
    trigger: r.trigger, interval: r.ticks, damage: r.damage, pitch: r.pitch,
    yaw: r.yaw, lanes: b.yawOffsets, range: b.metres, settle: b.settleTicks,
    feed: f, stock: s, sight: o, muzzle: m, alt: a
  }
}
```

| Stage | Single owner | Result consumed downstream |
| --- | --- | --- |
| 1 | Receiver | Trigger edge or hold, cycle ticks, damage budget, kick and ratchet state. |
| 2 | Barrel | Ordered angular offsets, total trace length and still-aim time to settle. |
| 3 | Feed | Capacity, supply and reload transaction. Authorize exactly one cartridge per volley. |
| 4 | Stock | Movement policy, grounded plant and body penetration count. |
| 5 | Sight | Zoom, target acquisition and visible guides. Leaves ballistic paths alone. |
| 6 | Muzzle | Transform the path once, then apply the discharge impulse or sound event once. |
| 7 | Auxiliary | Independent action, resource clock and anchor state. May constrain movement and recoil. |

**Fixed rules clock · 60 Hz.** Never branch on a pair of part IDs. Read the facts each stage supplies.
Times below start at the accepted input tick. An action started at T with duration N completes before new requests at T + N.
All traces are hitscan. Bolts, trailing smoke and visible cables are render effects. No randomized spread.

1. At tick start expire timers, consume released inputs, finish seated reloads, resolve lost anchors and then process movement and pickups.
   Resolve overlay, switch, reload, auxiliary, primary in that priority. Take the first eligible request per hand. A latched clamp is passive.
   A sustained lance owns both hands between pulses. Tapped projectiles spend the trigger tick only. Tool resets block that tool alone.
2. At tick T, require ready hands, T ≥ nextShot, a valid trigger, no jam and a loaded round. A dry press clicks once.
   Snapshot plan, pose and aim. Debit one, set nextShot = T + interval. Releasing, refitting or drawing again cannot shorten it.
3. Shoot along the camera ray to the first obstruction or range limit. Test from muzzle to that aim point for closer cover.
   If the barrel intersects cover, lower the model and stop the trace at the first wall from the shoulder. No near-wall bypass.
4. For ordinary fire rotate the central direction by each lane offset. For delayed burst trace one trunk through 12 m inclusive, then branch as specified below.
   Order Rapier hits by distance then stable entity ID. Ignore the shooter. Count a body once per lane, stop at solid world geometry.
5. Split damage equally across lanes. Preserve fractional HP. Apply ×1.5 on exposed weak points per firearm lane. A planted bolt can hit a second body
   for the same lane damage, never through scenery. Aggregate per victim and volley before emitting one hit event per victim.
6. After traces, apply pitch and alternating ±yaw in degrees, starting right. Multiply both by 0.05 when clamped.
   Decay each kick contribution linearly over 24 ticks, preserving independent look input. Cap cumulative pitch offset at 12°.
   An anchor or planted foot absorbs translation. Only the foot adds penetration. A clamp plus foot keeps both benefits and both locks.
7. Emit typed events with tick, source, weapon, part IDs, shot ID, victim, weak-point flag and status snapshot.
   Apply status requests after direct damage. Class listeners run once per event and cannot recursively schedule the same hit.

**Jam window.** Ratchet counts contiguous shots. Teeth flash at 10 and 11. Release after either, before shot 12, to vent in 6 ticks.
Shot 12 lands and locks the wheel for 48 ticks, then resets it. Earlier release resets after 18 idle ticks.
A short tap sequence inside that window still builds heat. Switching, reloading and changing feed never clear an active jam.

### Four builds from one tuple

Rows read left to right in socket order. Cadence is the cyclic maximum before vents or reloads. All builds are class-independent.

| Build | [1] + [2] | [3] + [4] | [5] + [6] | [7] | What happens on the range |
| --- | --- | --- | --- | --- | --- |
| Long-Gun Precision | Bolt + Survey Barrel | Box Mag + Spade Stock | Tube Sight + Choke Cone | Rusted Harpoon | Press every 54 ticks, 2° rise. Plant for two bodies. One trunk to 12 m then three rays. Box seats in 72 ticks. Skewer a close pursuer. |
| Mule-Kick Slow Auto | Pile Driver + Welded Pipe | Box Mag + Tubular Stock | Wire Cage + Scrap Brake | Tow Hook | Hold for 90 rpm, 8° rise per hit. Reel one runner, then let recoil shove you clear. Hand reload in 72 ticks. |
| Magnet-Feed Flame Sweeper | Ratchet Core + Split Chute | Open-Bottom Magnet Magazine + Tubular Stock | Sawblade Wide Sight + Choke Cone | Flame Lance | Hold for 1,200 rpm, 1.6° rise. Walk through loose ammo, sweep near with fire and burst five ways at 12 m. No hand reload. |
| Barrier-Clamped Bullet Hose | Ratchet Core + Welded Pipe | Drum Feed + Spade Stock | Widow’s Mirror + Scrap Brake | Barrier Clamp | Hold for 1,200 rpm. Anchor cuts 1.6° to 0.08° and catches the shove. Plant separately to pierce. Drum seats in 132 ticks. Budget 120 ticks to escape. |

## 3 · Twelve sockets and 43 parts

**S** = Slice 1 functional proof. **C** = additional full campaign part. **★** = equipped when the kit is picked up.
Origins describe manufacture, never class or allegiance restrictions. All names are working names.
Read each row as a model brief and an acceptance test. The tradeoff must be playable on its own.

### Rifle · seven sockets, 23 parts

#### [1] Receiver / Core Frame · Carry

| Part | Origin | Tier | First-person cue | Behavior and cost |
| --- | --- | --- | --- | --- |
| ★ Bolt | Pipe | S | Taped elbow lever crosses the thumb | Press, 54 ticks, 36 damage, 2° pitch, zero yaw. Work the lever after every shot. |
| Ratchet Core | Flame | S | Exposed spinning teeth and hot pawl | Hold, 3 ticks, 5 damage, 1.6° pitch, 0.6° yaw. Vent on release or jam. |
| Pile Driver | Rail | C | Red fin and outsized piston by the cheek | Hold, 40 ticks, 29 damage, 8° pitch, zero yaw. Dead straight between hammer blows. |

#### [2] Barrel Assembly · Carry

| Part | Origin | Tier | First-person cue | Behavior and cost |
| --- | --- | --- | --- | --- |
| ★ Welded Pipe | Pipe | S | Crooked welds along a short straight tube | One lane at 0°, 50 m, zero settle. Snap shoot on the run, lose distant reach. |
| Split Chute | Flame | S | Scorched flared shoulders taper to collar | Five lanes at −12°, −6°, 0°, 6°, 12°, 26 m, zero settle. Divide one shot across a row. |
| Survey Barrel | Rail | C | Long twin ribs with red range ladder | One lane at 0°, 100 m. Until stationary in ADS for 24 ticks, limit range to 30 m. Movement or leaving aim resets. |

#### [3] Magazine / Power Feed · Fit

| Part | Origin | Tier | First-person cue | Behavior and cost |
| --- | --- | --- | --- | --- |
| ★ Box Mag | Salvage | S | Dented square box and chalk tally | 18 rounds. Transfer missing rounds from reserve at tick 72. Cancel freely before seating. |
| Open-Bottom Magnet Magazine | Pipe | C | Large ring magnet with a clear central hole | 18 rounds. While moving ≥1 m/s pull loose bullets and enemy drops within 3 m and line of sight directly through the hole. **Cannot manually reload.** |
| Drum Feed | Rail | C | Ribbed disk and winding key | 48 rounds. Wind for 132 ticks. Cannot sprint while winding, cancel to run. |

#### [4] Grip & Stock · Fit

| Part | Origin | Tier | First-person cue | Behavior and cost |
| --- | --- | --- | --- | --- |
| ★ Tubular Stock | Pipe | S | Two rails and stitched wrist cuff | Aim at 3.1 m/s instead of 2.4 m/s and retain brake travel. No planted shot. |
| Spade Stock | Rail | C | Hinged foot and striped wrist linkage | Grounded ADS drops the foot immediately and locks movement. Pierce one extra body until aim or ground contact ends. Airborne aim gives neither benefit nor lock. |
| Spring Sling | Salvage | C | Coil beside the wrist and frayed strap | Enter ADS while sprinting to slide 2 m along the ground over 18 ticks. Collision ends travel. No steering, 60-tick reset, ordinary walk otherwise. |

#### [5] Sight / Optic · Fit

| Part | Origin | Tier | First-person cue | Behavior and cost |
| --- | --- | --- | --- | --- |
| ★ Tube Sight | Pipe | S | Blackened tube with a filed brass post | ADS at 3× for weak points. Narrow view loses flank awareness. |
| Wire Cage | Rail | C | Bent wire square and flip flags | Hold one visible target centered in 1× ADS for 18 ticks. One outline persists through cover for 180 ticks. It grants no wall penetration. |
| Sawblade Wide Sight | Flame | C | Jagged saw welded teeth-up, “KILL THIS WAY” scrawled toward the player | 1× notch centers a bolt. Outer teeth bracket ±12°. In ADS show actual lane impact ticks on the first surface, including delayed burst. No zoom. |
| Widow’s Mirror | Salvage | C | Cracked spoon stamped “NEXT OF KIN” | At 1× ADS the spoon tips left or right toward the nearest hostile behind within 8 m. No distance or forward marks. Use a query, no second camera. |

#### [6] Muzzle · Fit

| Part | Origin | Tier | First-person cue | Behavior and cost |
| --- | --- | --- | --- | --- |
| ★ Whistle Cap | Salvage | S | Squashed kettle lip | Report draws investigating enemies within 24 m to the firing point instead of the usual 12 m. Bait a corner at the cost of stealth. |
| Scrap Brake | Pipe | S | Perforated yellow sleeve | Kick the body 0.6 m backward per shot over 6 ticks. Sweep for collisions, replace unfinished impulse on next shot. Can push you off a ledge. |
| Choke Cone | Flame | C | Copper bell and narrow throat | One full-damage trunk for 12 m. On clear travel burst for remaining range at barrel angles, substituting −4°, 0°, 4° for a single lane. Lose close spread. |

A trunk that hits a body stays a single bolt for the rest of its path, obeying the same penetration budget. Never pay damage twice at the split.

#### [7] Underbarrel / Side Attachment · Fit

| Part | Origin | Tier | First-person cue | Behavior and cost |
| --- | --- | --- | --- | --- |
| ★ Rusted Harpoon | Salvage | S | Pitted fore-end barb and rusty spare | Tap to impale the first body within 16 m for 9 plus rust. The barb stays in. Winch the carriage back, then hand-seat a spare. Reset in 240 ticks, including misses. |
| Tow Hook | Pipe | S | Hook, yellow pulley and braided cable | Tap to reel a light target up to 6 m toward you from within 18 m. Stop at walls or 1.5 m separation. Heavy targets hold ground. 180-tick reset. |
| Flame Lance | Flame | C | Side-mounted twin soot tanks and looping hose | Hold to sweep a 6 m, 30° cone. Hit visible bodies for 2 plus scorch every 6 ticks. Spend one of 20 fuel pulses each time. Recover one per 12 idle ticks. |
| Barrier Clamp | Rail | C | Red lever and broad toothed jaws below rail | Tap to fix position against cover. Pivot ±45° horizontally, fire or reload. Near-zero recoil costs a committed two-second rip. No piercing of its own. |

### Six-shooter · three sockets, 12 parts

**Bolt the cylinder and barrel.** Changing chamber timing or bore alignment needs a vise.
**Pin the grip.** A single loose sleeve slips over the fixed tang without disturbing either.
**Resolve 4 × 4 × 4 = 64 tuples.** [1] supplies trigger, chambers, charge cost, damage and recoil. [2] sets sprint permission, lanes, range and aim effects. [3] sets draw time and right-hand action.
Default to six chambers, one reserve round per charge, 18 damage, 3° rise, zero yaw, one lane at 30 m and 1.5× ADS. Only Stub Iron fires at a sprint.
Seat only whole charges that fit, debiting reserve on each seat. A volley spends one charge. Reuse the rifle trace, lane split, weak-point, recoil decay and event rules. No penetration.
Use hip rules whenever dual. Grip actions require a free right hand and leave the spear free. The palm latch can be set during recoil. Draw, refit and stance changes never skip the cylinder cycle.

| Socket / action | Part | Origin | Tier | First-person cue | Behavior and cost |
| --- | --- | --- | --- | --- | --- |
| [1] Cylinder · Carry | ★ Gate Six | Salvage | S | Open gate and six mismatched caps | Press every 21 ticks. Seat one round per 24 ticks. Fire to interrupt after any seat. |
| [1] Cylinder · Carry | Fan Wheel | Pipe | C | Toothed thumb wheel | Hold to fan every 9 ticks, alternating ±3° yaw. Swap all missing rounds at tick 108 or cancel for none. |
| [1] Cylinder · Carry | Slag Three | Rail | C | Three oversize brass caps and red locking ribs | Press every 42 ticks for 42 damage and 7° rise. Three chambers, each packed from two reserve rounds in 32 ticks. A lone round cannot seat. |
| [1] Cylinder · Carry | Flash Drum | Flame | C | Copper pilot line loops over six black chambers | Press every 18 ticks for 9 damage and scorch per victim. Cool the drum before seating all missing rounds together at tick 120. Cancel for none. |
| [2] Barrel · Carry | ★ Stub Iron | Pipe | S | Sawed lip and taped front bead | Keep base shot and sprint while firing, aiming or reloading. No extra reach. |
| [2] Barrel · Carry | Ticket Punch | Rail | C | Square shroud and red punch tab | Stop sprint to shoot. Aimed hits interrupt one light enemy wind-up at up to 45 m. Hip range stays 30 m. |
| [2] Barrel · Carry | Scrap Bell | Pipe | C | Hammered yellow funnel with three holes in the lip | Fan at −9°, 0°, +9° out to 12 m even in ADS. Split the charge three ways. Missed lanes waste their share. |
| [2] Barrel · Carry | Counterweight | Rail | C | Long top rib over a hanging iron block | Reach 65 m after 18 consecutive stationary ADS ticks. Otherwise 18 m. Movement or losing ADS resets the count. |
| [3] Handle / Grip · Fit | ★ Rag Grip | Salvage | S | Blanket knot at wrist | Cock during draw, ready in 9 ticks. No shove. |
| [3] Handle / Grip · Fit | Knuckle Bow | Rail | S | Riveted bow around hand | Draw in 18 ticks. Tap auxiliary to shove one light foe back 2 m within 1.5 m. Locks the firing hand for 30 ticks. |
| [3] Handle / Grip · Fit | Palm Brake | Salvage | C | Hinged heel plate and leather wrist yoke | Draw in 18 ticks. Tap auxiliary to latch the next shot. Halve pitch and yaw but add 12 ticks to that cycle. Tap again to cancel before firing. Lowering the pistol clears the latch. |
| [3] Handle / Grip · Fit | Ripcord Grip | Pipe | C | Yellow return spring and dangling knotted cord | Draw in 15 ticks. Tap auxiliary on the ground to sidestep 1.2 m over 12 ticks toward lateral input, default right. Sweep against solids. No invulnerability. Right hand busy for 24 ticks, reset in 180. |

#### Six-shooter · Four builds from one tuple

| Build | [1] Cylinder | [2] Barrel | [3] Grip | Gunslinger and dual-wield comparison |
| --- | --- | --- | --- | --- |
| Stop Order | Gate Six | Ticket Punch | Rag Grip | Draw in 9 ticks and interrupt a wind-up at 45 m. Dual draw takes 12, loses the interrupt and tops out at 30 m. Break reload after one 24-tick seat. |
| Alley Fan | Fan Wheel | Scrap Bell | Knuckle Bow | Hold for six 6 × 3 volleys at ticks 0, 9, 18, 27, 36 and 45. Shove to make room or cover the 30-tick lock with a left thrust. |
| Deadweight | Slag Three | Counterweight | Palm Brake | Settle for 65 m. Latch before each shot for 3.5° every 54 ticks, or leave it open for 7° every 42. Dual caps range at 18 m. Pin at spear reach before firing. Three shots cost six rounds. |
| Running Fuse | Flash Drum | Stub Iron | Ripcord Grip | Sprint and light separate targets every 18 ticks. Sidestep behind cover while the left hand fights. Lower both hands for the 120-tick batch reload. |

### Spear · two sockets, eight parts

**Bolt the handle.** Reset the load-bearing shaft, balance and hand stops together in the vise.
**Pin the tip.** A keyed ferrule takes expendable points even in a fight. Keep the last hammer dent visible above the ring.

| Socket / action | Part | Origin | Tier | First-person cue | Behavior and cost |
| --- | --- | --- | --- | --- | --- |
| [1] Handle · Carry | ★ Track Haft | Salvage | S | Tape and old spike tally marks | Tap for 3.6 m reach, contact at tick 8, ready at 26. Heavy reaches 4.2 m. |
| [1] Handle · Carry | Piston Haft | Rail | C | Red piston sleeve at lead hand | Light reaches 3.2 m, contact at 12, ready at 36. Heavy lunges up to 2 m over 12 ticks, swept against solids, then strikes 4 m from the new position. |
| [1] Handle · Carry | Slide Pole | Pipe | C | Three nested pipe sleeves and yellow stop bands | Reach 3.6 m, contact at 14, ready at 40. Heavy extends to 5.6 m and roots you from release through contact. Slow to retract even on a miss. |
| [1] Handle · Carry | Dock Haft | Salvage | C | Short grip with a chain-wrapped counterbalance | Light and heavy reach 2.8 m in either stance, contact at 6, ready at 20. After heavy contact or miss recoil 0.9 m backward over 9 ticks. No steering during retreat. |
| [2] Tip · Fit | ★ Rusted Rail-Spike Tip | Salvage | S | Bent orange spike and struck head | Impale for rust. One body stops the thrust. |
| [2] Tip · Fit | Stove Fork | Flame | S | Twin blackened prongs and copper tie | Catch two bodies side by side in a 0.7 m wide fork. Split direct damage across those hit. No rust. |
| [2] Tip · Fit | Crook Barb | Pipe | C | Downturned hook with a chipped yellow back | On a light thrust, if the first body is light, catch it and drag it up to 1.2 m toward you over 12 ticks starting at contact. Stop at 1 m separation. Heavy pins instead. No rust. |
| [2] Tip · Fit | Breaker Wedge | Rail | C | Broad red-edged hammer wedge and riveted cheek | Heavy knocks down a raised guard before damage and adds 12 recovery ticks even on a miss. Light hits stop on guard. No rust. |

**Resolve 4 × 4 = 16 tuples.** [1] owns reach, motion and contact/ready clocks. [2] owns contact shape, hit response and extra recovery. Use the same plan in either hand.
Release before 24 held ticks for a light thrust (16). At 24 ticks latch heavy (34), then release to attack with 12 extra recovery ticks.
Measure contact and ready ticks from release. At contact, sweep along the reticle ray from the current eye position to the listed reach, radius 0.08 m. Guide the visible tip to the reticle on that tick.
Use two parallel tines for the fork, stop each at first obstruction and deduplicate victims. Heavy hits pin light targets in place for 36 ticks.
A single point stops on the first body. A raised guard absorbs direct damage and blocks on-hit effects unless broken. Add all recovery costs to the handle’s ready tick.
Sweep all forced travel against solids. Stop a pull when blocked. Resolve spear travel before a simultaneous grip step, clipping each independently. Rooting ends active steps and blocks new ones until free.
Solo spear aim guards the front 90° against one melee strike, then drops for 48 ticks. Attacking drops guard first.

#### Spear · Four builds from one tuple

| Build | [1] Handle | [2] Tip | Contact → ready from release | What changes in a fight |
| --- | --- | --- | --- | --- |
| Spike Driver | Track Haft | Rusted Rail-Spike Tip | Light 8 → 26, heavy 8 → 38 | Tag at 3.6 m and leave rust ticking. A 4.2 m heavy pin sets up a right-hand shot on the contact tick. |
| Wrecking Ram | Piston Haft | Breaker Wedge | Light 12 → 36, heavy 12 → 60 | “Unga Bunga” heavy closes up to 2 m then strikes 4 m through guard. A miss costs a full second from release. |
| Line Fisher | Slide Pole | Crook Barb | Light 14 → 40, heavy 14 → 52 | Fish a light foe out of line at 3.6 m or plant for a 5.6 m pin. Choose before release. |
| Dock Fork | Dock Haft | Stove Fork | Light 6 → 20, heavy 6 → 32 | Work inside 2.8 m. Split a heavy for 17 each across two bodies, retreat 0.9 m and fire the revolver while backing out. |

### Routes to hardware

- **Pipe** patrol reels and friendly bins supply Tow Hook and Scrap Brake. Guarantee the first hook and brake before the allegiance choice.
- **Flame** patrols carry Split Chute and Flame Lance. Guarantee the first chute on the route to the vise. Friendly bins stock replacement heads.
- **Rail** gunners expose the Spade Stock and Barrier Clamp. Raid their patrol or use a newly trusted rail-side vise and bin.
- **Salvage** comes from escape gear and neutral scrap heaps. Never gate a required socket or the last usable town vise behind allegiance.
- Use the same part IDs in a patrol drop and a friendly bin. Change risk, access and timing with the feud. Preserve installed gear through defection.

## 4 · Hands, buttons and camera

Bindings are action defaults. Show the active device’s remapped glyph. Tap means a press edge unless release timing is specified.
Map pad triggers at 0.55 down / 0.4 up. Use 0.2 radial stick dead zones. Preserve browser escape and focus controls.

| Action | Mouse + keyboard | Gamepad | Ownership |
| --- | --- | --- | --- |
| Move / look | WASD / mouse | Left / right stick | Camera follows input even during cycling. Sprint with Shift / left stick click. |
| Primary | LMB | RT | Fire or solo thrust. In dual stance always fire the right-hand revolver. |
| Aim / guard | RMB | LT | Hold ADS, or solo spear guard. In dual stance charge and release the left thrust instead. |
| Alternate | F | RB | Rifle [7] or pistol grip action (shove, latch or sidestep). Same right-hand action in dual. |
| Reload | R | X | Tap for active firearm. In dual stance first lower the spear. |
| Draw | 1 / 2 / 3 | D-pad up / right / down | Rifle / six-shooter / spear. Wheel steps one solo weapon per detent. |
| Dual stance | 4 | D-pad left | When unlocked draw both, tap again for last solo. Any direct draw exits. |
| Ground action / dock | E | A | Tap the single focused Fit, Carry or Dock action. Jump uses Space / B in play. |
| Field overlay | Q | LB | Toggle. Point by mouse motion or right stick. Wheel / D-pad cycles entries. |
| UI select / back | LMB / RMB | A / B | Confirm highlighted cell or back out one level. Field toggle also closes the overlay. |
| Bench range | F | RB | In dock UI enter Test. In Test use normal combat actions, E / A returns to dock. |
| Pause / resume | P | Menu | Pause on lost focus, hidden tab, lost pointer lock or active pad disconnect. Require fresh resume. |

- Process UI events first. Spend held combat inputs on context change until released. Keep movement live in the field overlay.
  Queue a tap up to 8 ticks before ready, once. Clear queues on cancel, switch, refit and blur. Offer toggles for ADS, guard and sustained fire.
- Draw rifle in 18 ticks, spear in 12, pistol by grip, dual in the slower hand’s time. Draw cancels an unseated reload and uncommitted charge.
  Finish a released thrust, shove or fit before drawing. No automatic switch on empty. Keep per-weapon timers running while holstered. Select a weapon during a field fit to draw it after seating.
- **Dual** uses hip aim for both. No ADS or guard. Both triggers can resolve on the same tick, left contact before right shot.
  Reload uses both hands, blocked during a charge or thrust. A new thrust interrupts reload, preserving seated rounds. No free shot or duplicated ammo.
- **Clamp** accepts a tagged low barrier lip or wall ≤0.25 m thick within 1.2 m, with a clear muzzle line and both jaw pads on the surface.
  Show closing teeth only on a valid anchor. Invalid taps give a dry clack. Tap F / RB again to start an irreversible 120-tick rip.
  Until free, block movement, jump, switch, refit and docking. During rip also block fire, ADS and reload. Show the lever unwinding.
  Destruction of the support releases immediately. Clear anchor on death. A movement key alone must never trigger a rip.
- **Rebinding** must preserve one binding per action and prevent duplicates within context. Suppress native context menus only over captured play.

### Screen-space budget

Fractions use the top-left of the playable viewport. Lock the world reticle at (0.50, 0.50). Verify poses at both 16:9 and 4:3.
Reserve x 44–56%, y 34–54% for target read, including recoil and reload. Sight air and the reticle may overlap, solid hardware may not.

| Pose | 16:9 | 4:3 adjustment |
| --- | --- | --- |
| Rifle hip | Receiver lower right. Keep [7] in x 70–94% below y 59%. Teeth below the target. | Move the tool inward to x 68–92%. Lower wrists 4% of height. |
| Rifle ADS | Notch on axis. Tooth tips below y 54%. Side hose stays right of x 64%. | Reduce viewmodel width until teeth fit x 24–76%. Keep the bore and world FOV independent. |
| Dual | Left shaft in x 6–43%, right cylinder in x 57–94%. Guide the thrust under the reticle. Recoil rises outside the sightline. | Use x 4–42% and 58–96%, lower elbows and turn both wrists inward. Keep the central gap. |
| HUD | Vise, bearing and count in upper 12%. Reserve bottom corners for health and rounds. | Collapse bearing to arrow + distance. Never remove vise or count while carrying. |

Use separate viewmodel projection and fixed grip anchors. Aim each world query at the same reticle regardless of hand pose.
Match the apparent meeting point with the tip below center. Test the widest teeth, longest barrel and largest hose together.

## 5 · Hybrid swaps without popups

**State graph.** Play → focus → Fit animation or Carry transaction → play. Play ↔ field overlay. Play ↔ dock ↔ Test.
The same ring swings on the world part, weapon outline and installed latch. Matching square jaws frame cores and the hanging vise sign.
Action labels belong to the focused hardware. No instructional modal, rarity-color rule or selectable locked latch.

### Ground and field

1. Focus the closest unobstructed pickup under the reticle within 2 m. Tie-break by stable ID. Preview its outline on the right weapon,
   including a holstered one. Show weapon, local number, part, single tradeoff and **Fit** or **Carry**.
2. **Fit** on a ring selects its socket directly. Lower the active weapon and show the matching kit member for 18 ticks at 1× speed.
   Reserve the drop, then atomically equip and store the old fitting on the kit roll. Return to the previous stance. Walking remains live.
   On death before the click, release the reservation. A focused loose part must still be in reach on confirmation.
3. **Field overlay** shows three outlines, open rings, closed jaws and count. Select ring, then owned fitting, then confirm with its highlighted **Fit**.
   Close on confirm and start the same 18-tick action. Cancel changes nothing. Keep one copy of every discovered ring fitting, including starters. No loose-core use here.
4. Run the overlay at **¼ speed** for at most 3 real seconds per opening, then return to live speed even if open.
   Slow all simulation clocks together, never UI input. Allow another slow window after 6 live seconds closed. Closing always restores 1×.
   This lets a pad user read the shape under fire while enemies, shots and status clocks keep advancing. No shooting inside the overlay.
5. A duplicate owned or installed part shows **Owned** with its matching hardware and no action. Leave it in the world.
   Identity is weapon + socket + part ID. A different part for the same socket is a valid alternative.

### Two-core satchel and recovery

- **Carry** moves one bolted part into the first empty slot. A full bag presents both carried cores alongside the find, with **Exchange** and **Back**.
  Pick one spare, confirm once, then swap atomically. Never eject installed gear. Revalidate focus, ownership and space at commit.
- Select an occupied satchel slot in the overlay for explicit **Drop** and confirmation. Use the same quarter-speed rules for exchanges.
  Place displaced parts on the nearest reachable dry floor within 2 m. If none, cancel and preserve both inventories.
- Give each drop a persistent ID. Keep it on zone revisit. Move stranded drops to the last safe neutral bench tray on unload.
  Save loadouts, roll, satchel, ammunition, cooldowns and world drop ownership together at checkpoints. Death restores one whole snapshot.
- With any core aboard, pin the **vise silhouette + 1/2 or 2/2 + arrow + metres** to the compass.
  Select minimum traversable path length to an unlocked, powered and reachable vise, tie by ID. Point toward the next route corner.
  Recompute on pickup, bench lock, allegiance or route change and every 15 ticks. Hide the pin at zero. If routing fails, show town vise and exit direction.
- Track loaded rounds per feed and cylinder, including stored parts. New feeds and cylinders arrive empty. Start with 18+54 rifle rounds and 6+24 pistol rounds. Switching never fills, refunds or deletes ammunition. Cancel an unseated reload before any accepted swap.
  Collect loose rifle rounds into shared reserve on contact with a manual feed. Magnet takes priority while equipped and drawn, leaves excess and never taps reserve.
  Keep fuel, heat and auxiliary cooldowns attached to their owning part across refits. No free reset by swapping back.

### Vise and test range

1. Approach the hanging vise sign within 2 m. **Dock** at a usable station outside active combat. Unlock the matching jaws on the model and UI.
   Select rifle, revolver or spear, then one compatible core. Preview the new silhouette and changed action beside the old one.
2. **Fit** exchanges the selected spare and installed core in the same satchel cell. Allow both rifle cores in one visit.
   Preserve all fittings, hand anchors and runtime state. Ring swaps use the roll here too. Back leaves confirmed changes intact.
3. **Test** draws a temporary copy on the firing line. Place five resettable cans 8 m away at lateral offsets 0, ±0.84 and ±1.70 m.
   Add a second rack at 18 m, a bite rail, loose rounds, a hooked dummy and a melee can. Fire, reload, yank, clamp and thrust normally.
4. Reset fallen cans after 120 ticks. Only test targets take hits. No XP, faction reactions, persistent pickups, world drops or status leakage.
   Return discards the copy and restores the exact dock state, including supplies and cooldowns. A test clamp can be discarded on return.
5. If threatened or the station locks, undock immediately, preserving confirmed exchanges and discarding previews and test state. Recompute the bearing.

## 6 · Status hooks before classes

One map per victim keyed by status. Record source owner, applying part, expiry and next tick. Use simulation time.
A refresh extends expiry from the latest hit, preserves the pending tick and updates credit. No stacking by pellets, hands or allies.
Process due damage through the expiry tick, then remove. Clear on death. Damage ticks cannot crit, penetrate or reapply themselves.

| Key | Base trigger | Base effect | Readable tell |
| --- | --- | --- | --- |
| rust · rust-poison name TBD | Rusted Rail-Spike Tip or Rusted Harpoon impales | 2 every 30 ticks for 180 ticks, 12 total without refresh. Either tool refreshes the same timer. | Orange flakes fall from the stuck point on each pulse. |
| scorch · burn | Flame Lance pulse or Flash Drum volley connects | 1.5 every 30 ticks for 120 ticks, 6 total after a single contact. Coexists with rust. | Soot edge, ember and short hiss. |
| shear · reserved industrial hook | Disabled by default. Candidate trigger is firing on a pinned victim. | No base proc or damage. Accept a class definition for duration, trigger, expiry and one response. | Candidate tell is a popped rivet. Name and effect open. |

Publish shot, weak-point hit, thrust contact, pin, vent, anchor change, reload seat and status events with deterministic IDs.
Expose class changes as bounded modifiers to timing, follow-through or event responses. Keep every weapon usable untrained.
Gunslinger can cock on a dodge after a weak-point hit. “Unga Bunga” can extend a heavy through a second foe. Dual unlocks independent hands.
Precision rewards settled shots, heavy spray rewards vent timing and slow-auto rewards recovering between kicks. The Pile Driver owns that cadence.
Leave class names, pairings and final status specializations to the class page. Never grant a class a silent override of mount or ammo rules.

## 7 · Build order and verification

| Window | Ship to the next test | Exit condition |
| --- | --- | --- |
| Days 2–5 · Slice 1 | 18 S parts (11 rifle, 4 pistol, 3 spear). One yard, one vise, a rooftop, a flame lane and cans. Proxy other shapes. | Complete the muted hook → brake → chute sequence and change all three weapons without coaching. |
| Days 6–14 | Add 25 C parts, test the 12 builds and integrate dual stance, statuses, crew bins and patrol drops. | All 43 parts work across allegiance changes. Every build shows its intended cost. |
| Days 15–21 | Exercise all four story routes, saves, controller play and class listeners. | Each route retains a reachable vise, three operable weapons and recoverable drops. |
| Days 22–28 | Freeze sockets. Tune kick, timing and contrast. Capture the continuous swap take and rerun regressions. | No clipping, ammo exploits, blocked actions, lost parts or broken proof sequence. |

### Automated · Vitest

- [ ] Enumerate 3 × 3 × 3 × 3 × 4 × 3 × 4 = **3,888** rifle tuples, **64** six-shooters and **16** spears across **43** parts. Resolve twice and deep-compare.
- [ ] Snapshot all 12 worked plans. Assert first shots at ticks 0/54 on separate Bolt presses, 0/40 held Pile Driver, 0/3 held Ratchet.
- [ ] Release Ratchet after shot 10. Verify 6-tick vent versus 48-tick jam after shot 12. Repeat with taps, low render rate and refit.
- [ ] Bound direct non-piercing damage by one budget before weak points. Check choke at 11.99 m, at the 12 m obstruction and beyond, including five empty lanes.
- [ ] Verify collar coincidence within 0.5 mm and axis error below 0.1°. Sweep every moving volume against the clearance rules.
- [ ] Test clamp alone, foot alone and both. Assert 0.08° Ratchet pitch anchored, no brake translation and no extra body without the foot.
- [ ] Fit Slag Three, Scrap Bell and Palm Brake. Load from five reserve rounds. Expect two charges and one spare after 64 ticks. Fire for three lanes of 28. Latch once and check the 54-tick cycle returns to 42.
- [ ] Test Counterweight at ADS ticks 17/18 and dual hip. Fire Flash Drum through three lanes at one target and assert one scorch timer.
- [ ] Tap Track Haft from 3.5 m. Charge Slide Pole from 5.3 m. Check the tip against the reticle at contact and confirm the center can falls once per thrust.
- [ ] Sweep Slide Pole into a wall. Verify no pull through cover. Release Piston Haft + Breaker Wedge at charge ticks 23/24 and assert ready at 36/60 from release.
- [ ] Count rust ticks 30…180 and scorch 30…120. Refresh rust at 29 and still tick at 30. Simultaneous dual contact precedes fire.
- [ ] Assert conserved part IDs and ammo through interrupted reload, full exchange, duplicate, failed floor query, checkpoint restore and Test exit.

### Live browser · Playwright and human checks

- [ ] Run the yard at 1280×720 and 1024×768. Drive real pointer and keyboard events and a scripted pad. Fail on console errors or missed presses.
- [ ] Pick up the hook, reel a moving gunner, fire the revolver, return, fit the brake and measure backward travel. Inspect the still-mounted reel.
- [ ] Carry two cores. Cancel a third, exchange, reclaim the dropped part, change allegiance and follow the new bearing. Dock and fit both rifle cores.
- [ ] Shoot cans before and after the chute. Count one then five falls with an unchoked muzzle. Exit Test and compare live inventories byte for byte.
- [ ] Drain the magnet, press reload and cross a loose round. Assert no manual change, one consumed drop and one new shot. Repeat after a feed swap.
- [ ] Clamp to a wall, try switching, start rip, verify blocked at 119 ticks and free at 120. Destroy support separately. Verify no stuck lock.
- [ ] In dual stance hold a thrust, shoot, release, reload and interrupt. Inspect hand paths, teeth, muzzle and HUD at both aspects during peak motion.
- [ ] In the yard assemble all four pistol and four spear examples. Check the three-cap reload, fan pattern, guard break, hook pull, backward hop and simultaneous pistol shot against the tables.
- [ ] Blur during fire and overlay, resume and reconnect the pad. Assert 1× play speed, no stale input, no duplicate seats or unintended shots.
- [ ] Give five newcomers 12 shuffled socket drops in muted grayscale, using proxies for unbuilt parts. Hide the vise around a corner. No coaching.
  At least four must identify all weapon and swap locations, fit in ≤10 s from sight, reach a vise in ≤30 s from Carry,
  install both rifle cores with muzzle and tool intact and change one fitting on each other weapon.

**Decision record · 01 Jan 2027.** Owner approved the hardware split, quarter-speed overlay and two-slot cap. Added ten campaign parts for four options per pistol and spear socket.
Owner calls remain on final names, class pairings and the third status effect. Balance numbers await the yard tests.
