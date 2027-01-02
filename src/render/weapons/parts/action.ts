import * as T from 'three';
import { PALETTE as P, paintGeometry, surface } from '../../lowPolyFactory';
import type { ScrapKit } from '../frames';
import { billet, brass, ferrule, gunmetal, knurl, left, nickel, plate, rag, screw, spring, turned, up, weld, wire, type Point } from '../machining';
import { instrumentBatch } from './instruments';

const { degToRad, lerp } = T.MathUtils;
const axisX = -132, axisY = 19, closedZ = 78, stroke = 183;
const lock = degToRad(208), liftAngle = degToRad(65);

/** The shot and the shorter post-reload rack run on the same physical stops. */
export function poseBolt(moving: T.Object3D, lift: number, pull: number) {
  moving.rotation.z = -liftAngle*lift;
  moving.position.z = (closedZ + stroke*pull)*0.001;
  return stroke*pull*0.001;
}

// Sweep a hollow jacket in three arcs. The first arc is cut for the full
// stroke, the next only for the lock notch, and the last is unbroken.
// At each cut, join the outside to the bore via a bright 4 mm bevel.
function boltGuide(k: ScrapKit, facets: number) {
  const shell: number[] = [], rim: number[] = [], inside: number[] = [];
  const point = (r: number, a: number, z: number): Point => [r*Math.cos(a),r*Math.sin(a),z];
  const quad = (out: number[], a: Point, b: Point, c: Point, d: Point) =>
    out.push(...a,...b,...d,...b,...c,...d);
  const front = -191, rear = stroke+34, gap = 14;
  const half = degToRad(22), bevel = degToRad(5);
  const top = lock-liftAngle-half, bottom = lock-liftAngle+half, toe = lock+half;
  const edge = (a: number, outer: number, z: number, flare: number) => [
    point(43,outer,z+flare), point(39,a,z), point(31,a,z),
  ];
  function cut(a: Point[], b: Point[]) {
    quad(rim,a[0],b[0],b[1],a[1]);
    quad(inside,a[1],b[1],b[2],a[2]);
  }
  function skin(a: Point[], b: Point[], c: Point[], d: Point[]) {
    quad(shell,a[0],b[0],c[0],d[0]);
    quad(inside,d[2],c[2],b[2],a[2]);
  }
  function sector(start: number, end: number, low: number, high: number, back?: number) {
    const count = Math.ceil(facets*(end-start)/(2*Math.PI));
    const row = (i: number) => {
      const a = lerp(start,end,i/count), outer = a+lerp(low,high,i/count);
      return {
        nose: edge(a,outer,front,0), tail: edge(a,outer,rear,0),
        near: edge(a,outer,-gap,-4), far: edge(a,outer,back ?? 0,4),
      };
    };
    let a = row(0);
    for (let i=1; i<=count; i++) {
      const b = row(i);
      quad(shell,a.nose[0],a.nose[2],b.nose[2],b.nose[0]);
      quad(shell,a.tail[0],b.tail[0],b.tail[2],a.tail[2]);
      if (back === undefined) skin(a.nose,b.nose,b.tail,a.tail);
      else {
        skin(a.nose,b.nose,b.near,a.near);
        skin(a.far,b.far,b.tail,a.tail);
        cut(a.near,b.near);
        cut(b.far,a.far);
      }
      a = b;
    }
  }
  sector(top,bottom,-bevel,bevel,stroke+gap);
  sector(bottom,toe,bevel,bevel,gap);
  sector(toe,top+2*Math.PI,bevel,-bevel);
  cut(edge(top,top-bevel,stroke+gap,4),edge(top,top-bevel,-gap,-4));
  cut(edge(bottom,bottom+bevel,gap,4),edge(bottom,bottom+bevel,stroke+gap,4));
  cut(edge(toe,toe+bevel,-gap,-4),edge(toe,toe+bevel,gap,4));

  for (const [vertices,color] of [[shell,P.steel],[inside,P.oil],[rim,P.wornEdge]] as const) {
    const g = new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
    g.computeVertexNormals();
    k.add(g,color,axisX,axisY,closedZ);
  }
  // Inboard saddle and enamel nose band stay outside the moving cylinder.
  k.box(P.darkSteel,-82,axisY,30,32,62,261);
  k.pipe(P.pipe,axisX,axisY,-103,45,24,facets);
  if (k.machined) {
    // A turned retaining lip surrounds the opening without crossing the slot.
    turned(k,[axisX,axisY,closedZ+rear],facets,[
      [41,-13],[46,-10],[46,-4,nickel],[43,1],[31,1],[31,0],
    ],P.darkSteel);
    for (const z of [-56,239]) screw(k,[axisX-42,axisY-9,z],9,left);
  }
}

export function boltLever(k: ScrapKit) {
  const facets = k.machined ? 24 : k.detailed ? 16 : 12;
  boltGuide(k,facets);
  const lever = k.moving('elbow',axisX,axisY,closedZ);
  // A dark relief groove travels with the polished sleeve. The enlarged
  // rear boss clears the retaining lip even at the forward stop.
  const end = stroke+36;
  const groove: [number,number,number?][] = k.machined ? [[26,104],[24,106],[24,113],[26,115,nickel]] : [];
  turned(lever,[0,0,0],facets,[
    [0,-167],[26,-167,nickel],...groove,
    [26,end],[30,end],[30,end+10,nickel],
    [27,end+13],[0,end+13],
  ],P.darkSteel);
  screw(lever,[0,0,end+13],20);
  // Paint a single witness stripe across one flat. A bare hex would
  // look almost identical at the two ends of a 65 degree turn.
  lever.box(P.pipe,0,12,end+24.4,6,7,0.8);
  // Only the narrow journal crosses the wall. Flare out to the forged
  // elbow once clear of the outer skin, preserving the old grip position.
  const at = (r: number): Point => [r*Math.cos(lock),r*Math.sin(lock),0];
  lever.rod(nickel,at(22),at(57),9.5,9.5,k.machined ? 16 : 8);
  lever.rod(gunmetal,at(46),at(61),12,15,8);
  plate(lever,gunmetal,[0,0,0],[[-50,-12],[-77,-8],[-94,11],[-110,59],[-142,52],
    [-125,-2],[-100,-25],[-61,-38]],34,k.enhanced ? 3 : 0);
  const x = -126, y = 52;
  lever.pipe(P.oil,x,y,22,34,133,8);
  if (!k.enhanced) {
    for (let i=0; i<3; i++) lever.pipe(P.tape,x,y,i*33,36,29,8);
    lever.box(P.tape,x-37,y-9,58,6,38,17,[0,0,-0.35]);
    lever.pipe(P.oldOxide,x,y,93,22,10,6);
  } else {
    screw(lever,[-99,-2,17],10);
    for (let i=0; i<3; i++) {
      const angle = -Math.PI/2 + [0.07,-0.06,0.1][i];
      lever.add(new T.CylinderGeometry(36,37,30,k.machined ? 32 : 14,1,true),
        i === 1 ? P.dust : P.tape,x,y,i*33,[angle,0,0],surface.cloth);
    }
    rag(lever,[x-36,y-10,61],19,42,[0,1.1,-0.33]);
    turned(lever,[x,y,0],k.machined ? 32 : 14,[
      [34,82],[35,87,nickel,surface.polished],[31,91],[19,91],[18,89],
    ],P.darkSteel);
    screw(lever,[x,y,89],15,undefined,P.oldOxide);
  }
  if (k.detailed) {
    lever.box(P.oil,-76,-19,17,34,9,3,[0,0,-0.2]);
    lever.box(nickel,-76,-22,19,31,2,2,[0,0,-0.2]);
  }
  if (k.machined) {
    knurl(lever,[x,y,-30],34,18,28);
    weld(lever,[-104,-12,17],[-84,-19,17],3.7,7);
    for (let i=0; i<4; i++) {
      const stitch = x-17+i*8;
      lever.rod(P.oldOxide,[stitch,y+32,12],[stitch+4,y+33,23],1.6);
    }
  }
  const chargingHandle = k.machined ? lever.anchor('bolt-grip',x,y,42) : undefined;
  return { lever, chargingHandle };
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
