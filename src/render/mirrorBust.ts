import { PALETTE as P, surface } from './lowPolyFactory';
import { ScrapKit } from './weapons/frames';
import { HandMesh, type Finish, v } from './weapons/handMesh';

export const REFLECTION_ONLY = 2;

/** A small, self-contained bust. Its origin is the dominant eye, looking -Z.
 * Keep the cap, goggles and scarf off the gameplay and shadow camera layers. */
export function makeMirrorBust() {
  const k = new ScrapKit('10x');
  k.root.name = 'mirror-bust';
  k.material.envMapIntensity = 1.5;
  const m = new HandMesh(k,1);
  const skin: Finish = [0xc98b69,surface.skin], cheek: Finish = [0xde9d72,surface.skin];
  const shadow: Finish = [0x9b5a43,surface.skin], beard: Finish = [0x643932,surface.leather];
  const iron: Finish = [P.steel,surface.steel], oil: Finish = [P.oil,surface.leather];
  const copper: Finish = [P.copper,surface.rust], sand: Finish = [P.ivory,surface.cloth];
  const coat: Finish = [0x434650,surface.cloth], cable: Finish = [0x9c6641,surface.leather];
  const amber: Finish = [0xe7a335,surface.yellow], dark: Finish = [0x281e1e,surface.plain];
  const n = v(0,0,-1);
  const cut = (rows: [number,number,number,number,Finish][], bevel = 0.85) =>
    m.loft(rows.map(([y,w,d,z,finish]) => [v(-30,y,z),v(w,0,0),v(0,0,d),finish]),28,bevel);
  cut([
    [91,56,81,78,shadow],[65,78,93,80,skin],[25,87,99,80,skin],[0,88,95,84,shadow],
    [-32,84,96,79,cheek],[-49,76,90,77,skin],[-68,71,84,76,skin],
    [-91,60,72,66,shadow],[-104,45,51,40,beard],[-112,30,37,33,beard],
  ]);
  cut([[-87,60,71,71,coat],[-112,89,94,77,oil],[-128,102,107,78,cable],
    [-146,105,102,75,coat],[-164,136,99,85,oil],[-209,199,123,116,coat],[-288,215,136,140,coat]]);
  // A broken nose, pronounced cheek planes, stubble and an old scar.
  m.pad(v(-30,-31,-17),v(0,-0.19,-1),v(0,1,0),26,14,19,shadow,cheek,10);
  m.pad(v(-30,-62,-13),n,v(1,0,0),23,3,2,beard,dark,10);
  for (const s of [-1,1]) {
    const x = -30+s*45;
    m.pad(v(x,-40,-6),v(s*0.37,0.13,-1),v(1,0.36*s,0),24,13,6,skin,cheek,10);
    m.pad(v(-30+s*84,-25,58),v(s,0,-0.27),v(0,1,0),29,18,10,shadow,skin,12);
    for (let j=0;j<9;j++) {
      const l = 9+j*4;
      m.stroke(beard,v(-30+l*s,-76-j%3*4,-8+j*1.3),v(-30+(l+2)*s,-82-j%3*4,-7+j*1.3),1.2,0.3);
    }
    m.stroke(oil,v(-30+s*75,0,0),v(-30+s*95,11,112),17,15,10);
    k.pipe(P.oil,x,2,-19,45,33,32);
    k.pipe(P.copper,x,2,-37,42,13,32);
    k.ring(P.brass,x,2,-46,40,31,9,36);
    k.pipe(0x163b48,x,2,-46,31,8,36);
    k.pipe(0x328896,x,2,-51,29,4,36);
    m.pad(v(x,3,-52),n,v(0,1,0),27,27,5,iron,[0x225364,surface.polished],22,1);
    for (let i=0;i<8;i++) {
      const a = i*Math.PI/4;
      k.pipe(i%2 ? P.oil : P.nickel,x+35*Math.sin(a),2+35*Math.cos(a),-51,2.4,3,6);
    }
    for (const i of [-1,1]) m.stroke(sand,v(x-21,3+i*4,-57),v(x+3,21+i*4,-57),1.3,2);
    k.box(P.brass,-30+s*88,9,1,12,25,21,[0,s*0.16,0.08]);
  }
  m.stroke(shadow,v(-83,-38,-15),v(-72,-58,-9),2.3,1);
  m.stroke(sand,v(-85,-38,-15),v(-74,-58,-9),1.1,0.7);
  m.stroke(copper,v(-44,0,-37),v(-16,0,-37),7,6,8);
  // Asymmetric patchwork cap with a stitched peak and the remains of a
  // hazard stripe. Give the reflected silhouette a hard edge against sky.
  cut([[123,19,28,83,oil],[114,58,70,86,coat],[91,84,100,86,coat],
    [64,96,110,83,iron],[58,97,112,83,amber],[48,99,112,83,oil],
    [39,96,113,83,cable]],0.76);
  m.pad(v(-30,47,-19),v(-0.08,1,-0.07),v(1,0,0),105,60,6,oil,iron,24);
  m.stroke(amber,v(-118,39,-58),v(22,49,-80),4,2.4,7);
  m.pad(v(-75,76,-26),n,v(0.94,0.33,0),23,16,5,copper,amber,10,0.5);
  for (const x of [-86,-75,-64]) m.stroke(dark,v(x-5,82,-32),v(x+1,71,-32),2.2);
  m.finish();
  const root = k.finish();
  root.traverse(o => o.layers.set(REFLECTION_ONLY));
  return root;
}
