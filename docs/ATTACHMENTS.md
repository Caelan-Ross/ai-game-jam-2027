# Adding a range attachment

Call `registerAttachment` once from a module loaded at game startup. This example adds a field muzzle using the existing recoil behavior. The ID is shared by the simulation, both fitting menus and the model factory.

```ts
import { registerAttachment } from './render/weapons';

registerAttachment({
  id: 'long_brake', weapon: 'rifle', socket: 6, name: 'Long Brake',
  origin: 'Pipe', tier: 'C', summary: 'Push back 1 m over 0.2 s',
  stats: { alertRadius: 12, brakeDistance: 1, brakeTicks: 12 },
}, kit => {
  kit.ring(0x80604a, 0, 0, -60, 40, 26, 120);
  return { muzzleTip: kit.anchor('muzzleTip', 0, 0, -120) };
});
```

- Use one-based socket numbers. The registry derives field or bench access and rejects duplicates. The `SocketStats` type lists the available behaviors. A new kind of behavior needs a corresponding simulation implementation.
- The drawing kit takes millimetres. Forward is negative Z. Rifle barrels supply a `frontCollar` for the muzzle. Revolver barrels and rifle muzzles supply a `muzzleTip`. A telescoping spear handle can return a moving `tipCarrier` at local identity.
- For a headless catalog, use `registerPart` and `registerPartModel` separately with the same ID. Keep runtime state on the weapon or the individual part. New feeds and cylinders start empty. Use positive clock durations, including the reload pose divisor on a feed with manual reload disabled.
- Use `createPartRegistry()` for isolated tests. Register runtime parts before equipping them and unregister test parts after disposing their assemblies. See [the runtime fitting proof](../tests/unit/extensibility.test.ts).

## Range checks

Use Q to change field parts and E near the vise to change cores. Tabs select which weapon to edit. Number keys cycle the selected weapon’s sockets while the menu is open. Close the menu to draw with 1, 2 or 3.

Walk over the brass clusters for reserve ammo, or move near them with the magnet drawn. T restores the ammo and the cans. Face the striped rail just right of the line to clamp with F. Tap again to start the two-second release.

The flagged left can represents a target winding up an attack. Aim Ticket Punch to interrupt it. The shield on the right can blocks ordinary spear thrusts. Charge Breaker Wedge for a heavy guard break. Aim level above the cans with Sawblade and Choke Cone to see the delayed split on the backstop.
