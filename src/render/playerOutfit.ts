import { surface } from './lowPolyFactory';
import { ScrapKit } from './weapons/frames';
import { HandMesh, type Finish, type Skin, v } from './weapons/handMesh';

// Same dyed canvas, saddle leather and blued rivets as the viewmodel sleeves.
// Each moving piece bakes to a single draw with the shared scrap material.
const coat: Finish = [0x4d525c, surface.cloth], slate: Finish = [0x68727b, surface.cloth];
const seam: Finish = [0x3c3841, surface.cloth], tape: Finish = [0xdbc9a7, surface.cloth];
const webbing: Finish = [0x99816a, surface.cloth], duck: Finish = [0x8a7d70, surface.cloth];
const patch: Finish = [0x988772, surface.cloth], rubber: Finish = [0x211e23, surface.plain];
const hide: Finish = [0x503932, surface.leather], welt: Finish = [0x82553d, surface.leather];
const worn: Finish = [0xad815a, surface.leather], iron: Finish = [0x505960, surface.steel];
const edge: Finish = [0x948b7b, surface.polished], rust: Finish = [0x924829, surface.rust];
const yellow: Finish = [0xe1a044, surface.steel], brass: Finish = [0xd29a56, surface.polished];
const front = -Math.PI / 2;
const upward = v(0,1,0), forward = v(0,0,-1), across = v(1,0,0);

type Cut = [height: number, width: number, depth: number, z: number, finish: Finish];
function shape(m: HandMesh, cut: Cut[], rounding = 0.8) {
  return m.loft(cut.map(([y,w,d,z,finish]) => [v(0,y,z), v(w,0,0), v(0,0,d), finish]), 24, rounding);
}

function binding(m: HandMesh, skin: Skin, start: number, end: number, a: number, b: number,
  material: Finish, lift = 1.4) {
  m.patch(skin, [[start,a,b,lift,material],[end,a,b,lift,material]], 12);
}

function jacket(kit: ScrapKit) {
  const m = new HandMesh(kit,1);
  // Stack the bib over the belt. Only the shoulder seam rolls back out
  // of the lens, leaving the front panel foreshortened at full down-pitch.
  const body = shape(m, [
    [552,205,97,86,seam], [472,224,124,58,coat], [386,208,122,41,slate],
    [327,196,119,30,coat], [269,191,118,23,coat], [217,184,117,15,slate],
    [160,185,135,12,coat], [126,187,134,7,slate], [105,182,137,5,coat],
    [83,177,140,0,seam], [0,174,132,8,coat], [-88,161,118,8,seam],
  ]);
  for (let row=1; row<9; row++) {
    const a = body.at(row,front,2), b = body.at(row+1,front,2);
    m.stroke(seam,a,b,10,10,6);
    m.stroke(iron,a.addScaledVector(forward,6),b.addScaledVector(forward,6),5,5,6);
    for (let i=0; i<6; i++) {
      const p = a.clone().lerp(b,i/6);
      p.z -= 4;
      m.stroke(i%2 ? edge : brass, p.clone().addScaledVector(across,-6),p.addScaledVector(across,6),1.6);
    }
  }
  const zip = body.at(4.45,front,17);
  m.pad(zip,forward,upward,16,10,6,edge,brass,10);
  m.stroke(brass,zip,zip.clone().add(v(8,-36,-9)),4,6);
  for (const s of [-1,1]) {
    for (let row=1; row<9; row++) {
      const centre = front+s*0.565;
      binding(m,body,row,row+1,centre-0.128,centre+0.128,webbing,6);
      for (const offset of [-0.084,0.084]) {
        m.stroke(welt,body.at(row,centre+offset,8),body.at(row+1,centre+offset,8),1.9);
      }
    }
    const a = front+s*0.565;
    binding(m,body,5.75,6.4,a-0.172,a+0.172,iron,9);
    binding(m,body,5.9,6.25,a-0.121,a+0.121,hide,12);
    binding(m,body,3.87,4.25,a-0.145,a+0.145,s > 0 ? tape : yellow,10);
    // Tension wrinkles pull diagonally into the waist seam.
    for (const j of [5,6,7,8]) {
      const p = body.at(j-0.35,front+0.55*s,2);
      m.stroke(seam,p,body.at(j+0.3,front+0.13*s,2),3,0.8);
    }
  }
  // The salvage sling lies on the bib. Sample both edges on the actual
  // coat facets so the binding follows the fabric folds down to the belt.
  for (let i=0;i<13;i++) {
    const row = 2.6+i*0.38, a = front+0.87-i*0.14;
    for (const [offset,w,lift,material] of [
      [0,0.204,24,hide],[0,0.15,27,welt],[-0.106,0.012,30,worn],[0.106,0.012,30,worn],
    ] as const) {
      const seat = (j: number) => lift-21*Math.max(0,1-j/3);
      m.patch(body,[[row,a+offset-w,a+offset+w,seat(i),material],
        [row+0.38,a+offset-w-0.14,a+offset+w-0.14,seat(i+1),material]],6);
    }
    if (i===8) {
      const p = body.at(row,a,34);
      m.pad(p,v(-0.12,0.4,-1),v(-0.93,-1,0),41,34,10,iron,edge,12,0.32);
      m.pad(p.add(v(-2,3,-10)),forward,v(-0.93,-1,0),27,24,5,rubber,hide,12,0.32);
      m.stroke(brass,p.add(v(-17,-21,-8)),p.clone().add(v(31,36,0)),4,4,8);
    }
  }
  m.finish();
}

function belt(kit: ScrapKit) {
  const m = new HandMesh(kit,1);
  const strap = shape(m, [
    [109,181,141,0,welt],[104,184,145,0,worn],[93,186,147,0,hide],
    [31,186,148,0,hide],[21,182,145,0,welt],[15,180,143,0,rubber],
  ]);
  for (const s of [-1,1]) {
    for (let i=0; i<8; i++) {
      const a = front+s*(0.25+i*0.082);
      for (const row of [1.9,3.15]) m.stroke(worn,strap.at(row,a,2),strap.at(row,a+s*0.045,2),1.5);
    }
    const p = v(s*135,43,-120);
    const normal = v(s*0.5,0,-0.86);
    m.pad(p,normal,upward,69,51,29,hide,welt,16,0.36);
    m.pad(p.clone().add(v(s*8,34,-16)),normal,upward,32,51,17,welt,hide,16,0.38);
    m.pad(p.clone().add(v(s*18,15,-30)),normal,upward,10,10,4,iron,brass,12,1);
    for (const x of [73,200]) {
      const a = front+s*(x === 73 ? 0.39 : 1.36);
      binding(m,strap,0,5,a-0.067,a+0.067,webbing,7);
      m.pad(strap.at(2.5,a,8),v(s*x/170,0,-1),upward,5,5,2,edge,brass,8);
    }
  }
  m.pad(v(0,65,-153),forward,across,59,38,12,iron,edge,12,0.32);
  m.pad(v(0,65,-167),forward,across,45,25,4,rubber,hide,12,0.33);
  m.stroke(brass,v(-54,65,-172),v(20,65,-174),5,3,8);
  for (const x of [-45,42]) m.pad(v(x,65,-174),forward,upward,6,6,2,rust,brass,10);
  m.finish();
}

function thigh(kit: ScrapKit, side: number) {
  const m = new HandMesh(kit,side);
  const trousers = shape(m, [
    [68,75,90,5,seam],[24,94,114,0,duck],[-63,107,120,-6,duck],
    [-139,110,120,-6,duck],[-191,101,112,-9,duck],[-257,93,110,-1,duck],
    [-289,96,111,0,patch],[-326,87,99,3,duck],[-353,90,99,3,seam],
    [-392,84,89,0,hide],[-457,69,77,1,duck],[-489,48,54,7,seam],
  ]);
  // Bellows pocket and hammer loop on the outside of each leg.
  m.patch(trousers, [[2.5,-1.36,0.13,4,webbing],[3,-1.4,0.2,13,patch],[5,-1.34,0.19,13,patch],
    [5.55,-1.27,0.1,5,webbing]], 12);
  binding(m,trousers,2.6,3.42,-1.43,0.21,webbing,17);
  binding(m,trousers,3.4,3.52,-1.41,0.2,welt,17);
  for (const a of [-1.1,-0.22]) {
    const p = trousers.at(3.26,a,17);
    m.pad(p,v(1,0,-1),upward,8,8,3,iron,brass,10);
  }
  for (let i=0; i<5; i++) {
    m.stroke(tape,trousers.at(3.6+i*0.33,-1.26,15),trousers.at(3.8+i*0.33,-1.26,15),1.6);
  }
  binding(m,trousers,7.65,8.6,-3.5,0.62,hide,4);
  binding(m,trousers,7.78,7.95,-3.5,0.62,welt,6);
  m.finish();
}

function greave(kit: ScrapKit, side: number) {
  const m = new HandMesh(kit,side);
  const leg = shape(m, [
    [50,63,62,0,seam],[12,78,82,0,duck],[-53,79,80,8,duck],[-111,86,92,14,duck],
    [-155,90,95,19,patch],[-178,89,92,21,duck],[-212,81,85,17,duck],
    [-240,80,85,13,webbing],[-258,71,72,11,duck],[-320,63,65,3,seam],[-432,63,64,0,hide],
  ]);
  binding(m,leg,2.05,2.7,-3.38,0.35,hide,4);
  const n = v(0,0.22,-1);
  m.pad(v(0,-1,-67),n,upward,101,85,33,rubber,hide,18,0.7);
  m.pad(v(0,0,-86),n,upward,88,75,25,rust,iron,16,0.48);
  m.pad(v(0,2,-109),n,upward,67,54,11,edge,iron,12,0.5);
  for (const s of [-1,1]) {
    m.pad(v(s*61,15,-105),n,upward,8,8,4,iron,brass,8);
    m.stroke(side===1 ? yellow : edge,v(-43,44+s*6,-111),v(44,39+s*6,-113),4,4);
    m.stroke(edge,v(s*37,-43,-133),v(s*22,-21,-128),1,2);
  }
  m.finish();
}

function boot(kit: ScrapKit, side: number) {
  const m = new HandMesh(kit,side);
  // Ankle is 102 mm above the contact surface. The reinforced toe, stitched
  // vamp and outsole all follow one last, including a slightly raised toe.
  const leather = shape(m, [
    [165,72,79,5,welt],[154,78,86,6,hide],[127,75,79,4,welt],
    [73,73,83,-5,hide],[30,74,98,-16,hide],[9,80,142,-55,welt],
    [-7,85,154,-66,hide],[-35,87,161,-75,hide],[-58,86,160,-75,welt],
    [-66,90,165,-75,worn],[-82,91,166,-75,rubber],[-95,87,164,-75,rubber],
  ],0.68);
  const toe = v(0,0.91,-0.41);
  m.pad(v(0,-8,-192),toe,across,78,47,14,iron,edge,16,0.61);
  m.pad(v(0,2,-198),toe,across,62,37,9,iron,iron,16,0.61);
  for (const x of [-51,51]) m.pad(v(x,13,-192),toe,upward,6,6,4,iron,brass,10);
  for (let j=0; j<5; j++) {
    const r = 2+j*0.52;
    const a = leather.at(r,-2.06,5), b = leather.at(r,-1.08,5);
    m.stroke(webbing,a,leather.at(r+0.45,-1.08,7),3,3,6);
    m.stroke(tape,b,leather.at(r+0.45,-2.06,7),2.5,2.5,6);
    for (const p of [a,b]) m.pad(p,forward,upward,6,6,3,brass,hide,8);
  }
  for (let z=-216; z<85; z+=36) m.stroke(rubber,v(-67,-95,z),v(67,-95,z),7,7);
  m.finish();
}

export function makeOutfit() {
  const kit = new ScrapKit('10x');
  kit.material.envMapIntensity = 1.7;
  kit.root.name = 'range-player';
  const hips = kit.moving('cartridge-belt',0,0,0);
  const torso = kit.moving('work-jacket',0,0,0);
  belt(hips);
  jacket(torso);
  const legs = ([-1,1] as const).map(side => {
    const id = side === 1 ? 'right' : 'left';
    const upper = kit.moving(id+'-thigh',0,0,0);
    const lower = kit.moving(id+'-shin',0,0,0);
    const sole = kit.moving(id+'-boot',0,0,0);
    thigh(upper,side);
    greave(lower,side);
    boot(sole,side);
    return { side, thigh: upper.root, shin: lower.root, boot: sole.root };
  });
  return { root: kit.finish(), hips: hips.root, torso: torso.root, legs };
}
