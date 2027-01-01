import * as T from 'three';
import { PALETTE as P, paintGeometry, surface } from '../../lowPolyFactory';
import type { ScrapKit } from '../frames';
import { billet, brass, ferrule, gunmetal, knurl, left, nickel, plate, rag, screw, turned, up, weld, wire } from '../machining';

export function boltLever(k: ScrapKit, lever: ScrapKit) {
  // Dogleg and socket cut from one plate so they swing as one piece.
  plate(lever, gunmetal, [0,0,0], [[9,-14],[9,14],[-93,14],[-112,21],[-130,65],
    [-162,58],[-145,4],[-120,-14]], 34, 3);
  screw(lever, [-119,4,17], 10);
  lever.pipe(P.oil, -146,58,22,34,133,8);
  for (let i = 0; i < 3; i++) {
    const angle = -Math.PI/2 + [0.07,-0.06,0.1][i];
    lever.add(new T.CylinderGeometry(36, 37, 30, k.machined ? 32 : 14, 1, true),
      i === 1 ? P.dust : P.tape, -146,58, i*33, [angle,0,0], surface.cloth);
  }
  rag(lever, [-182,48,61], 19, 42, [0,1.1,-0.33]);
  turned(lever, [-146,58,0], k.machined ? 32 : 14, [
    [34,82], [35,87,nickel,surface.polished], [31,91], [19,91], [18,89],
  ], P.darkSteel);
  screw(lever, [-146,58,89], 15, undefined, P.oldOxide);
  if (!k.detailed) return;
  ferrule(k, P.darkSteel, [-108,13,136], 30, 24, 16);
  screw(k, [-108,13,153], 17);
  lever.box(P.oil, -54,-2,17,74,10,3);
  lever.box(nickel, -54,-6,19,69,2,2);
  if (!k.machined) return;
  knurl(lever, [-146,58,-30], 34, 18, 28);
  weld(lever, [-122,0,17], [-91,-3,17], 3.7, 7);
  for (const z of [-56, 121]) screw(k, [-113,7,z], 9, left);
  for (let i = 0; i < 4; i++) {
    const x = -163 + i*8;
    lever.rod(P.oldOxide, [x,90,12], [x+4,91,23], 1.6);
  }
}

export function ratchetDetails(k: ScrapKit, wheel: ScrapKit) {
  ferrule(wheel, P.darkSteel, [0,0,40], 79, 14);
  screw(wheel, [0,0,71], 19);
  for (let i = 0; i < 5; i++) {
    const a = i*Math.PI*0.4;
    const x = -Math.sin(a), y = Math.cos(a);
    billet(wheel, P.oil, [53*x,53*y,46], 26,29,5,7,[0,0,a]);
    if (k.detailed) screw(wheel,[53*x,53*y,49],5.5);
    if (k.machined) {
      billet(wheel, P.darkSteel, [86*x,86*y,23], 26,32,12,4,[0,0,a]);
    }
  }
  if (k.detailed) {
    billet(k, P.darkSteel, [-110,79,84], 32,48,47,7,[0,0,-0.58]);
    screw(k, [-110,79,108],10);
    if (k.machined) {
      knurl(wheel, [0,0,58], 32, 12, 16);
      wire(k,P.oldOxide,[[-86,36,-72],[-127,61,-38],[-145,75,18],[-123,80,65]],7,16,8,surface.rust);
    }
  }
}

// The plain atlas cell is the heat mask for the ratchet pawl. Derive its
// location from the same UV painter even when the surface atlas grows.
export function pawlMask(k: ScrapKit) {
  const plane = new T.PlaneGeometry();
  paintGeometry(plane, 0xffffff, surface.plain);
  const uv = plane.getAttribute('uv');
  const w = Math.round(0.95 / Math.abs(uv.getX(1)-uv.getX(0)));
  const h = Math.round(0.95 / Math.abs(uv.getY(2)-uv.getY(0)));
  const texels = new Uint8Array(w*h*4);
  const start = (Math.floor(uv.getX(0)*w) + w*Math.floor(uv.getY(0)*h))*4;
  texels.fill(255,start,start+4);
  const mask = new T.DataTexture(texels,w,h);
  mask.needsUpdate = true;
  k.material.emissiveMap = mask;
}

export function ramDetails(k: ScrapKit, ram: ScrapKit) {
  // Two split saddles bridge the jacket to the receiver. The relief line
  // terminates in the top of each saddle, never on the travelling piston.
  for (const z of [-113,46]) {
    billet(k, P.darkSteel, [-117,17,z], 103,94,36,9);
    k.ring(gunmetal,-202,17,z,67,60,28,24);
    screw(k,[-108,64,z],12,up);
    screw(k,[-152,60,z],9,up);
    k.anchor('ram-saddle-'+z, -117,17,z);
  }
  turned(k,[-202,17,95],32,[[46,-6],[61,-6],[61,1,nickel],[59,4],[48,4],[46,2],[46,-6]],
    brass,undefined,surface.polished);
  ferrule(k, P.steel, [-202,17,-121], 65, 24);
  ferrule(ram, P.darkSteel, [0,0,123], 76, 22);
  screw(ram, [0,0,170], 17, undefined, brass);
  billet(k, P.darkSteel, [-202,92,-122], 25,22,103,5,[-0.18,0,0]);
  if (!k.detailed) return;
  for (let i=0; i<5; i++) {
    const a = i*Math.PI*0.4;
    screw(ram, [42*Math.sin(a),42*Math.cos(a),148], 5);
    if (i%2 === 0) ferrule(k, gunmetal, [-202,17,-64+i*19], 65, 8);
  }
  for (const z of [-113, 46]) {
    k.rod(P.steel, [-202,44,z], [-245,69,z], 13,13,6);
    k.rod(brass, [-245,58,z], [-245,77,z], 15,15,6);
    screw(k, [-245,70,z], 9, up);
  }
  const hose: [number,number,number][] = [[-244,64,-113],[-254,82,-92],[-263,83,-25],[-257,78,21],[-244,64,46]];
  wire(k, P.oil, hose, 9, 14, 8);
  if (!k.machined) return;
  knurl(ram,[0,0,125],76,10,28);
  weld(k, [-214,95,-158], [-214,84,-80], 4, 12);
  for (const x of [-29,29]) {
    k.rod(gunmetal, [-202+x,65,-116], [-202+x,65,76], 7,7,16);
    screw(k, [-202+x,65,77], 8);
  }
  for (let i = 0; i < 3; i++) {
    const a = i*2*Math.PI/3;
    const curve = new T.CatmullRomCurve3(hose.map(p => new T.Vector3(...p)));
    const path = curve.getPoints(72).map((p,j) => {
      const u = a+j*0.6;
      return p.add(new T.Vector3(8*Math.cos(u),8*Math.sin(u),0)).toArray();
    });
    wire(k, gunmetal, path, 1.6, 72, 4, surface.polished);
  }
}
