import { MathUtils } from 'three';
import { PALETTE as P } from '../../lowPolyFactory';
import type { PartRegistrar } from '../types';

// Cross-section is baked into the mesh, so off-axis tip anchors need the same scale.
export const SPEAR_CROSS_SECTION = 1.45;
export const spearExtension = (progress: number) => MathUtils.smoothstep(progress, 0, 1);

export function registerSpearParts(part: PartRegistrar) {
  part(1, 'track_haft', 'Salvage', k => {
    k.pipe(P.wood, 0, 0, -134, 44, 1712, 8);
    k.box(P.steel, -32, 17, -135, 24, 45, 1650);
    for (const z of [100, 160, 220, -650, -710, -770]) k.pipe(P.tape, 0, 0, z, 57, 54, 8);
    k.box(P.tape, -53, 12, -651, 7, 66, 27, [0.14, 0, -0.33]);
    for (let i = 0; i < 5; i++) k.box(P.ivory, -23, 41, -185 - 26 * i, 39, 6, 6, [0, 0.26, 0]);
    k.box(P.oldOxide, -24, 45, -271, 48, 7, 9, [0, -0.4, 0]);
    k.pipe(P.steel, 0, 0, -947, 54, 81, 8);
  });

  part(1, 'piston_haft', 'Rail', k => {
    k.pipe(P.darkSteel, 0, 0, 154, 51, 1136, 8);
    k.pipe(P.wornEdge, 0, 0, -697, 39, 581);
    k.pipe(P.rail, 0, 0, -424, 67, 423, 8);
    for (const z of [-234, -600, -923]) k.pipe(P.steel, 0, 0, z, 74, 38, 8);
    k.pipe(P.rail, 0, 0, -963, 63, 54, 8);
    for (const s of [-1, 1]) k.pipe(P.darkSteel, 51 * s, 0, -760, 15, 320, 6);
    k.box(P.wornEdge, 0, 67, -350, 19, 7, 104);
  });

  part(1, 'slide_pole', 'Pipe', k => {
    const sleeve = k.moving('telescoping-section', 0, 0, 0);
    sleeve.pipe(P.wornEdge, 0, 0, -607, 29, 764);
    sleeve.pipe(P.steel, 0, 0, -1019, 57, 62, 8);
    for (let i = 0; i < 3; i++) {
      const z = 722 - i * 571;
      const radius = 63 - 13 * i;
      const segment = i === 2 ? sleeve : k;
      segment.pipe(i === 1 ? P.steel : P.darkSteel, 0, 0, z - 285, radius, 570);
      segment.pipe(P.pipe, 0, 0, z - 549, radius + 8, 44);
      segment.pipe(P.wornEdge, 0, 0, z - 501, radius + 3, 12);
    }
    return { tipCarrier: sleeve.root, hooks: { update(w) {
      const extra = w.thrust?.heavy ? w.effectiveRange - w.plans.spear.range : 0;
      sleeve.root.position.z = -extra * 0.35 * spearExtension(w.thrust?.progress ?? 0);
    } } };
  });

  part(1, 'dock_haft', 'Salvage', k => {
    k.pipe(P.steel, 0, 0, -390, 37, 1200, 8);
    k.pipe(P.wood, 0, 0, -41, 56, 501, 8);
    k.pipe(P.oil, 0, 0, 465, 73, 510, 8);
    for (let i = 0; i < 10; i++) {
      const a = i * Math.PI / 5;
      k.ring(i % 2 ? P.oldOxide : P.steel, -74 * Math.sin(a), 74 * Math.cos(a),
        303 + 32 * i, 37, 22, 19, 8, [Math.PI / 2, a, 0]);
    }
    for (const z of [-270, 193, 686]) k.pipe(P.tape, 0, 0, z, z > 200 ? 79 : 60, 36, 8);
  });

  part(2, 'rusted_spike', 'Salvage', k => {
    k.forging(P.oldOxide, 0, 0, -31, 142, 135, 62, 21);
    k.box(P.wornEdge, -21, 63, -36, 71, 14, 44, [0.09, 0, -0.09]);
    k.pipe(P.oldOxide, 0, 0, -154, 70, 192, 6, 49);
    k.rod(P.rust, [0, 0, -242], [-54, 41, -486], 51, 0);
    k.pipe(P.rust, 0, 0, -99, 69, 22, 6);
    k.box(P.oldOxide, -51, 18, -129, 24, 22, 40, [0.4, 0, 0.6]);
    return { muzzleTip: k.anchor('point', -54 * SPEAR_CROSS_SECTION, 41 * SPEAR_CROSS_SECTION, -486) };
  });

  part(2, 'stove_fork', 'Flame', k => {
    k.box(P.oil, 0, 0, -41, 355, 81, 82);
    for (const s of [-1, 1]) {
      k.pipe(P.darkSteel, s * 148, 0, -211, 37, 361, 6);
      k.pipe(P.oil, s * 148, 0, -445, 38, 115, 6, 0);
      k.pipe(P.flame, s * 148, 0, -109, 41, 39, 8);
      for (const z of [-148, -171]) k.pipe(0xb26942, s * 148, 0, z, 40, 17, 8);
    }
    return { muzzleTip: k.anchor('between-tines', 0, 0, -502.5) };
  });

  part(2, 'crook_barb', 'Pipe', k => {
    k.pipe(P.steel, 0, 0, -166, 54, 332, 8);
    k.box(P.pipe, 0, 49, -165, 67, 21, 321);
    k.box(P.oldOxide, -20, 60, -225, 27, 7, 33, [0, 0.34, 0]);
    k.rod(P.pipe, [0, 4, -312], [0, -86, -428], 57, 42, 8);
    k.rod(P.darkSteel, [0, -81, -423], [0, -190, -364], 43, 36, 8);
    k.rod(P.wornEdge, [0, -187, -365], [0, -168, -202], 37, 0);
    return { muzzleTip: k.anchor('hook', 0, -86 * SPEAR_CROSS_SECTION, -428) };
  });

  part(2, 'breaker_wedge', 'Rail', k => {
    k.pipe(P.darkSteel, 0, 0, -101, 64, 202, 8);
    k.forging(P.steel, 0, 0, -225, 247, 164, 156, 19);
    for (const s of [-1, 1]) {
      k.box(P.rail, 0, s * 55, -333, 267 + s, 65, 131, [-s * 0.47, 0, 0]);
      for (const x of [-83, 83]) k.pipe(P.wornEdge, x, s * 49, -141, 19, 27, 6);
    }
    k.box(P.wornEdge, 0, 0, -391, 263, 49, 26);
    return { muzzleTip: k.anchor('edge', 0, 0, -404) };
  });
}
