import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { PLATFORM, RAMPS, WALLS, type Box } from '../../sim';
import { PALETTE as P, surface, createTreadMaterial } from '../lowPolyFactory';
import type { DetailTier } from '../weapons';
import { Steelwork, seeded, quality, type Quality } from './steelwork';
import { YardDirt } from './ground';
import { gantry, loadingCanopy } from './gantry';
import { repairShed } from './shed';
import { scrapBounce, scrapHeaps } from './scrap';
import { track } from './track';

function perimeter(yard: Steelwork, dirt: YardDirt, b: Box, q: Quality, index: number) {
  const rand = seeded(2783 + index*531);
  const yaw = [Math.PI/2,-Math.PI/2,0,Math.PI][index];
  const cos = Math.cos(yaw), sin = Math.sin(yaw);
  const X = (u: number, offset: number) => (b.min.x+b.max.x)/2 + u*cos + offset*sin;
  const Z = (u: number, offset: number) => (b.min.z+b.max.z)/2 - u*sin + offset*cos;
  const box = (u: number, v: number, t: number, w: number, h: number, d: number,
    tint: number, roll = 0, material: number = surface.girder) =>
    yard.box(X(u,t),v,Z(u,t),w,h,d,tint,0,yaw,roll,material);
  // Pale salvage on the shaded elevation picks up the blue sky. Keep the
  // warmer oxide faces for the sunlit wall across the tracks.
  const palette = b.id === 'right'
    ? [0xe6d2ae,0xc2a47c,0x9d7957,0xb8d5e2,0xa7bcc3,0xc1966c,0xf2daa9]
    : [0xab9b83,0xb08b65,0x896546,0x869eb0,0x777771,0x926944,0xd1b992];
  for (let i = 0; i < 10; i++) {
    const u = i*2-9;
    const clear = b.id === 'front' && Math.abs(u) <= 3;
    const h = clear ? 3.12 + [0.45,0,0.17,0.64][i-3] + 0.14*rand() : 3.24+rand()*1.32;
    const tint = palette[Math.floor(rand()*palette.length)];
    if (b.id === 'right' && i === 7) continue; // East shutter bay, z = 0…2.
    // Overlap a ragged corrugation with its dark backing. No daylight
    // pinholes between flutes or false sight lines through the collision wall.
    box(u,h*0.47,-0.057,2.01,h*0.94,0.077,0x4c4036);
    yard.sheet(X(u,0.014),h*0.5,Z(u,0.014),2.036,h,tint,yaw,0,0,surface.sheet,clear ? 0.17 : 0.23);
    box(u-0.981,h/2+0.13,0.061,0.135,h+0.28,0.142,0x625350);
    box(u,0.191,0.078,2.002,0.382,0.175,0xa88b74);
    box(u,h-0.181,0.067,1.99,0.101,0.124,0x765c53);
    if (q>0) {
      box(u,2.88,0.074,2,0.097,0.086,0x5a5146);
      for (const v of [0.61,2.87,h-0.16]) {
        yard.rivet(X(u-0.981,0.135),v,Z(u-0.981,0.135),0.036,q,yaw);
      }
    }
    if (clear) continue;
    if ((i+index)%3 === 1) {
      box(u+0.37,2.16,0.157,1.62,1.011,0.046,0xb79070,rand()*0.22-0.16);
      box(u-0.57,1.56,0.18,0.76,1.82,0.058,0x775c43,-0.08);
    }
    if (i%5 === 2) box(u,2.46,0.115,2.26,0.167,0.079,0x9e794f,0.64);
    if (i%3 !== 1) {
      const edge = u+0.61-rand();
      dirt.grass(X(edge,0.45),Z(edge,0.45),0.22+0.25*rand());
    }
  }
  // Three distinct graffiti pieces. Frame with worn steel rather than slicing
  // the art at every seam of the underlying fence.
  const centers = [[-4.18],[-3.07],[6.58],[-0.7,6.9]][index];
  centers.forEach((u, j) => {
    const w = index === 2 ? 3.82 : 3.4 + 0.5*j;
    const v = index === 2 ? 2.52 : 1.89;
    const tint = index === 3 && !j ? surface.hook : (j+index)%2 ? surface.graffitiAlt : surface.graffiti;
    box(u,v,0.231,w+0.09,2.67,0.041,0x664836);
    // The sunlit west wall needs a darker ground than the shaded east.
    const backing = [0x444b54,0xc3c2bc,0x73716e,0xb6b4ae][index];
    yard.sheet(X(u,0.289),v,Z(u,0.289),w,2.61,backing,yaw,-0.017,0,tint,0.079);
    for (const s of [-1,1]) {
      box(u,v+s*1.316,0.302,w+0.104,0.082,0.06,0x776257,-0.017);
      if (q > 0) for (const dx of [-1,1]) {
        const loc = u + dx*(w/2-0.127);
        yard.rivet(X(loc,0.319),v+s*1.19,Z(loc,0.319),0.055,q,yaw);
      }
    }
  });
}

function rampDecks(parent: T.Group, yard: Steelwork, q: Quality) {
  const pieces: T.PlaneGeometry[] = [];
  for (const b of [...RAMPS,PLATFORM]) {
    const w = b.max.x-b.min.x, d = b.max.z-b.min.z;
    const rise = b === PLATFORM ? 0 : b.max.y;
    const slope = Math.atan2(rise, d), length = Math.hypot(rise, d);
    const cx = (b.min.x+b.max.x)/2, cz = (b.min.z+b.max.z)/2;
    const plate = new T.PlaneGeometry(w-0.04, length-0.012);
    const uv = plate.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i)*w, uv.getY(i)*length);
    pieces.push(plate.rotateX(slope-Math.PI/2).translate(cx,b.max.y-rise*0.5+0.002,cz));
    if (b === PLATFORM) {
      for (const side of [-1,1]) {
        const x = cx + side*w/2;
        yard.box(x,0.5,cz,0.063,0.946,d-0.12,0xacb5b8,0,0,0,surface.sheet);
        for (const y of [0.113,0.936]) {
          yard.box(x, y, cz, 0.096,0.112,d,0x70625a,0,0,0,surface.girder);
        }
        for (let i = 0; i < 5; i++) {
          const z = b.min.z+0.168+i*(d-0.336)/4;
          yard.box(x,0.508,z,0.099,0.927,0.113,P.darkSteel);
          if (q > 0) for (const y of [0.164,0.848]) yard.rivet(x+side*0.05,y,z,0.041,q,side*Math.PI/2);
        }
      }
    }
  }
  const deck = new T.Mesh(mergeGeometries(pieces),createTreadMaterial());
  deck.name = 'diamond-tread';
  deck.receiveShadow = true;
  for (const plate of pieces) plate.dispose();
  parent.add(deck);
}

export function buildYard(tier: DetailTier) {
  const q = quality[tier];
  const decor = new T.Group();
  decor.name = 'scrapyard';
  const dirt = new YardDirt();
  const builder = new Steelwork();
  gantry(builder,dirt,q);
  loadingCanopy(builder,q);
  track(builder,dirt,q);
  builder.build(decor,true,'gantry-and-rail-bed');
  repairShed(builder,dirt,q);
  scrapHeaps(builder,dirt,q);
  rampDecks(decor,builder,q);
  const salvage = builder.build(decor,true,'salvage');
  scrapBounce(salvage.geometry);
  WALLS.forEach((wall, i) => perimeter(builder,dirt,wall,q,i));
  builder.build(decor,true,'perimeter').renderOrder = 1;
  dirt.finish(decor,q);
  return decor;
}
