import * as T from 'three';
import { PALETTE as P, surface } from '../../lowPolyFactory';
import type { ScrapKit } from '../frames';
import { billet, ferrule, gunmetal, knurl, nickel, screw, turned, weld } from '../machining';

const tau = Math.PI*2;

// The six-shot starter was cut from an old pump. A pair of retaining hoops
// gathers the long fluted casting, with a different witness mark at chamber 1.
export function pumpBands(k: ScrapKit) {
  for (const [z,tint] of [[-78,gunmetal], [51,P.darkSteel]]) {
    k.ring(tint,0,0,z,131,111,18);
    if (k.detailed) ferrule(k,nickel,[0,0,z-5],131.6,3.5,k.facets,undefined,surface.polished);
    if (k.machined) knurl(k,[0,0,z+1.6],130,8.2,54,undefined,0x877569);
  }
  for (let i = 0; i < 6; i++) {
    const angle = i*tau/6;
    const x = -Math.sin(angle), y = Math.cos(angle);
    const tint = i === 0 ? P.pipe : i % 2 ? 0x66747a : 0x827566;
    billet(k,tint,[x*124,y*124,-13.5],39,10,111,4,[0,0,angle],i ? surface.girder : surface.yellow);
    const axis: [number, number, number] = [-Math.PI/2,-angle,0];
    screw(k,[129*x,129*y,21],6.3,axis);
    if (k.detailed) {
      k.rod(P.oil,[129*x,129*y,-53],[129*x,129*y,-7],4.6,4.1,8);
      screw(k,[129*x,129*y,-49],5.8,axis);
    }
    if (k.machined) {
      // Scalloped locking tabs sit on the rim between cartridges. Tangential
      // ridges and a polished heel break up the silhouette as the drum turns.
      const phase = angle + tau/12;
      const u = -Math.sin(phase), v = Math.cos(phase);
      billet(k,gunmetal,[112*u,112*v,96],24,15,21,4,[0,0,phase]);
      screw(k,[112*u,112*v,106.5],5.1,undefined,brassPin);
      weld(k,[124*x+12*y,124*y-12*x,-67], [124*x-12*y,124*y+12*x,-67],3.9,7);
    }
  }
}

const brassPin = 0xc08a53;

// The drum is a single punched blank. Cut the flutes in the outside contour
// between chambers, leaving metal behind each lip. These holes also read from
// the front when the revolver is canted for a reload.
export function chamberedDrum(k: ScrapKit, color: number, cases: number[], count: number) {
  const large = count === 3;
  const bore = large ? 44.5 : 36;
  const sides = k.machined ? 32 : k.detailed ? 16 : 12;
  const pitch = tau/count;
  const shell = new T.Shape();
  const points: [number,number][] = [];
  for (let i=0; i<k.facets; i++) {
    const a = i*tau/k.facets;
    const distance = Math.abs((a % pitch)/pitch-0.5);
    const flute = k.detailed ? T.MathUtils.smoothstep(distance, 0, 0.24) : 1;
    const r = 126 - (1-flute)*(large ? 19 : 12);
    shell[i ? 'lineTo' : 'moveTo'](r*Math.sin(a), r*Math.cos(a));
  }
  for (let i=0; i<count; i++) {
    const x = 80*Math.sin(i*pitch), y = 80*Math.cos(i*pitch);
    points.push([x,y]);
    const hole = new T.Path();
    for (let j=0; j<sides; j++) {
      const a = -j*tau/sides;
      hole[j ? 'lineTo' : 'moveTo'](x+bore*Math.sin(a),y+bore*Math.cos(a));
    }
    shell.holes.push(hole);
  }
  const bevel = k.machined ? 1.7 : 1;
  k.add(new T.ExtrudeGeometry(shell, {
    depth: 220-2*bevel, bevelEnabled:true, bevelSize:bevel, bevelThickness:bevel, bevelSegments:1,
  }), color, 0, 0, -118+bevel);
  for (const [i,[x,y]] of points.entries()) {
    const r = bore-3;
    const primer = large ? 15 : 11;
    const finish = surface.polished;
    // Recessed primer inside a spun brass case with a bright rolled lip.
    turned(k,[x,y,0],sides,[
      [0,92,P.oil], [r,92,P.oil], [r,103], [bore,104, P.darkSteel],
      [bore,111,P.oil], [r-3,112], [r-3,117, P.wornEdge,finish],
      [r,118], [r,124,P.wornEdge,finish], [r-2,126], [primer+2,126,P.oldOxide],
      [primer,124,P.oil], [primer-2,124,nickel,finish], [primer-3,127,P.wornEdge,finish], [0,127],
    ], cases[i], undefined, finish);
    if (!k.detailed) continue;
    // Extractor arms reach under the neighbouring case rims.
    const a = -(i+0.5)*pitch;
    const span = large ? 54 : 33;
    billet(k, gunmetal, [-span*Math.sin(a),span*Math.cos(a),108], large ? 26 : 17,
      large ? 63 : 39, 12, 4, [0,0,a]);
    if (k.machined) {
      // Case-head impressions and a pair of strikes around each primer.
      turned(k,[x,y,126],sides,[[r-7,0],[r-7,0.65],[r-9,0.65],[r-9,0]],P.oldOxide);
      for (const s of [-1,1]) k.box(P.oldOxide,x+s*(r-12),y,126.3,2.3,7,1,[0,0,0.28]);
      screw(k, [-span*Math.sin(a),span*Math.cos(a),114],4.5);
    }
  }
  ferrule(k, P.oil, [0,0,108], large ? 37 : 32, 21, sides);
  k.pipe(P.steel, 0,0,126,30,32,6);
  screw(k, [0,0,142],14);
  if (k.machined) knurl(k, [0,0,113],large ? 37 : 32, 8, 28);
}
