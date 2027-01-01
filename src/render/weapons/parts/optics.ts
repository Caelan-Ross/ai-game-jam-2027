import * as T from 'three';
import { PALETTE as P, surface } from '../../lowPolyFactory';
import type { ScrapKit } from '../frames';
import { billet, brass, ferrule, gunmetal, knurl, left, nickel, plate, screw, turned, up, weld, type Point } from '../machining';
import type { PartRegistrar } from '../types';

const sides = [-1, 1];

function tube(k: ScrapKit) {
  const n = k.machined ? 96 : k.detailed ? 48 : 32;
  const polished = surface.polished;
  // An open stepped section with a filed lens seat and blackened baffles.
  // Keep >=78 mm clear all the way to the objective at z = -118.
  turned(k, [0, 99, 0], n, [
    [79,-118], [93,-118, nickel, polished], [97,-114], [97,-84, gunmetal],
    [92,-80,P.steel], [90,-80,P.steel], [90,78,gunmetal], [95,80, nickel, polished],
    [98,83], [98,112,gunmetal], [94,116,P.pipe], [94,123,P.pipe], [91,126,P.pipe],
    [84,126,nickel, polished], [84,129,P.wornEdge,polished], [83,130, P.wornEdge, polished],
    [80,130,gunmetal,polished], [78,128,gunmetal], [78,82], [80,78,P.steel],
    [80,-80], [79,-84], [79,-118],
  ], P.oil);
  billet(k, P.darkSteel, [0, 13, 0], 84, 26, 175, 7);
  for (const s of sides) {
    screw(k, [s*61, 160, 126], 4.7);
    if (k.detailed) {
      // Keep the light indexing nicks on the brass, out of the sight picture.
      for (let i = -2; i <= 2; i++) {
        const a = s*(1.57 + i*0.124);
        k.box(i ? P.darkSteel : P.ivory, 87*Math.sin(a), 99+87*Math.cos(a), 126.3,
          i ? 1.2 : 2, i ? 4 : 6, 1, [0, 0, -a]);
      }
      billet(k, P.steel, [s*39, 15, 0], 18, 24, 136, 4);
    }
  }
  if (!k.detailed) {
    k.rod(P.oil, [0,184,-14], [0,211,-14], 29, 29, 16);
    return;
  }
  // Cant the windage drum into the upper-left quadrant. Both adjusters
  // stay within the silhouette of the rear ring and clear the bore.
  for (const a of [0, -0.8]) {
    const at = (r: number): Point => [r*Math.sin(a), 99+r*Math.cos(a), -14];
    const rotation: Point = [-Math.PI/2, a, 0];
    turned(k, at(89), k.machined ? 48 : 20, [
      [29,-8], [29,2, nickel, polished], [27,4], [21,4], [21,8,brass,polished],
      [28,8], [28,18,gunmetal], [25,21], [19,21], [19,18, P.steel], [0,18],
    ], P.darkSteel, rotation);
    if (k.machined) knurl(k, at(102), 28, 9, 32, rotation);
    screw(k, at(107), 9, rotation, brass);
  }
  for (const z of [-57, 57]) ferrule(k, P.darkSteel, [0,99,z], 92, 12, n);
  if (!k.machined) return;
  knurl(k, [0, 99, 98], 96.4, 21, 80, undefined, P.darkSteel);
  for (const z of [-70, -30, 12, 54]) {
    turned(k, [0,99,z], n, [[80.2,-6], [79.2,-1,gunmetal], [79.2,1], [80.2,6]], P.darkSteel);
  }
  for (const z of [-57, 57]) {
    screw(k, [-48,14,z], 9, left);
    weld(k, [-48,5,z-15], [-48,5,z+15], 2.8, 6);
  }
}

function saw(k: ScrapKit) {
  k.box(P.oil, 0, 15, 0, 83, 30, 36);
  k.forging(P.steel, 0, 35, 0, 349, 62, 42, 9);
  // At 42° viewmodel FOV the outer cans project to ±95 mm on this plane.
  // The middle teeth stay below the row. Only the two outside shoulders
  // rise through the sight line, leaving the V and the targets in daylight.
  for (const s of sides) {
    const teeth = [[21,32,75], [53,69,79], [87,97,76], [121,134,111], [152,163,136]];
    for (const [x, tip, h] of teeth) {
      if (!k.enhanced) {
        k.rod(P.wornEdge, [s*x,60,0], [s*tip,h,0], 14, 0);
        continue;
      }
      const edge = s*(tip+(x === 121 ? 4 : 0));
      const rise = h + (s < 0 && x === 121 ? -7 : 0);
      plate(k, gunmetal, [0,0,0], [[s*(x-15),57], [edge,rise],
        [s*(x+13),66], [s*(x+16),57]], 16, 1.1);
      plate(k, nickel, [0,0,8.15], [[s*(x-13),61], [edge,rise],
        [s*(x-4),65]], 1, 0, undefined, surface.polished);
      if (k.detailed) weld(k, [s*(x-10),66,9], [s*(x+11),66,9], 2.5, k.machined ? 6 : 3);
    }
    if (k.enhanced) {
      screw(k, [s*162,35,21], 8, undefined, P.flame);
      plate(k, P.oldOxide, [s*162,35,21], [[-9,-17],[8,-13],[9,14],[-8,17]], 2, 0.6, undefined, surface.rust);
      if (k.machined) {
        weld(k, [s*116,62,20], [s*165,62,20], 3.4, 10);
        for (const y of [14, 54]) screw(k, [s*162,y,21], 4);
      }
    } else k.pipe(P.flame, s*162, 35, 23, 9, 12, 6);
    k.rod(P.oil, [s*2,64,12], [s*16,76,12], 4, 5);
  }
  k.box(P.fitRing, 0, 73, 15, 3, 12, 4);
  k.add(new T.PlaneGeometry(299,59), 0xe7e7e7, 0,35,22,undefined,surface.saw);
}

export function registerSights(part: PartRegistrar) {
  part(5, 'tube_sight', 'Pipe', k => {
    if (k.enhanced) tube(k);
    else {
      k.box(P.oil, 0, 14, 0, 83, 28, 175);
      k.ring(P.steel, 0, 99, 0, 90, 80, 160, 16);
      k.ring(P.oil, 0, 99, -99, 97, 79, 38, 16);
      k.ring(P.oil, 0, 99, 98, 98, 78, 36, 16);
      k.ring(P.pipe, 0, 99, 121, 94, 79, 10, 16);
      k.ring(P.wornEdge, 0, 99, 128, 84, 78, 4, 16);
      k.rod(P.oil, [0, 184, -14], [0, 211, -14], 29, 29, 8);
      for (const x of [-61, 61]) k.pipe(P.steel, x, 160, 127, 5, 8, 6);
    }
    k.box(P.oil, 0, 50, -95, 5, 66, 8);
    k.box(0xffbf46, 0, 85, -95, 1.6, 14, 3);
    return { adsEyeAnchor: k.anchor('ads-eye', 0, 99, 864), adsFov: 7.32 };
  });

  part(5, 'wire_cage', 'Rail', k => {
    k.box(P.darkSteel, 0, 16, 0, 90, 32, 62);
    for (const s of sides) {
      k.rod(P.wornEdge, [s * 64, 27, 0], [s * 64, 137, 0], 7);
      k.rod(P.steel, [-65, 82 + s * 55, 0], [65, 82 + s * 55, 0], 8);
      k.box(P.rail, s * 78, 119, 0, 32, 41, 12, [0, 0, -s * 0.25]);
      if (!k.enhanced) k.pipe(P.oil, s * 64, 107, 10, 10, 13, 6);
      else {
        screw(k, [s*64,107,7], 9, undefined, P.oil);
        for (const y of [32, 130]) ferrule(k, P.darkSteel, [s*64,y,0], 11, 16, k.machined ? 24 : 12, up);
        if (k.detailed) {
          weld(k, [s*62,33,6], [s*38,33,6], 2.7, 5);
          k.box(P.ivory, s*80, 125, 6.5, 15, 3, 1, [0,0,-s*0.25]);
        }
        if (k.machined) {
          knurl(k, [s*64, 33, 0], 11, 9, 16, up);
          screw(k, [s*28,17,28], 7);
        }
      }
    }
    k.box(P.rail, 0, 55, 0, 6, 54, 12);
    return { adsEyeAnchor: k.anchor('ads-eye', 0, 82, 865), adsFov: 34 };
  });

  part(5, 'sawblade_sight', 'Flame', k => {
    saw(k);
    return { adsEyeAnchor: k.anchor('ads-eye', 0, 89, 868), adsFov: 42 };
  });

  part(5, 'widows_mirror', 'Salvage', k => {
    k.box(P.wood, 0, 14, 0, 85, 28, 43);
    k.rod(P.steel, [0, 17, 0], [-78, 58, -11], 14);
    k.pipe(P.oldOxide, -78, 58, -4, 22, 32, 6);
    const spoon = k.moving('spoon-pivot', -78, 58, -11);
    spoon.pipe(P.darkSteel, -44, 45, 0, 72, 16, 8);
    spoon.pipe(P.wornEdge, -44, 45, 10, 65, 8, 8);
    if (!k.machined) {
      spoon.rod(P.oil, [-71, 101, 14], [-48, 77, 14], 3);
      spoon.rod(P.oil, [-48, 77, 14], [-65, 39, 14], 3);
      spoon.rod(P.oil, [-48, 77, 14], [-17, 84, 14], 2);
    }
    if (k.enhanced) {
      screw(k, [-78,58,12], 14, undefined, brass);
      ferrule(spoon, P.darkSteel, [-44,45,7], 72, 15);
      if (k.detailed) {
        if (!k.machined) {
          spoon.rod(P.oil, [-17,84,14], [0,72,14], 1.8);
          spoon.rod(P.oil, [-48,77,14], [-35,67,14], 1.3);
          spoon.rod(P.oil, [-71,101,14], [-82,98,14], 1.6);
        }
        for (const s of sides) screw(spoon, [-44+s*(k.machined ? 61 : 47),59,14], 4);
        if (k.machined) knurl(spoon, [-44,45,6], 72, 9, 40);
      }
    }
    const rearMirror = k.machined
      ? { face: spoon.anchor('reflector',-44,45,15), hinge: spoon.root, atlas: spoon.material.map } : undefined;
    if (!rearMirror) spoon.add(new T.PlaneGeometry(110,41), 0xffffff, -44,36,18,undefined,surface.kin);
    k.box(P.darkSteel, 0, 47, 0, 10, 46, 18);
    k.box(P.pipe, 0, 75, 0, 7, 14, 12);
    return { adsEyeAnchor: k.anchor('ads-eye', 0, 82, 866), adsFov: 38, rearMirror };
  });
}
