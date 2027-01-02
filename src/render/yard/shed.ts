import { SHED } from '../../sim';
import { PALETTE as P, surface } from '../lowPolyFactory';
import type { YardDirt } from './ground';
import { seeded, type Quality, type Steelwork } from './steelwork';

/** A closed, patched repair shed with a recessed hatch and a sheet-metal
 * canopy. The walls meet the collision footprint; only the eaves project. */
export function repairShed(yard: Steelwork, dirt: YardDirt, q: Quality) {
  const { min, max } = SHED;
  const x = (min.x + max.x)/2, front = max.z;
  const rand = seeded(22);
  const half = Math.PI/2;
  const beam = (cx: number, y: number, z: number, w: number, h: number, d: number, rz = 0,
    color = 0x74635a) => yard.box(cx,y,z,w,h,d,color,0,0,rz,surface.girder);
  yard.box(x, 1.83, front-2.57, 5.25, 3.66, 3.13, 0x342b27, 0, 0, 0, surface.plain);
  beam(x, 1.15, front-0.89, 5.26, 0.167, 0.25);
  // Deep service window. Inside: an old shelf, spools, short lengths of pipe.
  for (const h of [1.6, 2.31]) {
    yard.box(x+0.62,h,front-0.76,3.58,0.078,0.42,P.wood);
    for (let i = 0; i < 7; i++) {
      const cx = x-0.85+i*0.45, top = h+rand()*0.42+0.16;
      yard.rod([cx,h+0.04,front-0.76],[cx,top,front-0.76],0.08+rand()*0.081,
        i%3 ? 0xd5c4a3 : 0x90acba, 10, surface.girder);
    }
  }
  const supports = [-9.74,-8.11,-6.25,-4.71];
  for (const cx of supports) {
    beam(cx,1.81,front-0.062,0.123,3.62,0.176);
    beam(cx,0.24,front,0.221,0.48,0.279);
    dirt.contact(cx,front,1.55,1.24,0.74);
    for (const h of [0.18,0.37,1.23,2.94]) yard.rivet(cx,h,front+(h<0.5 ? 0.14 : 0.026),0.035,q);
    beam(cx,2.99,front-0.055,0.152,0.142,1.642);
    yard.box(cx,2.88,front+0.275,0.094,0.964,0.09,0x807161,0.82,0,0,surface.girder);
  }
  beam(x,3.27,front,5.47,0.252,0.234);
  beam(x+0.76,1.24,front+0.044,3.76,0.112,0.325,0,0x947561);
  // Old door and a haphazard overpainted tag. A real lock bar, hinges, vents.
  yard.box(-8.96,1.61,front-0.066,1.598,3.22,0.092,0x906e52,0,0,0,surface.girder);
  yard.sheet(-8.94,1.33,front+0.029,1.607,2.51,0xffffff,0,-0.018,0,surface.graffitiAlt,0.03);
  for (let i = 0; i < 4; i++) beam(-8.92,2.696+i*0.097,front+0.026,1.12,0.06,0.091);
  for (const h of [0.44,1.88]) {
    beam(-9.6,h,front+0.07,0.535,0.103,0.069);
    yard.rivet(-9.42,h,front+0.105,0.039,q);
  }
  beam(-8.39,1.2,front+0.07,0.45,0.079,0.079);
  for (const [i, cx] of [-7.72,-6.88,-6.06,-5.13].entries()) {
    const color = [0xeadbb8,0x90b3c8,0xbdb9aa,0xf0dbaf][i];
    const h = 1.12+rand()*0.19;
    if (i === 1) yard.sheet(cx,h*0.5,front+0.064,0.95,h,color,0,0.04,0,surface.sheet,0.18);
    else yard.box(cx,h*0.5,front+0.012,0.93,h,0.049,color,0,0,i*0.015,surface.girder);
    const length = 0.38+rand()*0.63;
    yard.sheet(cx,3.18-length*0.5,front+0.025,0.924,length,color,0,Math.PI,0,surface.sheet,0.27);
  }
  // A short plank covers a shattered corner of the serving hatch.
  yard.box(-5.21,1.83,front-0.109,0.762,1.19,0.074,P.wood,0,0,-0.067);
  beam(-5.03,2.03,front-0.041,1.27,0.135,0.052,0.66);
  yard.sheet(-5.27,0.62,front+0.154,1.12,1.17,0xffedcf,0,0.09,-0.168,surface.sheet,0.09);

  for (let i = 0; i < 4; i++) {
    const z = front-0.55-i*1.03;
    yard.box(max.x-0.064,1.74,z,0.099,3.5,1.049,0x685347,0,0,0,surface.girder);
    yard.sheet(max.x+0.01,1.72,z,1.035,3.51,i%2 ? 0xe4d2b7 : 0x8cb4cc,half,0,0,surface.sheet,0.28);
    beam(max.x+0.051,1.825,z-0.515,0.144,3.66,0.14);
  }
  yard.box(max.x+0.074,1.39,-11.97,2.66,1.96,0.055,0xc6c1ae,0,half,0.037,surface.hook);
  for (const h of [0.48,2.23]) {
    for (const z of [-13.12,-10.82]) yard.rivet(max.x+0.105,h,z,0.053,q,half);
  }

  // Each salvaged roof strip ends differently. Dark underside and projecting
  // rafters are visible from the lane; the rippled edge breaks against the sky.
  const pitch = 0.225;
  const roofHeight = (z: number) => 3.58 - (z - front)*Math.tan(pitch);
  const centerZ = -11.37;
  yard.box(x,roofHeight(centerZ)-0.075,centerZ,5.83,0.093,5.39,0x51483e,pitch,0,0,surface.girder);
  for (let i = 0; i < 7; i++) {
    const cx = x-2.58+i*0.862;
    const dz = rand()*0.22;
    const color = [0x947c62,0xd2b894,0x7b99ac,0xa0724d,0x93aabb,0xdac5a8,0x846e5e][i];
    yard.sheet(cx,roofHeight(centerZ+dz),centerZ+dz,0.886,5.53+rand()*0.20,color,0,Math.PI,half-pitch,
      surface.sheet,0.13,0.178);
    yard.box(cx,roofHeight(centerZ)-0.164,centerZ,0.107,0.139,5.65,P.wood,pitch);
    if (q > 0) yard.box(cx,roofHeight(-8.63)-0.132,-8.63,0.114,0.062,0.45,0x9c8374,pitch,0,0,surface.girder);
  }
  beam(x,roofHeight(-8.85)-0.29,-8.85,5.944,0.144,0.139);
  // Vent pipe and stovepipe, with sooty outlets silhouetted above the roof.
  const sx = -7.93;
  yard.rod([sx,3.3,-11.31],[sx,5.78,-11.31],0.227,0x746960,12,surface.girder);
  for (const h of [4.18,5.44,5.76]) {
    yard.rod([sx,h,-11.31],[sx,h+0.085,-11.31],0.276,0x58504b,14,surface.girder);
  }
  yard.rod([sx,5.88,-11.31],[sx,6.13,-11.31],0.42,P.oldOxide,12,surface.girder,0.098);
  yard.rod([sx,5.76,-11.31],[sx,5.93,-11.31],0.154,P.oil,8);
  yard.cable([[-9.59,3.52,front+0.12],[-8.32,2.66,front+0.39],[-7.11,2.52,front+0.26],
    [-6.24,3.27,front+0.09]],0.032);
  dirt.contact(x,front,7.1,2.18,0.83);
  dirt.contact(max.x,front-2.11,1.62,5.43,0.72);
  for (const cx of [-8.74,-7.17,-6.88,-5.6,-4.46]) dirt.grass(cx,front+0.37,0.28 + rand()*0.24);
}
