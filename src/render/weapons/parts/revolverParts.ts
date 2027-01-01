import { PALETTE as P } from '../../lowPolyFactory';
import type { ScrapKit } from '../frames';
import type { PartMounts, PartRegistrar } from '../types';

const brass = [0xcd984d, 0xecbd70, 0xac763e, 0xe1af5c, 0xb88041, 0xdca965];
const copper = 0xb26942;

function cylinder(k: ScrapKit, count: number, color: number): PartMounts {
  const large = count === 3;
  k.pipe(color, 0, 0, -8, 126, 220, 8);
  k.pipe(P.steel, 0, 0, 116, 31, 52, 6);
  k.pipe(P.oil, 0, 0, 145, 16, 8, 6);
  for (let i = 0; i < count; i++) {
    const a = i * Math.PI * 2 / count;
    const x = Math.sin(a) * 80, y = Math.cos(a) * 80;
    k.pipe(P.oil, x, y, 104, large ? 47 : 36, 19, 8);
    k.pipe(brass[i], x, y, 119, large ? 42 : 31, 14, 8);
    k.pipe(P.oldOxide, x, y, 128, large ? 17 : 11, 7, 6);
    k.pipe(P.wornEdge, x, y, 133, large ? 10 : 6, 4, 6);
  }
  return { hooks: { update(w) {
    const remaining = Math.min(1, w.cycleTicks / w.plans.revolver.cycleTicks);
    const cycle = Math.max(0, (remaining - 0.56) / 0.44) ** 2;
    k.root.rotation.z = (w.ammo.revolver.loaded + cycle) * Math.PI * 2 / count;
  } } };
}

function tip(k: ScrapKit, length: number) {
  const z = 59 - length;
  k.box(P.darkSteel, 0, 95, z, 17, 66, 21);
  k.box(0xffbc46, 0, 132, z, 11, 16, 16);
  return { muzzleTip: k.anchor('muzzleTip', 0, 0, -length),
    adsEyeAnchor: k.anchor('ads-eye', 0, 140, 990), adsFov: 42 };
}

function sleeve(k: ScrapKit, color: number) {
  k.forging(color, 0, -86, 0, 101, 170, 94, 13);
  k.box(P.darkSteel, 0, -178, 0, 118, 24, 113);
  for (const y of [-40, -140]) k.pipe(P.wornEdge, 0, y, 49, 10, 10, 6);
}

export function registerRevolverParts(part: PartRegistrar) {
  part(1, 'gate_six', 'Salvage', k => {
    k.box(P.steel, -118, 0, 88, 24, 78, 33, [0, 0, -0.2]);
    k.pipe(P.wornEdge, -122, 22, 112, 10, 18, 6);
    return cylinder(k, 6, P.oldOxide);
  });

  part(1, 'fan_wheel', 'Pipe', k => {
    k.pipe(P.pipe, 0, 0, 76, 130, 32, 8);
    for (let i = 0; i < 16; i++) {
      const a = i * Math.PI / 8;
      k.box(P.wornEdge, -132 * Math.sin(a), 132 * Math.cos(a), 76, 23, 22, 35, [0, 0, a]);
    }
    return cylinder(k, 6, P.darkSteel);
  });

  part(1, 'slag_three', 'Rail', k => {
    for (let i = 0; i < 3; i++) {
      const a = (i * 2 + 1) * Math.PI / 3;
      k.box(P.rail, -118 * Math.sin(a), 118 * Math.cos(a), 0, 43, 33, 234, [0, 0, a]);
      k.pipe(P.steel, -117 * Math.sin(a), 117 * Math.cos(a), 122, 12, 11, 6);
    }
    return cylinder(k, 3, P.steel);
  });

  part(1, 'flash_drum', 'Flame', k => {
    k.ring(copper, 0, 0, 98, 137, 121, 18);
    for (let i = 0; i < 6; i++) {
      const a = i * Math.PI / 3;
      k.pipe(copper, -125 * Math.sin(a), 125 * Math.cos(a), 0, 10, 190, 6);
      k.pipe(P.flame, -125 * Math.sin(a), 125 * Math.cos(a), 111, 13, 15, 6);
    }
    return cylinder(k, 6, P.oil);
  });

  part(2, 'stub_iron', 'Pipe', k => {
    k.pipe(P.steel, 0, 0, -157, 69, 314);
    k.ring(P.wornEdge, 0, 0, -338, 73, 32, 48);
    k.pipe(P.tape, 0, 0, -280, 74, 40);
    k.box(P.tape, -75, 8, -272, 24, 7, 22, [0, 0.32, 0.39]);
    k.box(P.pipe, 0, 88, -280, 21, 48, 35);
    k.box(P.wornEdge, 0, 109, -280, 22, 9, 36);
    return tip(k, 362);
  });

  part(2, 'ticket_punch', 'Rail', k => {
    k.forging(P.darkSteel, 0, 0, -203, 128, 126, 406, 15);
    k.box(P.steel, 0, 55, -207, 138, 26, 393);
    for (let i = 0; i < 4; i++) k.box(P.oil, -64, 6, -215 - i * 44, 6, 65, 19, [0.29, 0, 0]);
    k.box(P.rail, -44, 89, -317, 38, 70, 68, [-0.28, 0, 0]);
    k.rod(P.wornEdge, [-69, 89, -317], [-58, 89, -317], 14);
    k.ring(P.steel, 0, 0, -420, 58, 29, 28);
    return tip(k, 434);
  });

  part(2, 'scrap_bell', 'Pipe', k => {
    k.pipe(P.steel, 0, 0, -69, 55, 138);
    k.pipe(P.pipe, 0, 0, -211, 55, 146, 12, 114);
    k.pipe(P.oldOxide, 0, 0, -284, 115, 16);
    for (const x of [-68, 0, 68]) {
      k.ring(P.pipe, x, 0, -312, 34, 23, 40);
      k.ring(P.wornEdge, x, 0, -338, 33, 23, 12);
    }
    return tip(k, 344);
  });

  part(2, 'counterweight', 'Rail', k => {
    k.pipe(P.steel, 0, 0, -282, 47, 564);
    k.box(P.darkSteel, 0, 54, -274, 54, 32, 532);
    k.box(P.rail, 0, 77, -505, 25, 28, 33);
    k.box(P.oil, 0, -91, -450, 92, 123, 124);
    k.forging(P.steel, 0, -134, -450, 113, 62, 139, 12);
    for (const z of [-401, -490]) k.rod(P.wornEdge, [-61, -132, z], [-51, -132, z], 13);
    k.ring(P.rail, 0, 0, -575, 51, 24, 22);
    return tip(k, 586);
  });

  part(3, 'rag_grip', 'Salvage', k => {
    sleeve(k, P.wood);
    for (let i = 0; i < 4; i++) k.box(P.tape, 0, -31 - i * 38, 1+i*0.7, 114, 33, 108, [0, 0, 0.1]);
    k.box(P.dust, -60, -126, 36, 55, 44, 53, [0.4, 0, -0.45]);
    k.box(P.tape, -80, -176, 34, 28, 97, 19, [-0.1, 0, -0.48]);
  });

  part(3, 'knuckle_bow', 'Rail', k => {
    sleeve(k, P.darkSteel);
    k.box(P.rail, -144, -90, 7, 31, 179, 60);
    for (const y of [-18, -166]) {
      k.box(P.steel, -88, y, 7, 121, 30, 59);
      k.pipe(P.wornEdge, -141, y, 42, 13, 13, 6);
    }
    for (let i = 0; i < 3; i++) k.box(P.wornEdge, -164, -49 - 42 * i, 7, 20, 22, 44);
  });

  part(3, 'palm_brake', 'Salvage', k => {
    sleeve(k, P.wood);
    k.rod(P.steel, [-70, -173, 24], [70, -173, 24], 23);
    k.box(P.wornEdge, 0, -180, 86, 123, 29, 146, [0.22, 0, 0]);
    k.ring(P.oldOxide, 0, -132, 145, 79, 58, 48, 8);
  });

  part(3, 'ripcord_grip', 'Pipe', k => {
    sleeve(k, P.steel);
    k.rod(P.darkSteel, [-58, -172, 0], [-58, -10, 0], 20);
    for (let i = 0; i < 6; i++) k.ring(P.pipe, -58, -31 - i * 24, 0, 32, 19, 12, 8, [1.75, 0, 0]);
    k.rod(P.tape, [-58, -175, 0], [-107, -300, 49], 9);
    k.rod(P.tape, [-107, -300, 49], [-71, -345, 32], 8);
    k.pipe(P.wood, -107, -300, 49, 22, 38, 6);
  });
}
