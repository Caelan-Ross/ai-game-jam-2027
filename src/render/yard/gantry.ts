import * as T from 'three';
import { PALETTE as P, surface } from '../lowPolyFactory';
import type { YardDirt } from './ground';
import type { Quality, Steelwork } from './steelwork';

export function gantry(yard: Steelwork, dirt: YardDirt, q: Quality) {
  const y = 4.75, z = -5.8;
  const beam = (x: number, h: number, d: number, w: number, b: number, t: number, roll = 0,
    color = 0x998c7e) => yard.box(x, h, d, w, b, t, color, 0, 0, roll, surface.girder);

  for (let i = -4; i <= 4; i++) {
    const x = i*2.2;
    beam(x, y, z, 2.198, 0.735, 0.21, 0, i%3 ? 0xa2a19b : 0x93979b);
    beam(x-1.10, y, z, 0.084, 0.744, 0.49);
    if (q === 3) beam(x-1.1, y, z+0.251, 0.115, 0.719, 0.021, 0, 0xa18d7e);
    for (const s of [-1,1]) {
      for (const sign of [-1,1]) {
        yard.rivet(x+s*0.94, y+sign*0.247, z+0.107, 0.056, q);
        if (q >= 2) yard.rivet(x+s*0.935, y+sign*0.24, z-0.107, 0.052, q, Math.PI);
      }
      if (q > 0) {
        beam(x, y+s*0.34, z+0.112, 2.156, 0.042, 0.04, 0, 0x413937);
        beam(x, y+s*0.404, z+0.312, 2.197, 0.045, 0.022, 0, 0xaf9888);
      }
    }
  }
  for (const s of [-1,1]) {
    beam(0, y+s*0.407, z, 19.89, 0.083, 0.623);
    // Full H-section uprights and gusseted kickers, extending down to pads.
    beam(s*9.83, y*0.55, z, 0.243, y*1.1, 0.683);
    beam(s*9.675, y*0.55, z, 0.11, y*1.095, 0.95);
    beam(s*8.02, 2.82, z, 0.303, 4.57, 0.365, s*0.865);
    for (const face of [-1,1]) {
      beam(s*8.02, 2.82, z+0.204*face, 0.44, 4.54, 0.064, s*0.865);
      if (q > 1) beam(s*7.97, 2.94, z+0.246*face, 0.044, 4.16, 0.022, s*0.865, 0xa2876e);
    }
    yard.box(s*9.71, 0.19, z, 0.56, 0.38, 1.24, P.concrete);
    dirt.contact(s*9.71,z,1.76,2.1,0.85);
    for (const x of [4.68, 6.67, 8.75]) {
      beam(s*x, y, z+0.148, 0.455, 0.725, 0.094);
      for (const dy of [-0.235,0.235]) for (const dx of [-0.115,0.115]) {
        yard.rivet(s*x+dx, y+dy, z+0.195, 0.047, q);
      }
    }
    if (q > 0) {
      const brace = new T.Shape([new T.Vector2(0,0), new T.Vector2(1.18*s, 0),
        new T.Vector2(0.26*s,-0.96), new T.Vector2(0,-0.96)]);
      const plate = new T.ExtrudeGeometry(brace, { depth: 0.056, bevelEnabled: false });
      plate.deleteAttribute('uv');
      yard.add(plate.translate(s*6.08,y-0.26,z+0.246), 0x857572, surface.girder);
      for (const [x, h] of [[6.2,4.26],[6.23,3.74],[6.55,4.06],[6.93,4.31]]) {
        yard.rivet(s*x, h, z+0.304, 0.058, q);
      }
    }
    // Bundles of old switch cables sag between the upright and centre span.
    yard.cable([[s*9.48,4.21,z+0.21],[s*7.7,3.36,z+0.03],[s*5.7,3.66,z-0.03],[s*4.68,4.27,z]],
      0.031, 0x2c2321);
    yard.cable([[s*9.48,4.21,z-0.22],[s*7.5,3.58,z-0.31],[s*5.7,3.88,z-0.26],[s*4.68,4.27,z]],
      0.017, 0x422920);
  }

  // A mismatched field repair on one bay, with a diagonal weld and soot below.
  beam(-1.98, y+0.015, z+0.131, 1.15, 0.565, 0.05, -0.041, 0x896c5c);
  for (const side of [-1,1]) {
    for (const x of [-2.43,-1.54]) yard.rivet(x, y+side*0.183, z+0.158, 0.041, q);
  }
  if (q > 1) {
    for (let i = 0; i < 12; i++) {
      beam(-2.17+i*0.033, y-0.206+i*0.037, z+0.161, 0.057, 0.034, 0.029, 0.38, 0xac9890);
    }
  }
}

// Two salvaged sheets are missing from the lip. The holes let warm bars of
// sunlight through the long diagonal patch of shade across the shooting line.
export function loadingCanopy(yard: Steelwork, q: Quality) {
  const yaw = -0.286;
  const roof = (u: number, y: number, d: number, w: number, h: number, t: number, tint: number) =>
    yard.box(5.86 + u*Math.cos(yaw) + d*Math.sin(yaw), y, -0.41 + d*Math.cos(yaw) - u*Math.sin(yaw),
      w, h, t, tint, 0, yaw, 0, surface.girder);
  for (const end of [-1,1]) {
    const z = -0.41 + 4.23*(-Math.sin(yaw)) + end*1.42;
    yard.box(9.79,2.47,z,0.26,4.94,0.213,P.darkSteel);
    yard.box(9.79,4.43,z,0.36,0.746,0.358,P.steel,0,0,0,surface.girder);
    roof(0,4.68,end*1.36,10.66,0.28,0.13,0x716559);
    roof(0,4.515,end*1.36,10.67,0.053,0.26,0x88796b);
    const X = (u: number) => 5.86 + u*Math.cos(yaw) + end*1.36*Math.sin(yaw);
    const Z = (u: number) => -0.41 + end*1.36*Math.cos(yaw) - u*Math.sin(yaw);
    yard.rod([X(4.04),3.15,Z(4.04)], [X(2),4.56,Z(2)], 0.084, 0x685242, 6, surface.girder);
  }
  for (let i = -5; i <= 5; i++) {
    const x = i*0.968;
    roof(x-0.44,4.76,0,0.098,0.113,3.17,0x766d62);
    const length = i === -2 ? 2.22 : i === 2 ? 1.56 : 3.26 + Math.sin(i*7.9)*0.186;
    roof(x,4.86,0.5*(3.26-length),0.961,0.087,length,i%2 ? 0x9e7a5d : 0x826b61);
    if (q > 0) roof(x-0.43,4.821,0.5*(3.26-length),0.051,0.076,length,0x423733);
  }
  // Tension stays above the running space, from the roof to the wall.
  for (const x of [0.96,5.32]) {
    const z = -0.41 + (x-5.86)*Math.tan(-yaw) - 1.43;
    yard.cable([[x,4.6,z],[x+0.24,4.16,(z-5.8)/2],[x+0.31,4.32,-5.8]],0.026);
  }
}
