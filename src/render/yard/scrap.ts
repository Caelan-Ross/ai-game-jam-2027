import * as T from 'three';
import { SCRAP_BINS, type Box } from '../../sim';
import { PALETTE as P, surface } from '../lowPolyFactory';
import { seeded, type Point, type Quality, type Steelwork } from './steelwork';
import type { YardDirt } from './ground';

function drum(yard: Steelwork, base: Point, tilt: number, yaw: number, color: number, q: Quality) {
  const sides = [10,12,16,24][q];
  const [x, y, z] = base;
  const barrel = new T.CylinderGeometry(0.395,0.396,1.16,sides,6);
  const pos = barrel.attributes.position;
  // Buckle the shell between its hoops; keep the rims circular where they
  // meet the lid, rolled seam and bung.
  for (let i = 0; i < pos.count; i++) {
    const h = pos.getY(i), u = pos.getX(i), w = pos.getZ(i);
    const crease = Math.max(0, (0.35-Math.abs(h+0.08))*2.7);
    const dent = Math.max(0, w*1.7+u) * crease;
    pos.setXYZ(i, u - 0.122*dent, h + dent*0.055, w - 0.245*dent);
  }
  barrel.computeVertexNormals();
  const rotated = (g: T.BufferGeometry) => g.rotateZ(tilt).rotateY(yaw);
  const shell = rotated(barrel);
  shell.computeBoundingBox();
  const cy = y - shell.boundingBox!.min.y + 0.014;
  const piece = (g: T.BufferGeometry, paint: number, slot: number) =>
    yard.add(rotated(g).translate(x,cy,z),paint,slot);
  yard.add(shell.translate(x,cy,z),color,surface.girder);
  for (const h of [-0.581,-0.29,0.301,0.581]) {
    const ring = new T.TorusGeometry(0.397,0.022,q>1 ? 5 : 3,sides).rotateX(Math.PI/2).translate(0,h,0);
    piece(ring, 0x8c7e6a, surface.steel);
  }
  piece(new T.CylinderGeometry(0.344,0.344,0.011,sides).translate(0,0.582,0),0xd8c49f,surface.girder);
  piece(new T.CylinderGeometry(0.076,0.076,0.044,8).translate(0.18,0.596,0),P.darkSteel,surface.steel);
  if (q > 1) {
    piece(new T.CylinderGeometry(0.047,0.047,0.012,6).translate(0.18,0.621,0),0xb9a58b,surface.steel);
    piece(new T.BoxGeometry(0.29,0.165,0.026).translate(0,0.442,0.382),0xdec38c,surface.girder);
  }
}

function wheel(yard: Steelwork, x: number, ground: number, z: number, yaw: number, q: Quality) {
  const a = -0.236, steps = [12,16,20,32][q];
  const part = (g: T.BufferGeometry, color: number, material: number) =>
    yard.add(g.rotateX(a).rotateY(yaw).translate(x,ground+0.51,z),color,material);
  part(new T.TorusGeometry(0.383,0.144,8,steps),0x292523,surface.plain);
  part(new T.TorusGeometry(0.278,0.04,5,steps).translate(0,0,0.054),0x775c47,surface.girder);
  part(new T.CylinderGeometry(0.095,0.105,0.255,10).rotateX(Math.PI/2),0x7f6550,surface.girder);
  for (let i = 0; i < 6; i++) {
    const angle = i * Math.PI / 3;
    part(new T.BoxGeometry(0.06,0.22,0.046).translate(0,0.168,0.035).rotateZ(angle),
      0x6c5748,surface.girder);
  }
  if (q === 3) {
    for (let i = 0; i < steps; i++) {
      part(new T.BoxGeometry(0.062,0.066,0.147).rotateY(i%2 ? -0.24 : 0.24)
        .translate(0,0.497,0).rotateZ(i * Math.PI*2/steps),0x493b31,surface.plain);
    }
  }
}

function crate(yard: Steelwork, x: number, base: number, z: number, yaw: number, w: number, q: Quality) {
  const panel = (u: number, y: number, v: number, width: number, h: number, d: number, color: number, rz = 0) =>
    yard.box(x + w*(u*Math.cos(yaw)+v*Math.sin(yaw)), base+w*y, z+w*(v*Math.cos(yaw)-u*Math.sin(yaw)),
      w*width,w*h,w*d,color,0,yaw,rz);
  panel(0,0.435,0,1,0.87,0.89,P.wood);
  for (const s of [-1,1]) {
    panel(s*0.421,0.44,0,0.078,0.894,0.949,P.darkSteel);
    panel(0,0.433+s*0.373,0.446,1.012,0.11,0.092,P.wood);
    if (q > 0) panel(0,0.398+s*0.142,0.446,0.963,0.014,0.014,0x382417);
  }
  panel(0,0.432,0.49,1.074,0.113,0.072,P.wood,0.752);
}

function heap(yard: Steelwork, dirt: YardDirt, b: Box, index: number, q: Quality) {
  const rand = seeded(441+index);
  const w = b.max.x - b.min.x, d = b.max.z - b.min.z;
  const cx = b.min.x + w/2, cz = b.min.z+d/2;
  const dir = index === 2 ? -1 : 1;
  const front = cz + d*0.5*dir;
  const paint = index === 2 ? [0x674d3a,0xe6d4ac,0x95b3c7,0x614936,0x737b7b]
    : [0xb58259,0xe6d4ac,0x95b3c7,0xb99f7c,0x899fa8];
  // Salvaged skip, full of cut scrap. Splay the upper layers against the wall.
  yard.box(cx,0.264,cz,w-0.072,0.531,d-0.066,0x57493e,0,0,0,surface.girder);
  for (const s of [-1,1]) {
    yard.box(cx+s*(w/2-0.071),0.312,cz,0.132,0.624,d,0x90705c,0,0,0,surface.girder);
    yard.box(cx,0.538,cz+s*(d/2-0.066),w,0.09,0.133,P.darkSteel);
  }
  for (let u = 0.14; u < w; u += 0.87) {
    yard.box(b.min.x+u,0.287,front,0.072,0.58,0.082,P.oldOxide,0,0,0,surface.girder);
    if (q > 1) yard.rivet(b.min.x+u,0.487,front+0.041*dir,0.029,q,dir===1 ? 0 : Math.PI);
  }
  dirt.contact(cx,cz,w*1.87,d*1.6,0.85);
  for (let i = 0; i < [12,24,32,48][q]; i++) {
    const x = cx + (rand()-0.5)*(w-0.87), z = cz+(rand()-0.5)*(d-0.61);
    const height = (0.51 + 0.33*(1-Math.abs(x-cx)*1.6/w) + rand()*0.16)
      * (b.max.y - 0.22) - 0.03;
    const rx = rand()*1.46-0.73, ry = rand()*1.6-0.8, rz = 1.53*rand()-0.76;
    const length = 0.7 + rand()*0.96;
    // Set the long axis into the mass of the heap. A torn lower edge is
    // buried; a buckled upper edge makes the skyline of each pile unique.
    if (i % 5 === 2) {
      yard.sheet(x,height,z,length,0.827,paint[(i+index)%paint.length],ry,rz,rx,surface.sheet,0.18);
    } else if (i % 3 === 1) {
      yard.box(x,height,z,length,0.103,0.165,i%2 ? P.wood : P.oldOxide,rx,ry,rz,
        i%2 ? surface.timber : surface.girder);
    } else {
      yard.box(x,height-0.128,z,length*0.64,0.41,0.639,paint[i%5],rx,ry,rz,surface.girder);
    }
  }
  // Distinct silhouette per heap. Stacked crates, a fallen drum, a loose
  // wheel, hose and bent plate should still read after dropping the fine junk.
  const side = index === 0 ? 1 : -1;
  const nearX = cx + side*(w/2-0.65);
  const back = cz - dir*(d/2-0.72);
  crate(yard,cx-side*0.35,0.51,back,side*0.23,1.31,q);
  crate(yard,cx-side*0.35,1.684,back,-side*0.13,0.88,q);
  drum(yard,[nearX,0.519,front-0.67*dir],-0.165*side,0.21,index === 2 ? 0x524539 : 0xb19371,q);
  drum(yard,[cx-side*(w/2-0.78),0.585,front-0.73*dir],-1.4*dir,-side*0.26,0x96bccd,q);
  wheel(yard,cx+0.24*side,0.539,front-0.175*dir,index===2 ? Math.PI : -0.318*side,q);
  if (index === 1) {
    // Rusted remains of a tank nose and bent catcher, rising behind the heap.
    yard.sheet(cx+0.36,1.74,back+0.16,2.17,1.66,0x899298,-0.41,-0.2,-0.4,surface.graffitiAlt,0.27);
    yard.rod([cx+1.6,0.58,back],[cx+0.84,3.48,back-0.25],0.121,0x765348,10,surface.girder);
    wheel(yard,cx+1.71,1.05,cz,-0.49,q);
    drum(yard,[cx-1.41,1.027,back],-0.29,-0.55,0xa36a3c,q);
  }
  if (q > 0) {
    const coiled = q === 3 ? 6 : 4;
    for (let i = 0; i < coiled; i++) {
      yard.add(new T.TorusGeometry(0.338+i*0.017,0.031,5,18+q*3)
        .rotateX(0.47).rotateY(-side*0.45).translate(nearX,0.68+i*0.049,front-0.03*dir),
        i%2 ? 0x382f28 : 0x2c2623,surface.plain);
    }
    yard.cable([[nearX,0.85,front],[nearX-side*0.58,0.64,front],[nearX-side*0.79,0.16,front+0.15*dir],
      [nearX-side*0.94,0.042,front+0.36*dir],[cx-side*0.24,0.042,front+0.66*dir]],0.029);
  }
  for (let i = 0; i < q*15+8; i++) {
    const x = cx + (rand()-0.5)*w, z = front + dir*rand()*1.27;
    if (i%6 === 0) dirt.grass(x,z,0.23+0.28*rand(),13);
    else if (i%5 === 1) yard.box(x,0.026,z,0.114,0.046,0.21+rand()*0.49, P.wood,0,rand()*3);
    else dirt.stone(x,z,0.029+rand()*0.084);
  }
}

export function scrapHeaps(yard: Steelwork, dirt: YardDirt, q: Quality) {
  SCRAP_BINS.forEach((b, i) => heap(yard,dirt,b,i,q));
}

// Bake the light reflected off the open lane into the salvage batch. Faces
// turned towards the sand catch more warmth than the tops and deep creases.
export function scrapBounce(geometry: T.BufferGeometry) {
  const { position, normal, color } = geometry.attributes;
  const [west, east] = SCRAP_BINS;
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i), z = position.getZ(i);
    const side = x <= west.max.x && z >= west.min.z ? 1 : x >= east.min.x && z <= east.max.z ? -1 : 0;
    if (!side) continue;
    const facing = 0.57*side*normal.getX(i) + 0.72*normal.getZ(i) - 0.39*normal.getY(i);
    // Dark rubber absorbs most of the bounce. Keep the hoses and treads
    // distinct from the oxidized panels behind them.
    const red = color.getX(i), green = color.getY(i), blue = color.getZ(i);
    const albedo = T.MathUtils.smoothstep(Math.max(red,green,blue),0.05,0.12);
    // The east bin opens onto the broader sand apron beside the ramp.
    const fill = albedo * (side < 0 ? 1.55 : 1) * (0.09 + 0.24*Math.max(0,facing));
    color.setXYZ(i, red*1.25 + fill, green*1.26 + fill*0.79, blue*1.27 + fill*0.59);
  }
}
