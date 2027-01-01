import * as T from 'three';
import { PALETTE as P, createSawbladeStencilTexture, surface } from '../../lowPolyFactory';
import type { ScrapKit } from '../frames';
import type { PartRegistrar } from '../types';

const copper = 0xb26942;
const quarter = Math.PI / 2;
const sides = [-1, 1];

function receiver(k: ScrapKit, color: number) {
  k.box(P.oil, 0, 24, 0, 124, 48, 402);
  k.box(color, 0, 31, 19, 144, 30, 300);
  k.forging(P.steel, -86, 7, 35, 38, 73, 243, 7);
  for (const z of [-56, 121]) k.rod(P.wornEdge, [-104, 7, z], [-115, 7, z], 11);
}

// Every bore finishes with the same 40 mm straight boss, diameter 50 mm.
function collar(k: ScrapKit, length: number) {
  k.pipe(P.oil, 0, 0, 56 - length, 49, 32, 12, 25);
  k.pipe(P.wornEdge, 0, 0, 20 - length, 25, 40);
  return { frontCollar: k.anchor('frontCollar', 0, 0, -length) };
}

function muzzle(k: ScrapKit, length: number) {
  k.pipe(P.steel, 0, 0, -14, 25, 28, 12, 51);
  return { muzzleTip: k.anchor('muzzleTip', 0, 0, -length) };
}

function kinStencil() {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.fillStyle = '#302824';
  ctx.fillRect(0, 0, 256, 128);
  ctx.fillStyle = '#d7ceb4';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 34px monospace';
  ctx.fillText('NEXT OF KIN', 128, 64);
  const texture = new T.CanvasTexture(canvas);
  texture.colorSpace = T.SRGBColorSpace;
  return texture;
}

export function registerRifleParts(part: PartRegistrar) {
  part(1, 'bolt', 'Pipe', k => {
    receiver(k, P.pipe);
    k.pipe(P.wornEdge, -108, 13, 22, 26, 262);
    k.pipe(P.pipe, -108, 13, -81, 32, 32, 8);
    const lever = k.moving('elbow', -112, 13, 78);
    lever.box(P.steel, -61, 0, 0, 146, 30, 35);
    lever.rod(P.wornEdge, [-121, 0, 0], [-146, 58, 0], 19);
    lever.pipe(P.oil, -146, 58, 22, 34, 133, 8);
    for (let i = 0; i < 3; i++) lever.pipe(P.tape, -146, 58, i * 33, 36, 29, 8);
    lever.box(P.tape, -183, 49, 58, 6, 38, 17, [0, 0, -0.35]);
    lever.pipe(P.oldOxide, -146, 58, 93, 22, 10, 6);
    return { hooks: { update(w) {
      const t = 1 - w.cycleTicks / w.plans.rifle.cycleTicks;
      const ease = T.MathUtils.smoothstep;
      lever.root.rotation.z = -0.89 * (ease(t, 0.07, 0.2) - ease(t, 0.78, 0.87));
      lever.root.position.z = 0.078 + 0.183 * (ease(t, 0.2, 0.39) - ease(t, 0.53, 0.77));
    } } };
  });

  part(1, 'ratchet', 'Flame', k => {
    receiver(k, P.flame);
    k.box(P.flame, -126, 24, -21, 71, 48, 47);
    k.pipe(P.steel, -172, 16, 31, 30, 132, 8);
    const wheel = k.moving('ratchet-wheel', -192, 16, 95);
    wheel.pipe(P.oil, 0, 0, 0, 87, 62, 8);
    wheel.pipe(P.flame, 0, 0, 35, 78, 22, 8);
    wheel.pipe(P.wornEdge, 0, 0, 56, 34, 29, 6);
    for (let i = 0; i < 10; i++) {
      const a = i * Math.PI / 5;
      wheel.box(P.wornEdge, -89 * Math.sin(a), 89 * Math.cos(a), 0, 32, 39, 51, [0, 0, a]);
    }
    k.box(copper, -120, 96, 85, 24, 75, 30, [0, 0, -0.58]);
    // Only the copper pawl uses the plain atlas cell on this assembly.
    const pixels = new Uint8Array(4*2*4);
    pixels.fill(255, 4, 8);
    const pawl = new T.DataTexture(pixels, 4, 2);
    pawl.needsUpdate = true;
    k.material.emissiveMap = pawl;
    let heat = 0, angle = 0, time = 0;
    return { hooks: { update(w, dt) {
      time += dt;
      if (!w.jamTicks) {
        angle += Math.max(0, w.heat - heat) * Math.PI / 5;
        wheel.root.rotation.z = angle + (w.cycleTicks ? 0.09 * w.cycleTicks : 0);
      }
      heat = w.heat;
      wheel.root.rotation.y = w.jamTicks ? 0.23 + Math.sin(time * 91) * 0.06 : 0;
      wheel.root.position.x = -0.192 + (w.jamTicks ? Math.sin(time * 137) * 0.009 : 0);
      wheel.root.position.z = 0.095 + 0.046 * Math.sin(w.ventTicks * Math.PI / 6);
      k.material.emissive.setHex(w.jamTicks ? P.danger : P.flame);
      k.material.emissiveIntensity = w.ventTicks ? w.ventTicks / 3 : w.warning || w.jamTicks ? 2 : 0;
    } } };
  });

  part(1, 'pile_driver', 'Rail', k => {
    receiver(k, P.rail);
    k.box(P.steel, -138, 10, -40, 93, 71, 157);
    k.pipe(P.oil, -202, 17, -31, 61, 260, 8);
    k.box(P.rail, -202, 94, -123, 24, 80, 100, [-0.18, 0, 0]);
    k.pipe(P.rail, -202, 17, 74, 66, 35, 8);
    const ram = k.moving('cheek-piston', -202, 17, 99);
    ram.pipe(P.wornEdge, 0, 0, 0, 45, 208);
    ram.pipe(P.darkSteel, 0, 0, 111, 74, 56, 8);
    ram.pipe(P.rail, 0, 0, 142, 57, 12, 8);
    ram.pipe(P.steel, 0, 0, 157, 29, 26, 6);
    return { hooks: { update(w) {
      const t = 1 - Math.min(1, w.cycleTicks / w.plans.rifle.cycleTicks);
      const pressure = 1 - T.MathUtils.smoothstep(t, 0.23, 0.95);
      const lock = 0.013 * T.MathUtils.smoothstep(t, 0.91, 0.97);
      ram.root.position.z = 0.099 + 0.167 * pressure + (t < 0.94 ? 0.013 : 0.013 - lock);
    } } };
  });

  part(2, 'welded_pipe', 'Pipe', k => {
    k.pipe(P.steel, 0, 0, -259, 61, 518);
    for (const z of [-93, -367]) {
      k.pipe(P.oldOxide, 0, 0, z, 68, 48);
      k.pipe(P.wornEdge, 0, 0, z, 71, 23, 12, 71, [-quarter + 0.12, 0, 0.08]);
      k.box(P.oil, -34, 57, z, 29, 23, 37, [0, 0, 0.37]);
    }
    k.pipe(P.pipe, 0, 0, -484, 65, 28);
    for (let i = 0; i < 3; i++) k.box(P.oldOxide, -25 + 6 * i, 60 + i, -477 + i * 1.5, 5, 7, 18 - i * 4);
    return collar(k, 590);
  });

  part(2, 'split_chute', 'Flame', k => {
    // Flatten the fan across the bore. Its side rails stop before the neck.
    k.pipe(P.darkSteel, 0, 0, -244, 51, 488);
    for (const side of sides) {
      k.box(P.flame, side * 67, 0, -195, 100, 85 + side, 358, [0, -side * 0.28, 0]);
      k.box(P.steel, side * 118, 0, -198, 21, 97, 347, [0, -side * 0.28, 0]);
      k.rod(P.oil, [side * 155, 0, -355], [side * 27, 0, -465], 32, 26, 8);
      k.box(P.oldOxide, side * 98, 0, -365, 145, 94, 50);
      for (let i = 0; i < 3; i++) {
        k.box(P.oil, side * (63 + i * 11), 43, -215 - i * 41, 74, 6, 14, [0, -side * 0.28, 0]);
      }
    }
    return collar(k, 560);
  });

  part(2, 'survey_barrel', 'Rail', k => {
    k.pipe(P.darkSteel, 0, 0, -424, 43, 848);
    for (const s of sides) k.box(P.steel, 39 * s, 24, -413, 21, 42, 821);
    for (const z of [-65, -760]) k.pipe(P.rail, 0, 0, z, 61, 36);
    for (const s of sides) k.box(P.rail, 25 * s, 85, -610, 10, 102, 12);
    for (let i = 0; i < 4; i++) k.box(P.rail, 0, 60 + i * 23, -610, 48, 7, 10);
    return collar(k, 920);
  });

  part(3, 'box_mag', 'Salvage', k => {
    k.forging(P.oil, 0, -28, 0, 123, 56, 157, 10);
    k.box(P.steel, 0, -143, 13, 106, 201, 134, [-0.13, 0, 0]);
    k.box(P.oldOxide, 0, -241, 26, 118, 30, 149, [-0.13, 0, 0]);
    k.box(P.darkSteel, -52, -156, -22, 9, 124, 19, [-0.1, 0, 0.05]);
    for (let i = 0; i < 4; i++) k.box(P.ivory, -55, -111, 4 + i * 13, 4, 36, 4, [-0.2, 0, 0]);
    k.box(P.wornEdge, -56, -117, 44, 5, 5, 39, [-0.27, 0, 0]);
    return { hooks: { update(w) {
      k.root.position.y = -0.16 * Math.sin(Math.PI * w.reloadTicks / w.plans.rifle.reloadTicks);
    } } };
  });

  part(3, 'magnet_mag', 'Pipe', k => {
    const vertical: [number, number, number] = [quarter, 0, 0];
    k.ring(P.darkSteel, 0, -42, 0, 70, 43, 84, 8, vertical);
    for (const s of sides) k.box(P.steel, s * 63, -113, 0, 21, 100, 55);
    k.ring(P.oil, 0, -166, 0, 92, 48, 28, 16, vertical);
    k.ring(P.pipe, 0, -200, 0, 99, 48, 40, 16, vertical);
    k.ring(P.wornEdge, 0, -224, 0, 86, 48, 8, 16, vertical);
  });

  part(3, 'drum_feed', 'Rail', k => {
    k.box(P.darkSteel, 0, -39, 0, 109, 78, 106);
    k.pipe(P.rail, 0, -159, 0, 124, 145, 8);
    for (let i = 0; i < 12; i++) {
      const a = i * Math.PI / 6;
      k.box(P.steel, -120 * Math.sin(a), -159 + 120 * Math.cos(a), 0, 15, 20, 155, [0, 0, a]);
    }
    k.pipe(P.oil, 0, -159, 79, 90, 20, 8);
    const key = k.moving('winding-key', 0, -159, 102);
    key.pipe(P.wornEdge, 0, 0, 0, 25, 32, 6);
    for (const s of sides) key.ring(P.wornEdge, 35 * s, 0, 14, 23, 13, 14, 8);
    return { hooks: { update(w) {
      key.root.rotation.z = w.reloadTicks * Math.PI / 15;
    } } };
  });

  part(4, 'tubular_stock', 'Pipe', k => {
    for (const s of sides) k.pipe(P.steel, s * 54, -17, 189, 29, 374, 8);
    k.forging(P.pipe, 0, 4, 36, 174, 112, 72, 17);
    k.forging(P.wood, 0, 17, 161, 139, 68, 184, 13);
    k.box(P.oil, 0, -36, 395, 155, 180, 43);
    k.box(P.tape, 0, -49, 95, 168, 72, 68);
    k.box(P.tape, -92, -84, 109, 31, 6, 32, [0, -0.21, 0.54]);
    for (let i = 0; i < 5; i++) k.box(P.wood, -85, -71 + i * 11, 99, 5, 4, 32, [0.28, 0, 0]);
  });

  part(4, 'spade_stock', 'Rail', k => {
    k.forging(P.steel, 0, 0, 172, 117, 97, 344, 13);
    k.box(P.rail, -64, -29, 171, 33, 54, 333);
    for (let i = 0; i < 6; i++) k.box(P.ivory, -82, -29, 65 + i * 33, 4, 53, 13, [-0.3, 0, 0]);
    k.rod(P.wornEdge, [-85, -32, 315], [79, -32, 315], 33);
    const foot = k.moving('hinged-spade', 0, -32, 315);
    foot.box(P.darkSteel, 0, -49, -118, 84, 44, 255);
    foot.box(P.rail, 0, -75, -245, 179, 95, 32);
    return { hooks: { update(w) { foot.root.rotation.x = w.planted ? -1.35 : 0; } } };
  });

  part(4, 'spring_sling', 'Salvage', k => {
    k.forging(P.wood, 0, -13, 171, 114, 129, 342, 14);
    k.pipe(P.oil, -76, 7, 139, 25, 274, 8);
    for (let i = 0; i < 8; i++) {
      k.ring(P.wornEdge, -76, 7, 30 + 30 * i, 42, 27, 12, 8, [0.17, 0, 0]);
    }
    k.box(P.tape, -27, -113, 213, 62, 160, 14, [-0.3, 0, -0.15]);
    for (let i = 0; i < 4; i++) k.box(P.tape, -58 + i * 14, -200, 239, 10, 35 + i * 12, 11);
  });

  registerSights(part);
  registerMuzzles(part);
  registerTools(part);
}

function registerSights(part: PartRegistrar) {
  part(5, 'tube_sight', 'Pipe', k => {
    k.box(P.oil, 0, 14, 0, 83, 28, 175);
    // Stepped bores, open end to end. The front post ends on the optical axis.
    k.ring(P.steel, 0, 99, 0, 90, 80, 160, 16);
    k.ring(P.oil, 0, 99, -99, 97, 79, 38, 16);
    k.ring(P.oil, 0, 99, 98, 98, 78, 36, 16);
    k.ring(P.pipe, 0, 99, 121, 94, 79, 10, 16);
    k.ring(P.wornEdge, 0, 99, 128, 84, 78, 4, 16);
    k.rod(P.oil, [0, 184, -14], [0, 211, -14], 29, 29, 8);
    for (const x of [-61, 61]) k.pipe(P.steel, x, 160, 127, 5, 8, 6);
    k.box(P.oil, 0, 50, -95, 5, 66, 8);
    k.box(0xffbf46, 0, 88, -95, 1.6, 22, 3);
    return { adsEyeAnchor: k.anchor('ads-eye', 0, 99, 864), adsFov: 7.32 };
  });

  part(5, 'wire_cage', 'Rail', k => {
    k.box(P.darkSteel, 0, 16, 0, 90, 32, 62);
    for (const s of sides) {
      k.rod(P.wornEdge, [s * 64, 27, 0], [s * 64, 137, 0], 7);
      k.rod(P.steel, [-65, 82 + s * 55, 0], [65, 82 + s * 55, 0], 8);
      k.box(P.rail, s * 78, 119, 0, 32, 41, 12, [0, 0, -s * 0.25]);
      k.pipe(P.oil, s * 64, 107, 10, 10, 13, 6);
    }
    k.box(P.rail, 0, 55, 0, 6, 54, 12);
    return { adsEyeAnchor: k.anchor('ads-eye', 0, 82, 865), adsFov: 34 };
  });

  part(5, 'sawblade_sight', 'Flame', k => {
    k.box(P.oil, 0, 15, 0, 83, 30, 36);
    k.forging(P.steel, 0, 43, 0, 349, 78, 42, 10);
    for (const s of sides) {
      for (let i = 0; i < 4; i++) {
        const h = 38 + i * 8;
        k.rod(P.wornEdge, [s * (27 + i * 40), 74, 0], [s * (42 + i * 40), 74 + h, 0], 21, 0);
      }
      k.pipe(P.flame, s * 163, 43, 23, 9, 12, 6);
    }
    for (const s of sides) k.rod(P.steel, [s*2, 80, 5], [s*31, 113, 5], 6, 11);
    k.stencil(createSawbladeStencilTexture(), 0, 43, 22, 300, 74, surface.saw);
    return { adsEyeAnchor: k.anchor('ads-eye', 0, 89, 868), adsFov: 42 };
  });

  part(5, 'widows_mirror', 'Salvage', k => {
    k.box(P.wood, 0, 14, 0, 85, 28, 43);
    k.rod(P.steel, [0, 17, 0], [-78, 58, -11], 14);
    k.pipe(P.oldOxide, -78, 58, -4, 22, 32, 6);
    const spoon = k.moving('spoon-pivot', -78, 58, -11);
    spoon.pipe(P.darkSteel, -44, 45, 0, 72, 16, 8);
    spoon.pipe(P.wornEdge, -44, 45, 10, 65, 8, 8);
    spoon.rod(P.oil, [-71, 101, 14], [-48, 77, 14], 3);
    spoon.rod(P.oil, [-48, 77, 14], [-65, 39, 14], 3);
    spoon.rod(P.oil, [-48, 77, 14], [-17, 84, 14], 2);
    spoon.stencil(kinStencil(), -44, 34, 18, 113, 35, surface.kin);
    k.box(P.darkSteel, 0, 47, 0, 10, 46, 18);
    k.box(P.pipe, 0, 75, 0, 7, 14, 12);
    return { adsEyeAnchor: k.anchor('ads-eye', 0, 82, 866), adsFov: 38 };
  });
}

function registerMuzzles(part: PartRegistrar) {
  part(6, 'whistle_cap', 'Salvage', k => {
    k.ring(P.steel, 0, 0, -79, 55, 24, 102);
    k.ring(P.oldOxide, 0, 0, -123, 62, 27, 23);
    k.ring(P.wornEdge, 0, 0, -143, 57, 25, 18);
    k.box(P.wornEdge, 0, 60, -93, 40, 44, 44, [0.15, 0, 0]);
    k.box(P.oil, 0, 69, -67, 25, 9, 6);
    return muzzle(k, 152);
  });

  part(6, 'scrap_brake', 'Pipe', k => {
    // Four hoops bridged by staves leave three rows of open gas ports.
    for (let i = 0; i < 4; i++) k.ring(P.pipe, 0, 0, -41 - i * 52, 76, 46, 26);
    for (let i = 0; i < 8; i++) {
      const a = i * Math.PI / 4 + Math.PI / 8;
      k.box(P.pipe, -60 * Math.sin(a), 60 * Math.cos(a), -119, 20, 25, 146, [0, 0, a]);
    }
    k.ring(P.oil, 0, 0, -217, 73, 39, 14);
    return muzzle(k, 224);
  });

  part(6, 'choke_cone', 'Flame', k => {
    k.pipe(copper, 0, 0, -62, 51, 68, 12, 85);
    k.pipe(copper, 0, 0, -137, 85, 82, 12, 30);
    k.ring(P.flame, 0, 0, -96, 89, 79, 16);
    k.ring(P.oil, 0, 0, -197, 32, 17, 38);
    k.ring(P.wornEdge, 0, 0, -218, 35, 17, 4);
    return muzzle(k, 220);
  });
}

function registerTools(part: PartRegistrar) {
  part(7, 'rusted_harpoon', 'Salvage', k => {
    k.forging(P.darkSteel, -21, 0, -49, 55, 84, 207, 9);
    for (const s of sides) {
      const y = s * 29;
      const z = s > 0 ? -462 : -318;
      k.pipe(P.oldOxide, -31, y, z / 2, 18, -z, 8);
      k.pipe(P.rust, -31, y, z - 45, 37, 100, 6, 0);
      k.rod(P.oldOxide, [-31, y, z - 18], [-83, y, z + 48], 21, 0);
    }
    for (let i = 0; i < 3; i++) k.pipe(P.steel, -31, 29, -47 - i * 25, 26, 12, 8);
  });

  part(7, 'tow_hook', 'Pipe', k => {
    k.box(P.steel, -34, 0, -98, 70, 68, 247);
    const reel = k.moving('cable-reel', -34, 0, -6);
    reel.pipe(P.darkSteel, 0, 0, 0, 72, 86, 8);
    for (const z of [-43, 43]) reel.pipe(P.pipe, 0, 0, z, 89, 16, 8);
    reel.pipe(P.oil, 0, 0, 56, 57, 17, 8);
    reel.pipe(P.wornEdge, 0, 0, 71, 24, 20, 6);
    reel.pipe(P.steel, -31, 19, 65, 11, 14, 6);
    k.rod(P.oil, [-77, 22, 0], [-77, 22, -325], 12);
    k.rod(P.wornEdge, [-77, 22, -325], [-140, 22, -385], 18);
    k.rod(P.pipe, [-140, 22, -385], [-203, 22, -327], 23);
    k.rod(P.pipe, [-203, 22, -327], [-182, 22, -274], 19, 0);
    k.pipe(P.pipe, -64, 0, -218, 62, 32, 8);
    return { hooks: { update(w, dt) {
      if (w.toolCooldowns[w.plans.rifle.partIds[6]]) reel.root.rotation.z += dt * 5;
    } } };
  });

  part(7, 'flame_lance', 'Flame', k => {
    k.box(P.flame, -42, 0, -99, 99, 171, 54);
    for (const s of sides) {
      k.pipe(P.oil, -58, 64 * s, -65, 57, 262, 8);
      k.pipe(P.steel, -58, 64 * s, 80, 52, 28, 8, 57);
      k.pipe(copper, -58, 64 * s, 107, 22, 30, 6);
      k.pipe(P.flame, -58, 64 * s, -32, 60, 20, 8);
    }
    k.rod(copper, [-58, 64, 121], [-162, 52, 141], 13);
    k.rod(P.darkSteel, [-162, 52, 141], [-169, -48, 142], 15);
    k.rod(copper, [-169, -48, 142], [-58, -64, 121], 13);
    k.pipe(P.steel, -58, 0, -302, 31, 368, 8);
    k.pipe(copper, -58, 0, -486, 34, 96, 12, 61);
    k.ring(P.oil, -58, 0, -546, 62, 30, 24);
  });

  part(7, 'barrier_clamp', 'Rail', k => {
    k.forging(P.steel, -46, -74, -51, 107, 197, 95, 19);
    const lever = k.moving('clamp-lever', -42, 10, -14);
    lever.box(P.rail, -18, 54, 0, 39, 197, 48, [0, 0, 0.53]);
    k.pipe(P.wornEdge, -42, 10, 19, 25, 22, 6);
    for (const s of sides) {
      k.box(P.darkSteel, -53, -111 + 70 * s, -185, 137, 33, 251);
      for (let i = 0; i < 5; i++) {
        const z = -145 - i * 36;
        k.rod(P.wornEdge, [-55, -111 + 54 * s, z], [-55, -111 + 25 * s, z], 17, 2);
      }
    }
    return { hooks: { update(w) {
      const alt = w.plans.rifle.alt;
      const lock = w.ripTicks && alt.action === 'barrierClamp' ? w.ripTicks / alt.ripTicks : Number(w.clamped);
      lever.root.rotation.z = lock * -1.1;
    } } };
  });
}
