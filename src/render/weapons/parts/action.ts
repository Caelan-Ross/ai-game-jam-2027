import * as T from 'three';
import { PALETTE as P, paintGeometry, surface } from '../../lowPolyFactory';
import type { ScrapKit } from '../frames';
import { billet, brass, ferrule, gunmetal, knurl, left, nickel, plate, rag, screw, spring, turned, up, weld, wire } from '../machining';
import { instrumentBatch } from './instruments';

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
    if (k.machined) {
      knurl(wheel, [0,0,58], 32, 12, 16);
      wire(k,P.oldOxide,[[-86,36,-72],[-127,61,-38],[-145,75,18],[-123,80,65]],7,16,8,surface.rust);
    } else {
      billet(k, P.darkSteel, [-110,79,84], 32,48,47,7,[0,0,-0.58]);
      screw(k, [-110,79,108],10);
    }
  }
}

/** The yoke shudders with the journal but never rotates with the teeth.
 * At lock the claw enters the first clockwise gap, 18° from vertical. */
export function ratchetBrake(k: ScrapKit, wheel: ScrapKit) {
  const yoke = k.moving('brake-yoke',0,0,0);
  const arm = k.moving('ratchet-pawl',0,0,0);
  const coil = k.moving('brake-spring',0,0,0);
  const pivot = new T.Vector3(0.092,0.112,0.044);
  // A sliding spindle, deep web and stepped pin back the red forging.
  plate(k,P.darkSteel,[-100,80,36],[[-19,32],[-21,61],[7,67],[32,32],[42,-44],[-5,-46]],37,4);
  k.pipe(gunmetal,-100,128,77,14,128,24);
  plate(yoke,gunmetal,[0,0,-29],[[-20,8],[-13,20],[12,19],[27,2],[36,-51],
    [25,-65],[3,-60],[-6,-27],[-20,-4]],24,3);
  turned(yoke,[0,0,0],28,[[13,-34],[22,-31],[22,-16,nickel],[20,-14],[13,-14],
    [13,14],[22,14],[22,19,nickel],[19,22],[0,22]],P.darkSteel);
  screw(yoke,[0,0,22],13,undefined,brass);
  // Chipped red edges, a raised spine and a recessed hot strip. Keep
  // the heat mask off the hex, spring and bare impact face.
  plate(arm,P.rail,[0,0,0],[[-76,3],[-66,21],[-55,26],[-26,20],[-7,20],
    [11,13],[16,0],[10,-17],[-9,-18],[-29,-10],[-49,-7],[-59,-11],[-72,-8]],27,3);
  plate(arm,0x602823,[0,0,14],[[-68,6],[-57,19],[-37,15],[-20,12],[-23,-3],[-49,-1]],4,1.2,undefined,surface.steel);
  plate(arm,0xd63424,[0,0,16],[[-62,7],[-56,14],[-27,9],[-28,3],[-51,3]],3,0.6,undefined,surface.plain);
  for (const x of [-53,-44,-35]) arm.rod(P.oil,[x,2,18],[x+4,15,18],1.4);
  arm.rod(nickel,[-59,26,13],[-40,22,13],1.5,0.4);
  // Soot-darkened shoulder with a single steel tooth reaching past the
  // face plate and down between the gear teeth, clear of the 87 mm hub.
  plate(arm,0x392b30,[0,0,-16],[[-76,3],[-68,16],[-53,12],[-51,-6],[-59,-14],[-73,-11]],
    58,2.5,undefined,surface.steel);
  plate(arm,nickel,[0,0,-17],[[-73,-6],[-55,-9],[-57,-24],[-63,-27],[-70,-24]],64,1.3,undefined,surface.polished);
  plate(arm,gunmetal,[0,0,15],[[-71,-7],[-57,-9],[-60,-18],[-63,-15],[-68,-21]],2,0.45);
  arm.rod(P.wornEdge,[-69,-23,15],[-64,-26,15],1.1,0.5);
  arm.anchor('brake-tooth',-63,-24,-44);
  screw(arm,[-65,1,15],5);

  // The eye on the arm travels in an arc. Stretch the helix along its
  // own axis between the two studs, keeping the diameter constant.
  for (const [part,x,y] of [[arm,-32,-5],[yoke,18,-49]] as const) {
    part.pipe(P.darkSteel,x,y,4,7,49,12);
    screw(part,[x,y,29],6,undefined,nickel);
  }
  spring(coil,brass,[0,0,0],6,66,8,2);
  const axis = new T.Vector3(0,0,1), span = new T.Vector3();
  const animate = instrumentBatch(k,yoke,arm,coil);
  const pose = (jammed: boolean, warning: boolean) => {
    yoke.root.rotation.y = wheel.root.rotation.y;
    yoke.root.position.copy(pivot).applyQuaternion(yoke.root.quaternion).add(wheel.root.position);
    arm.root.position.copy(yoke.root.position);
    arm.root.rotation.set(0,yoke.root.rotation.y,jammed ? 0 : warning ? -0.36 : -0.53);
    coil.root.position.set(-0.032,-0.005,0.025).applyQuaternion(arm.root.quaternion).add(arm.root.position);
    span.set(0.018,-0.049,0.025).applyQuaternion(yoke.root.quaternion).add(yoke.root.position).sub(coil.root.position);
    coil.root.scale.z = span.length()/0.066;
    coil.root.quaternion.setFromUnitVectors(axis,span.normalize());
    animate();
  };
  pose(false,false);
  return pose;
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
