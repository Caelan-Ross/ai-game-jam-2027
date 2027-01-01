# Classes, synergies & debuffs

**Design Bible · 2027-01-01 · Proposed playtest specification** · [Interactive class board](systems-classes-visuals.html)

Hammer the last spike. As Pipe and Flame collide, stamp a guard off balance, vent fire across his boots or slip past his swing.
Pull up the spike, take the three assembled weapons and try the same move with steel in hand.

## 1 · Weapons first

| Must feel like | Must never do |
| --- | --- |
| Identify the class by the escape move in minute 0–1. Repeat it with the starting kit in the first fight. | Require ammo, an allegiance, a menu tutorial or an ability kill to escape Rail. |
| Choose between finishing a thrust, firing the free hand and getting clear. Read the cost on the model. | Replace the weapon loop with a rotation of spells, auto-aim or flat “+X% damage” filler nodes. |
| Hear the wheel vent, see a plate spring open, then decide where the next round goes. | Bury the payoff in floating numbers, stack effects per pellet or turn a miss into a hit. |
| Rebuild around an unexpected drop at the next vise. Keep the signature and learn a different timing. | Lock a weapon, part, socket, crew or bench behind class choice. Grant ammo, cancel a jam or unbolt a core in the field. |

The weapon specification owns **43 parts, 12 sockets, three usable solo weapons** and every base action.
All 3,888 rifles, 64 revolvers and 16 spears work at zero points. Five bolted sockets, seven field rings and two spare core slots never change.
The board and this page describe proposed mechanics. No gameplay implementation or owner approval of tuning is implied.

## 2 · Thirty to forty minutes, six points

Choose a class before the first hammer swing. Keep it through the ending. Each class has a free signature and seven single-rank nodes.
Earn one point per unique route milestone. Times are targets for the main route, never a real-time wait or an XP farm.
Credit the same milestone IDs on every route, including a bypass. Persist earned IDs, allocation and class with the weapon checkpoint.

| Minute | Level · total earned | Milestone and spend |
| --- | --- | --- |
| 0 | L1 · 0 | Rail spike breakaway. Signature is ready on the first playable tick. |
| 4–5 | L2 · 1 | Reach the hook fight. Offer A1 or B1 before the exposed gunner. |
| 8 | L3 · 2 | Reach the first vise yard. Add the other opener or deepen one branch. |
| 11 | L4 · 3 | Exit the first allegiance route. Link both openers or take a second tier. |
| 15 | L5 · 4 | Reach the Rail approach. Both branches and a defining combo fit. |
| 20 | L6 · 5 | Clear the rift encounter. Fill the remaining non-capstone. |
| 25 | L7 · 6 | Enter the last approach. Choose one capstone before the finale. |
| 30–40 | L7 · 6 | Play the ending with the complete build. A longer route adds hardware choices only. |

- A1/B1 are open. A2/B2 require their own 1. **X** requires both 1s. A3/B3 require L7 and their own 2, and exclude one another.
- Spend one point per node. At 15, try A1 + B1 + X + either 2. At 25 there are two complete builds. Banking points is legal.
- Spend new points in the field overlay's Skills page with its existing select/back controls, ¼-speed cap and input quarantine. No forced popup.
- **Free instant respec** at any docked, usable town vise outside combat. Preview a complete allocation, validate and confirm in one transaction.
  Back, threat or loss of power discards the preview. No time, fee, reroll or part swap. Keep unspent points. Respec never changes class.
- Cancel transient class windows on confirmed redistribution. Preserve cooldown deadlines, live statuses, ammo, installed parts, heat and world state.
  If Dual Stance is refunded, return to the last solo stance on undock using its normal draw. Test uses a disposable copy of the confirmed build.
- The same rules apply after defection. Keep one reachable neutral town vise. Restore the whole checkpoint on death, never re-award a restored milestone.

## 3 · Hands and signatures

**C / gamepad Y** (north face button), remappable press edge. No chord with alternate, overlay or reload. Hold never repeats.
Accept in play and range Test. At the spike, the hammer action uses primary. Signature can interrupt its cosmetic backswing once the spike seats.
Consume UI first, then switch, reload, alternate, signature, primary. An accepted signature owns that tick's new combat requests.
Reject while airborne, rooted, planted, clamped, ripping, fitting, drawing, reloading, sustaining a lance, charging or resolving a thrust or grip action.
A firearm cycle alone permits a signature. Keep its deadline, kick and player aim. Drop guard and ADS on acceptance, resetting settle.
No input buffer for this action. Reject without cooldown on invalid state. Suppress held actions through context changes and focus loss.
Run all clocks at **60 Hz**. A duration N started at T covers [T, T+N). Cooldown starts on acceptance. A whiff still costs it.
Show readiness on a hinged wrist tab below the sightline. On rejection keep it folded. Show the remapped glyph on the ready face.

| Class · all names TBD | Minute-zero action | Tell and commitment |
| --- | --- | --- |
| Heavy Bruiser (TBD) | **Heel Drop** · 300t reset. At T+6 stagger exposed lights in a 3 m, 90° forward cone for 30t. | Boot plate slams, ballast jumps in a fan. Stand still and block new hand actions for 18t. Heavy foes stand firm. |
| Tech Rigger (TBD) | **Pilot Jet** · 360t reset. At T+6 apply one base scorch in a 4 m, 45° forward cone. Zero direct damage. | Wrist valve spits a triangular flame. Hands busy 12t. Alert investigators within 12 m. No lance fuel generated or spent. |
| Agile Outrider (TBD) | **Slip Step** · 240t reset. Sweep 1.8 m laterally over 12t along input, default right. Stop at solids. | Boot skid and a sliding heel tab. No steering, invulnerability or new hand action for 12t. Can leave a ledge. |

Use the accepted facing for both cones, from the player at resolution. Require line of sight, living hostiles and no raised guard.
Take at most three targets by distance, then stable ID. Never enlist neutral crews through an area effect. The escape path stays walkable on cooldown.
**First-minute check.** Put an open route and a light Rail guard beside the final tie. Swing once, trigger the signature,
then pass the guard and collect the assembled kit. On a miss, leave room to sidestep normally. No crew choice or class check.
The wrist tool and boots travel with the player. No bonus socket. Signature names and node labels below are working text.

## 4 · Three trees

A = weapon or combo. B = rifle and status. X joins them. Read each row as a test from left to right.
An eligible hit means a surviving, unguarded hostile after direct damage. Use the first eligible victim in trace order unless stated.
Each node pays out at most once per attack ID, even on a fork or piercing shot. A window is one use unless explicitly sustained.
For an N-tick window opened at T, accept T through T+N−1. Dead Centre checks the gap between shots, shear checks the inclusive gap between marks.
The tell ends with the effect. Hold the selected target marker on its model, never through cover. Keep the center of the sight clear.
Stagger interrupts a light foe's wind-up and blocks attacks and locomotion. Take the later deadline, never add durations. Pin still owns its 36t.

### Heavy Bruiser (TBD) · “Unga Bunga” spear / Pile Driver / rust (TBD)

Heel Drop buys the first heavy charge. Punch a line, leave the spike biting, then trade the slow bleed for a sudden break.

| Node | Event and condition | Response at 60 Hz | Tell and price |
| --- | --- | --- | --- |
| A1 · Crossbar | Heavy spear `thrustContact` lands. | Sweep the butt once across a 1.2 m radius, 120° forward sector at contact. Deal 24 to one other exposed foe. | Shaft sweeps sideways with a wooden crack. Add 8t recovery even if the sector is empty. |
| A2 · Return Stroke | `pin` on a light foe. | Arm 108t. Next heavy `thrustContact` on a different foe within it staggers one Crossbar victim for 24t. | Two dents on the grip close with a clunk. Must change targets and commit another heavy. |
| A3 · Gang Hammer | A2 connects with a different heavy target on `thrustContact`. | Extend the sweep to 1.8 m, strike up to two distinct bystanders for 24 each and stagger lights for 24t. | Twin anvils ring. Pay another 12t recovery, even if the sweep misses. |
| B1 · Shake Loose | Firearm `weakPointHit` on owned rust. | Consume rust for its next three remaining pulses immediately, up to 12. Stagger a light for 12t. | Orange crust collapses inward with a crunch. Lose all later pulses. |
| B2 · Dead Centre | Planted Pile Driver `shot`. | Arm a sight notch at the original aim point for 40t. A second planted shot exactly 40t later staggers its first light hit for 18t. Repeat while on beat. | Foot rings on beat. Release plant or skip a beat to lose the chain. Full 8° rise before clamp scaling. |
| B3 · Shrapnel | B1 consumes rust on `weakPointHit`. | Send one fresh 180t rust to the nearest exposed, uninfected hostile within 2 m of the victim. | One fan of orange chips and a scrape. No neighbor wastes the transfer. No self-spread. |
| X · Cold Chisel | Owned rust `statusTick`. | Flag that victim for 30t. A heavy `thrustContact` or planted rifle `shot` hitting it consumes the flag to stagger a light for 18t. | Barb knocks once. Wait for a pulse, then close or plant. Only the most recent victim is flagged. |

Crossbar is a separate, blunt class response centered on the impact, aligned to thrust direction. Exclude every direct victim.
Require clear hand-to-target and impact-to-target paths, no guard and a forward target relative to the player. Order by distance to impact then ID.
No extra point trace, pin, tip effect, crit or hit event. Check A2 against the old pin before storing the new one. A3 extends the same query once.
On the second qualifying heavy, arm the extended query before searching for bystanders. Charge its 12t even if the search is empty.
Spend the 108t window on the first heavy hit against a different victim, even if the sweep misses. A new pin replaces the previous arm.
The **Pile Driver** supplies hold fire every 40t, 58 damage, zero yaw. Spade Stock adds a body and locks feet. Never gear down Ratchet.

### Tech Rigger (TBD) · dual hands / Ratchet Core / scorch (TBD)

Vent the wrist across the doorway. Pin with the left hand, fire with the right, or hold the lane until the tenth tooth flashes.

| Node | Event and condition | Response at 60 Hz | Tell and price |
| --- | --- | --- | --- |
| A1 · Dual Stance | Learn to enable `4` / D-pad left. Dual `pin` marks the pinned foe. | Show an open hammer beside it for the 36t pin. Left contact precedes right fire, including the same tick. | Two draw clicks. Hip only, no guard, both hands needed to reload. |
| A2 · Pilot Strike | Dual `shot` hits the A1 victim during its pin. | Spend the mark to apply one base scorch, even with Gate Six. | Primer spits with a snap. One ignition per pin. A miss still spends the round. |
| A3 · Blowtorch | A2 succeeds on `shot` against pre-existing owned scorch. | Replace the refresh with a flare and send base scorch to one exposed unlit foe within 2 m. | Sideways flame and a bark. Lose the original burn even if alone. |
| B1 · Blowdown | Clean Ratchet `vent` completes after shot 10 or 11. | Flare the nearest owned burning foe in a 30° forward cone to 18 m. | Pawl snaps and one tall flame folds. Spend the burn. Late release jams for 48t with no flare. |
| B2 · Hot Exhaust | Clean `vent` completes. | After B1 ignite the nearest other exposed, unlit foe in the same cone for 120t. Works even when B1 found none. | A second, low jet hisses. Aim through the full 6t vent. No effect behind cover. |
| B3 · Pressure Vessel | `anchorChange` engages clamp. Next clean `vent` while still clamped. | Spend the latch to flare up to two additional owned burns in B1's cone, once per attachment. | Three brass valves fall shut. Rip costs 120t to rearm. Losing support clears the latch. |
| X · Steam Lock | Owned scorch `statusTick` while victim is pinned by you or you are clamped. | First qualifying pulse per victim per 120t staggers a light for 18t. | A steam ring whistles. Hold the position or catch the pulse inside a pin. Flare damage never qualifies. |

**Only Tech Rigger (TBD) can buy Dual Stance**, as the first point by minute 5. This gives another run a genuinely different hand rhythm.
All classes still draw, aim, guard, thrust and fire the three solo weapons. A1 adds a stance, never a slot or part permission.
On a fork pin choose the first pinned light in contact order for A1. Both victims still receive their full base pins.
Clear the mark on stance exit, target death or pin expiry. Only a hit on the marked victim spends it. A3 replaces A2 on a pre-lit mark.
Use LMB / RT to shoot, RMB / LT to charge and release thrust, F / RB for grip, R / X for both-hand reload. Tap 4 again for last solo.
Draw in the slower hand's time. A thrust can interrupt reload. Keep seated rounds. A charging or active thrust blocks reload.
B1 is selectable at L2 but needs a Ratchet. Preview that requirement. Use A1 if no core has dropped and switch at the vise.
Flame Lance and Barrier Clamp share [7]. Seed fire **before** clamping via Pilot Jet or Flash Drum, or use B2 after clamping.
Resolve B1 and B3 against the same pre-vent set, then B2 excluding every flared victim. No free vent or automatic release.

### Agile Outrider (TBD) · Gunslinger / Bolt + Survey Barrel / shear (TBD)

Slip across a sightline. Hit the same rivet twice before the plate seats, then choose between staying on glass and drawing the pistol.

| Node | Event and condition | Response at 60 Hz | Tell and price |
| --- | --- | --- | --- |
| A1 · Thumb Cock | Revolver `weakPointHit` arms Slip Step for 60t. | Consume on step to cock during travel. Allow one hip shot from step tick 6 through 11 if the gun is ready. | Hammer clicks halfway across. Step late enough for the cylinder cycle. No ADS, free round or cycle cut. |
| A2 · Last Word | Solo revolver `reloadSeat` seats one charge with more empty chambers. | Arm 36t. First revolver `shot` in that window staggers its first light hit for 18t. | One brass tab rises. Another seat replaces the window. Fire early to leave chambers empty. |
| A3 · High Noon | A1's traveling shot lands a revolver `weakPointHit`. | Refund 120t of the current Slip Step cooldown once per step. | Boot spring snaps back halfway. Miss the six-tick hip window and pay full reset. |
| B1 · Loose Rivet | Two consecutive primary firearm `weakPointHit` volleys on one foe within 90t. | Pop shear once, cracking the plate for 60t and staggering a light for 24t. | Hex head jumps with a sharp ping. Miss, change target or fire into the body to lose the pair. |
| B2 · Survey Line | Fully settled Survey Barrel rifle `weakPointHit` starts B1. | Set this rivet's pairing deadline to 120t instead of 90t. Mark the exact struck point on the visible plate. | Long etched line and a tuning fork note. Spend 24t motionless in ADS. Cover hides the line. |
| B3 · Split Seam | Settled Bolt rifle `weakPointHit` pops B1 after ≥24t still ADS. | Crack for 96t instead of 60t. Keep stagger at 24t. | Plate hangs on a long hinge with a clang. Must remain still to finish from the rifle. |
| X · Cross Draw | `weakPointHit` pops B1 with a different weapon than the opener. | Stagger a light for 36t instead of 24t. | Two alternating pings. Pay the full draw and still make the deadline. |

A1 accepts only a fresh primary request with the same solo revolver. Stub Iron still owns sprint fire. A dodge never seats a cartridge.
A2 replaces or clears on every revolver seat. A batch filling the cylinder never qualifies. Switching or refitting clears A1 and A2 windows.
Use Bolt's 54t press with Survey Barrel's 100 m after 24t settled ADS. A step drops ADS. Inside 30 m draw Rag Grip in 9t to finish instead.

## 5 · Status ledger at 60 Hz

All three display names are **TBD**. The lowercase keys are stable. One record per victim per key. Rust and scorch coexist.
Store source, originating part or signature/node ID, expiry and next pulse. Reapply from the latest contact, replace credit, keep the pending pulse.
Process due pulses through expiry inclusive, then remove, before new attacks. A refresh on that final tick starts a new record.
On death clear the ledger. A pulse cannot crit, penetrate, spread or refresh itself. A specialist spends only its owner's record.

| Key · name TBD | Untrained base | Specialist response | Low-poly read at play size |
| --- | --- | --- | --- |
| `rust` · rust-poison | Rusted Rail-Spike Tip or Rusted Harpoon impales. 4 every 30t for 180t, six pulses = 24. | Heavy B1 cashes up to three unpaid pulses. B3 throws one new deposit sideways. | A jagged orange wedge stays in the wound. Three flat flakes fall on each dry tick and collapse on cash-out. |
| `scorch` · burn | Flame Lance pulse or Flash Drum hit. 3 every 30t for 120t, four pulses = 12. | Tech flare consumes the burn for 9 immediate damage and 18t light stagger, regardless of pulses left. | Black soot collar, rising triangular ember and hiss. A single tall white-hot tongue folds on vent. |
| `shear` · plate crack | Disabled without Agile B1. No passive weapon proc, stack, damage or pulse. | B1's second weak point ejects one rivet. Zero bonus HP damage. Suppress raised guard for 60t, stagger lights 24t. | First hit tilts one hex bolt. Second launches it sideways, leaving a bright open seam. Ping then hollow clack on closure. |

- Rust cash-out = 4 × min(3, 1 + floor((expiry − nextPulse) / 30)), clamped at zero. Read after due pulses, before new applications.
- A flare and cash-out are terminal class damage. Neither emits `statusTick`. Base requests for the same event merge once. A3 Blowtorch consumes even a Flash Drum refresh.
- Shear tracks one candidate per shooter. For each primary volley select the first eligible weak victim in ordered hits. Count once across lanes.
  On a miss or body-only volley clear the candidate. A different weak victim or late hit starts a new pair. Auxiliary actions and thrusts do neither.
  Second shot must have a distinct ID and arrive 1–90t later inclusive (1–120t for B2). Switching alone preserves the pair. Clear on pop or target death.
- While cracked a victim cannot start another pair or raise a guard. At expiry restore permission, never force a guard. No change to armor HP or weak multipliers.
  A heavy can lose guard eligibility but resists stagger. A raised guard still blocks the initiating hits. Aim at an exposed weak point.
- Use shape, direction and rhythm first. Keep flakes below the barb, embers rising and the bolt traveling sideways. No flash over the central aiming gap.

## 6 · Engineering handoff

Read the eight published weapon events as immutable facts. Class input and learned stance are separate from the weapon bus.
The dispatcher supplies a read-only projection of the resolved attack, including misses. It never recasts rays or adds a ninth weapon event.
Use integer ticks, stable IDs and a unique occurrence ordinal within each tick. Null means unavailable. Prefix each node ID with its class.

```ts
type School = 'heavy' | 'tech' | 'agile'
type Slot = 'A1' | 'A2' | 'A3' | 'B1' | 'B2' | 'B3' | 'X'
type Key = 'rust' | 'scorch' | 'shear'
type Kind = 'shot' | 'weakPointHit' | 'thrustContact' | 'pin' | 'vent'
  | 'anchorChange' | 'reloadSeat' | 'statusTick'
type Weapon = 'rifle' | 'revolver' | 'spear'
type ID = number
type Status = Readonly<{ owner: ID, origin: string, expiry: number, nextPulse: number | null }>
type Ledger = Readonly<Partial<Record<Key, Status>>>
type Fact = Readonly<{
  kind: Kind, tick: number, ordinal: number, source: ID, weapon: Weapon | null,
  partIds: readonly string[], shotId: ID | null, victim: ID | null,
  weakPointFlag: boolean, statusSnapshot: Ledger
}>
type Impact = Readonly<{ victim: ID, weak: boolean, light: boolean, before: Ledger }>
type View = Readonly<{
  hits: readonly Impact[], heavy: boolean, dual: boolean, stillADS: number,
  planted: boolean, clamped: boolean, pinOwner: ID | null, stepAge: number | null,
  pulse: Key | null, seated: number, empty: number, ventComplete: boolean
}>
type Needs = {
  A1: readonly [], A2: readonly ['A1'], A3: readonly ['A2'],
  B1: readonly [], B2: readonly ['B1'], B3: readonly ['B2'], X: readonly ['A1','B1']
}
type SkillNode<S extends School, N extends Slot> = Readonly<{
  id: `${S}.${N}`, cost: 1, level: N extends 'A3' | 'B3' ? 7 : 2,
  requires: Needs[N], on: readonly [Kind, ...Kind[]],
  excludes: N extends 'A3' ? readonly ['B3'] : N extends 'B3' ? readonly ['A3'] : readonly [],
  tell: string, costText: string
}>
type Tree<S extends School> = Readonly<{
  school: S, signature: Readonly<{
    action: 'signature', cooldown: { heavy: 300, tech: 360, agile: 240 }[S]
  }>,
  nodes: { readonly [N in Slot]: SkillNode<S, N> }
}>
type WindowState = Readonly<{
  target: ID | null, until: number, attack: ID | null, weapon: Weapon | null
}>
type Recipe = `${School}.${Slot}`
type SkillRequest<R extends Recipe> = Readonly<{ recipe: R, ordinal: number }>
type Listener<R extends Recipe> = (
  event: Fact, view: View, state: WindowState | null
) => SkillRequest<R> | null
type Hooks<S extends School> = { readonly [N in Slot]: Listener<`${S}.${N}`> }
export type Subscribe = <S extends School>(tree: Tree<S>, hooks: Hooks<S>) => () => void
```

Register once on class selection. Unsubscribe before restoring or replacing a player. Dispatch only learned slots.
Use both the opening and consuming events below. Every unlisted subscription is the single event named in its row.

| Class | Nodes needing more than one event |
| --- | --- |
| Heavy | A2 listens to `pin` and `thrustContact`. B2 takes `shot` and `anchorChange`. X takes `statusTick`, `thrustContact` and `shot`. |
| Tech | B3 takes `anchorChange` and `vent`. A1 permission is derived at allocation. Its marker listens to `pin`. |
| Agile | A2 takes `reloadSeat` and `shot`. B1 takes `shot` and `weakPointHit`. Step input consumes A1 outside the bus. |

1. Freeze definitions and nested arrays. Validate ID, prerequisites, exclusions, level, budget and event list against §4 at load.
   Bind a listener to its own literal recipe. A request nominates only that fixed rule for this occurrence. No callbacks, amounts, writable entities or event emitter.
2. Project eligible hits in trace order with pre-application ledgers. `shot` sees the whole volley, including an empty hit list.
   Use `shot` to clear a failed pair, `weakPointHit` for its chosen victim to start or pop. Use the successful vent **completion** tick for B1–B3.
   Read clamp/plant release from `anchorChange` to clear dependent state. Mark pin and step validity from actual simulation clocks.
3. Deduplicate on (source, tick, ordinal, node). Additionally gate attack rewards by (source, weapon, attack ID, node).
   Give thrusts an attack ID. Never collapse distinct pulse or seat occurrences with null shot IDs. Discard tick-local keys after dispatch.
4. Resolve left attack batch before right. Within a batch read old windows, compute rewards, then replace windows.
   Resolve direct damage → eligible responses → merged status writes → tells. A qualifying new pin can feed a simultaneous dual shot.
   Compute shared predicates once. A3 reads A2 success and B3 reads B1 success where specified. No dependency requires another dispatch.
5. The engine checks source, learned node, event kind, occurrence, target, range, line of sight and clocks again. Reject forged or duplicate requests.
   Execute only the table recipe. Cap one Crossbar sweep at two bystanders, vent at three flares and one new burn, and spread at one neighbor.
   Use the same exposed-hostile and stable-order rules as signatures. Recheck life before writing. No effect can publish another hit.
6. Store one window per source/node plus Tech X's per-victim deadline. Keep stance permission derived from allocation.
   The input resolver consumes A1 step permission and signature cooldowns. The weapon resolver adds only the listed positive recovery debt.
   Class code cannot write mounts, trace plans, trigger modes, shot deadlines, ammo, heat, fuel, anchors, satchel or overlay time.
7. Snapshot windows, per-victim locks, milestones, stance, active step and timers with simulation state. No wall clock or random rolls.
   Clear all skill windows on confirmed respec. Keep per-victim cooldowns to prevent free resets.
   Use a temporary ledger and class state in Test. Discard both on exit, including a test rip, preview or cooldown refund.

## 7 · Six worked routes

Read each row cumulatively. Unlisted sockets keep their starters. These are reproducible yard kits, not guaranteed campaign drops.
At minute 5 use **Bolt / Welded Pipe / Box Mag / Tubular Stock / Tube Sight / Whistle Cap / Rusted Harpoon**,
**Gate Six / Stub Iron / Rag Grip** and **Track Haft / Rusted Rail-Spike Tip**. Refit starter rings from the roll after the hook lesson.
Each minute-15 route spends four points. Fit bolted changes at a vise, no more than two carried at once. Load new feeds and cylinders before firing.

| Fantasy | Minute 5 · one point | Minute 15 · four points and changes from starter | Minute 25 |
| --- | --- | --- | --- |
| Heavy · “Unga Bunga” | A1. Heel Drop, hold 24t, release. Contact at +8, ready +46. Catch a bystander. | A1 A2 B1 X. Fit Piston Haft and Breaker Wedge. Harpoon first for rust. Break guard on a different light, chain into a crowd. Heavy ready +68. | A3 for a second bystander. |
| Heavy · slow auto | B1. Harpoon, then hit the weak point with Bolt to crunch rust. | A1 B1 B2 X. Fit Pile Driver and Spade Stock. Impale, plant, hold through shots 0/40/80. Pull down through each kick. | B3 to seed the next line. |
| Tech · dual | A1. Draw both in 12t. Heavy contact at +8, fire Gate Six on that tick. | A1 A2 B1 X. Fit Dock Haft, Stove Fork and Ripcord Grip. Pin two at +6, light the marked one, retreat 0.9 m. First pulse at +36 fits the pin. | A3 to flare a pre-lit pin. |
| Tech · heavy spray | A1. Pilot Jet, pin, shoot, then holster both. Save a Ratchet for the vise. | A1 B1 B2 X. Fit Ratchet Core, Drum Feed and Barrier Clamp. Pre-light, anchor, fire 0…27, release at 28, vent completes 34. Swap clamp for Flame Lance to sweep on foot. | B3 for three clamped flares. |
| Agile · Gunslinger | A1. Gate Six weak hit at 0, step at 15, hip fire at 21. | A1 A2 B1 X. Fit Ticket Punch. Seat one in 24t, interrupt reload, step between two hits inside hip range. Finish a rifle mark with a fast draw. | A3 to earn the next step. |
| Agile · long gun | B1. Press Bolt at 0 and 54 on the same weak plate. | A1 B1 B2 X. Fit Survey Barrel and Spade Stock. Settle 24t, hit at 100 m, stay planted for shot two. At close range draw Gate Six to pop instead. | B3 for a 96t opening. |

## 8 · Build order and proof

| Window | Scope | Exit check |
| --- | --- | --- |
| Days 1–5 · Slice 1 | Three signatures, one A1 each, Dual toggle, starter parts, one vise and two light targets. | Escape three ways. Show butt sweep, same-tick pin/shot and traveling pistol shot with real inputs. |
| Days 6–14 | Add B1s, status ledger, second tiers, X, all campaign hardware and bench redistribution. | Run all six minute-15 kits. Refit and pivot without a free reset. |
| Days 15–21 | Both capstones per class, milestones, four routes, checkpoint and Test isolation. | Finish each route with six points and a reachable vise. |
| Days 22–28 | Freeze rules. Tune feedback, crowd bounds, pad glyphs and readable timing. | Repeat the muted swap take and regress every class at both aspects. |

### Vitest · future gameplay assertions

- [ ] Enumerate all 3,968 tuples for every class untrained. Compare weapon plans byte for byte. Reject bad IDs, prerequisites, double caps and point seven.
- [ ] Hold signature through cooldown, expect one acceptance. Repress at N−1/N. Reject during a 120t rip. Verify Test and death restore the correct clocks.
- [ ] Two fork hits plus two eligible bystanders yield one A1 response. Wall, guard and direct victims excluded. Piston + Wedge + A1 + A3 ready at +80.
- [ ] Rust at 0, refresh at 29, pulse at 30. Unrefreshed cash at 151 pays 4. Scorch at 0 coexists and totals 12 by 120. No pulse from a flare.
- [ ] Dual pin and shot together ignite once. Pin+36 cannot ignite. Vent at 34 flares once per victim. Shot 12 jams 48t, zero B1 requests.
- [ ] Compare shear at 90/91 and 120/121. Five lanes cannot pair. Miss clears. Cross draw yields 36t stagger. Guard allowed at pop+60 or +96.
- [ ] Replay duplicated occurrences, canceled seats and restore mid-step. Identical logs at 30/60/120 render FPS. No extra shots, status recursion or ammo drift.

### Playwright · future running game

- [ ] Drive C and Y during the hammer sequence and after pickup. Verify the same escape move, no spent round, no hostile neutral and no stuck held action.
- [ ] At 1280×720 and 1024×768, drive the six rows with keyboard/mouse and scripted pad. Inspect model, tell, action deadlines and console errors.
- [ ] Tap 4 / D-pad left before and after A1. Charge left, fire right, interrupt reload after one seat, toggle back. Confirm dual cannot ADS or guard.
- [ ] At a dock preview a refund, cancel, confirm, test, then force undock. Compare live rounds, jam, fuel, milestones and cooldowns before/after.
- [ ] Mute and desaturate. Four of five newcomers should distinguish falling flakes, rising fire and a sideways rivet, then reproduce one payoff without a popup.

**Decision record · 2027-01-01.** Owner approved all three class trees, `C` / Gamepad `Y` signature actions, Tech-only Minute-5 Dual Stance, `shear` two-hit rivet pop, 6 milestone points, and free town-vise respec. Note: Agile Outrider's bridge node **Cross Draw** is kept as-is for now and flagged as a candidate to revisit/swap later. All display names remain TBD; combat timings await yard playtesting.
