# Adding a range attachment

Call `registerAttachment` once from a module loaded at game startup. This example adds a field muzzle using the existing recoil behavior. The ID is shared by the simulation, both fitting menus and the model factory.

```ts
import { registerAttachment } from './render/weapons';

registerAttachment({
  id: 'long_brake', weapon: 'rifle', socket: 6, name: 'Long Brake',
  origin: 'Pipe', tier: 'C', summary: 'Push back 1 m over 0.2 s',
  stats: { alertRadius: 12, brakeDistance: 1, brakeTicks: 12 },
}, kit => {
  kit.ring(0x80604a, 0, 0, -60, 40, 26, 120, kit.facets);
  return { muzzleTip: kit.anchor('muzzleTip', 0, 0, -120) };
});
```

- Use one-based socket numbers. The registry derives field or bench access and rejects duplicates. The `SocketStats` type lists the available behaviors. A new kind of behavior needs a corresponding simulation implementation.
- Read `kit.tier` for the current visual detail level. `kit.facets` gives the barrel subdivision count. Add details with `kit.enhanced` for 2× and up, `kit.detailed` for 3× and up, and `kit.machined` for 10×. Keep each anchor at the same coordinates across tiers. The catalog’s `tier` field still selects the gameplay grade.
- The drawing kit takes millimetres. Forward is negative Z. Rifle barrels supply a `frontCollar` for the muzzle. Revolver barrels and rifle muzzles supply a `muzzleTip`. A telescoping spear handle can return a moving `tipCarrier` at local identity.
- For a headless catalog, use `registerPart` and `registerPartModel` separately with the same ID. Keep runtime state on the weapon or the individual part. New feeds and cylinders start empty. Use positive clock durations, including the reload pose divisor on a feed with manual reload disabled.
- Use `createPartRegistry()` for isolated tests. Register runtime parts before equipping them and unregister test parts after disposing their assemblies. See [the runtime fitting proof](../tests/unit/extensibility.test.ts).

## Range checks

The default route shows Demo Basin. Use `?dev=1` or `?dev=true` to enable the Admin Menu, then press **F9** or **Backquote** to teleport. Setting `VITE_DEV_SPACES=1` or `VITE_DEV_SPACES=true` when starting Vite or building enables the same tools. The range and annex load on first entry.

Open `?dev=1&space=range` to jump directly to the firing line. Append `&detail=2x`, `&detail=3x` or `&detail=10x` (default). Use `&detail=1x` for the lightweight geometry with current lighting and sight fixes. In the browser console, `window.__RANGE_DEBUG__.setDetailTier('3x')` keeps your current loadout. Use `setInspection(true)` on the same object for a side view and `setInspection(false)` to return. A number between 0 and 1 blends between these poses for smooth inspection in a recording.

During inspection, the center reticle and prompts clear the receiver while the loadout and ammo remain visible. Calling `setDualWield(true)` shows the one-handed grip. Use `setDualWield(false)` to restore the normal pose.

Let the player stand idle for 7.4 seconds or call `window.__RANGE_DEBUG__.triggerIdleFlourish()` at the hip. Check `getSnapshot().idle` for the current phase, weight and grip offsets. The rifle cants, the revolver cylinder rolls and the spear lifts around the rear hand. Gameplay commands interrupt the 1.4 s gesture immediately, with a 120 ms blend back. Reduced shake disables gestures and breathing.

Run `npm run build`, then `npm run compare:range` for matching hardware Chrome captures and camera pans in `test-results/poly-compare/`. Append `-- --screens-only 10x` or `-- --metrics-only 2x 3x 10x` to narrow a run. Set `RANGE_CAPTURE_HEIGHT=1080` or `1440` for a separate output folder. An explicit `1x` writes `runtime-1x-*`, preserving the original `1x-*` archive.

The enhanced tiers target 9–13k, 15–22k and 45–65k triangles for a starter weapon and its visible hands. Fitted parts can change the total. Counts are measured from the assembled geometry, including each instance in a batch. The comparison runner also records all 43 attachments and saves one-handed grip checks for each starter and each spear shaft in `solo/`.

The 10× capture also records carry, heft, guard, charge, contact and recovery for all four shafts in both grips. These stills use a controlled clock. Frame timing always uses a separate page on Chrome’s own clock. A complete 720p comparison builds an offline `index.html` under the comparison folder. Use `node scripts/range-gallery.mjs` to refresh it after updating a tier, the inspection movie or the Foley audit.

The four authored WebP files in `assets/authored/range/` are ready for the build. Rebuild them from the repository root with `node scripts/range-materials/generate.mjs` after changing the surface recipes or vector marks. The atlas coordinates in `src/render/materials/textures.ts` include gutter space for mipmaps.

`getRenderMetrics()` reports the last submission and up to 180 delivered frame intervals. Scene triangles count each visible instance once, including the active weapon and hands. Submitted triangles and draw calls include repeat passes, culling and shadows. When both the yard and hands are still, the compositor can present the cached scene and dust in two draws. Breathing and flourishes require a fresh scene. The comparison script forces a complete firing-line frame for geometry and draw counts, then warms up for two seconds and measures three three-second pans. It computes p95 from all intervals, including long frames.

On a hardware GPU, the range starts at native resolution. Above 720p, sustained slow frames can reduce the internal resolution during motion. Standing still resolves the full frame again. CPU rasterizers start at a lower moving resolution and refine up to 720p when the camera and hands settle. The canvas, HUD, geometry and textures stay unchanged. Check `renderWidth` and `renderHeight` for the actual pass size. To compare native performance, use `?dev=1&space=range&detail=10x&resolution=native` or add `--native` to the comparison script.

Use Q to change field parts and E near the vise to change cores. Tabs select which weapon to edit. Number keys cycle the selected weapon’s sockets while the menu is open. Close the menu to draw with 1, 2 or 3.

Walk over the brass clusters for reserve ammo, or move near them with the magnet drawn. T restores the ammo and the cans. Face the striped rail just right of the line to clamp with F. Tap again to start the two-second release.

The flagged left can represents a target winding up an attack. Aim Ticket Punch to interrupt it. The shield on the right can blocks ordinary spear thrusts. Charge Breaker Wedge for a heavy guard break. Aim level above the cans with Sawblade and Choke Cone to see the delayed split on the backstop.
