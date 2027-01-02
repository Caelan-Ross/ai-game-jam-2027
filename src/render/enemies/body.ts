import { enemyAnatomy } from '../../sim/enemies/anatomy';
import type { Role } from '../../sim/enemies/types';
import { PALETTE as P, surface } from '../lowPolyFactory';
import { Pattern, sides } from './forge';
import { helmet } from './helmets';
import { hardware } from './hardware';

export function proportions(role: Role) {
  const heavy = enemyAnatomy(role).rig === 'Heavy';
  const pipe = role === 'reel_hand' || role === 'bell_runner' || role === 'pipe_captain';
  const flame = role === 'sweeper' || role === 'fan_gunner' || role === 'flame_captain';
  const paint = pipe ? P.pipe : flame ? P.flame : P.rail;
  return {
    heavy, pipe, flame, rail: !pipe && !flame, paint,
    hip: heavy ? 1.015 : 0.914, shoulder: heavy ? 0.377 : 0.265,
    chest: heavy ? 1.44 : 1.237, stance: heavy ? 0.30 : 0.195,
    thigh: heavy ? 0.49 : 0.417, shin: heavy ? 0.488 : 0.462,
    arm: heavy ? 0.464 : 0.382, forearm: heavy ? 0.478 : 0.374,
  };
}
type Cut = ReturnType<typeof proportions>;

function vest(m: Pattern, p: Cut) {
  const c = m.on('chest'), b = m.on('pelvis'), neck = m.on('neck');
  const {heavy, paint, pipe, rail} = p;
  const w = heavy ? 682 : 472, f = heavy ? 216 : 151;
  const bib = pipe ? paint : rail ? P.gunmetal : 0x814023;
  // Bellows are independent of the helmet and shoulder rolls.
  neck.shell(P.oil,[[-335,236,229],[-104,217,207],[-57,197,178]],0.26);
  neck.shell(pipe ? 0x825032 : P.darkSteel,[[-268,284,261],[-241,320,283],
    [-180,244,249],[-137,250,223]],0.26,[0,0,0],[0,0,0.08],pipe ? surface.cloth : surface.steel);
  if (m.near) neck.shell(pipe ? P.wood : P.steel,[[-219,283,261],[-208,295,273]],0.27,
    [0,0,0],[0,0,-0.04]);
  if (heavy) {
    // Lamellar apron. The asymmetrical split clears the weapon-side thigh.
    b.plate(P.oil,[[-259,139],[244,175],[226,-201],[41,-216],[-194,-146]],49,[0,21,170],[-0.22,0,0]);
    for (const s of sides) {
      const material = pipe ? P.pipe : rail ? P.gunmetal : P.copper;
      b.plate(material,[[-94,122],[99,130],[89,-120],[-67,-98]],27,
        [s*111,-32+s*-18,216],[-0.25,0,s*0.09]);
      b.bolt(111*s,28,221,13);
      c.box(249*s,57,136,111,226,74,P.darkSteel,0,0.36*s,-0.29*s);
      c.box(249*s,64,169,84,221,35,paint,0,0.36*s,-0.29*s);
    }
  }
  c.shell(0x624c3c,[[-334,w*0.65,f*1.45,-22],[-100,w*0.89,f*1.8],[131,w,f*1.83],
    [202,w*0.6,f*1.28]],0.22,[0,0,0],[0,0,0],surface.cloth);
  c.shell(P.darkSteel,[[-206,w*0.81,f*1.73],[-74,w*0.95,f*2],[140,w+8,f*1.99],[191,w*0.79,f*1.62]],0.18);
  c.shell(bib,[[-172,w*0.71,f*1.9],[-43,w+6,f*2.21,8],[114,w+14,f*2.05,9],[159,w*0.83,f*1.87]],0.17,[0,0,0],[0,0,0],p.flame ? surface.steel : undefined);
  c.shell(P.oil,[[136,w*0.55,f*1.59],[198,w*0.72,f*1.76],[249,w*0.46,f*1.29]],0.24);
  c.shell(pipe ? 0x85583e : P.steel,[[184,w*0.6,f*1.67],[204,w*0.72,f*1.85],
    [219,w*0.69,f*1.72]],0.26);
  // One buckled sling crosses the cuirass. Webbing continues over the back.
  const z = f*1.11+11;
  c.box(-9,4,z,54,heavy ? 508 : 446,19,0x483329,-0.03,0,-0.77,surface.leather);
  c.box(48,57,z+12,72,55,16,P.nickel,0,0,-0.77);
  c.box(48,57,z+22,47,33,7,P.darkSteel,0,0,-0.77);
  c.box(-6,-7,-f*1.05,59,481,17,0x463a2e,0,0,0.84,surface.leather);
  if (c.near) {
    c.tally(-82,42,f*1.081+11);
    c.box(-116,-75,z-8,36,7,9,P.wornEdge,0,0,0.34);
    for (const s of sides) {
      c.bolt(s*w*0.29,98,f*1.03+10,12);
      c.bolt(s*w*0.20,-110,f*1.037+8,9);
    }
  }
  if (rail) for (const s of sides) {
    c.box(s*w*0.38,4,f*1.038,53,260,45,paint,0,s*0.45,-s*0.11);
    c.bolt(s*w*0.38,89,f*1.038+24);
  }
  b.shell(0x343a40,[[-110,w*0.68,234],[48,w*0.83,275],[133,w*0.68,257]],0.21,
    [0,0,0],[0,0,0],surface.cloth);
  b.shell(0x513726,[[27,w*0.95,348],[122,w*0.94,333]],0.22,[0,0,0],[0,0,0],surface.leather);
  b.box(0,72,178,115,94,29,P.steel);
  b.box(0,72,194,79,64,11,P.brass);
  b.box(0,72,203,46,29,9,P.oil);
  for (const s of sides) {
    const x = s*w*0.44;
    b.shell(0x71503b,[[-84,128,143],[67,137,174],[99,116,134]],0.15,[x,21,85],
      [-0.11,s*0.56,s*0.06],surface.leather);
    if (b.near) {
      b.box(x,58,156,127,69,24,P.wood,-0.18,s*0.56);
      b.bolt(x,44,170,10);
    }
  }
}

function pack(m: Pattern, p: Cut, role: Role) {
  const {heavy, pipe, flame} = p, k = m.on('chest');
  if (pipe) {
    const y = heavy ? 265 : role === 'reel_hand' ? 345 : 215;
    const x = heavy ? 413 : 312;
    k.rod([x,-205,-157],[x,y-121,-157],69,P.steel);
    k.rod([x,y-121,-157],[x+48,y-38,-148],73,P.gunmetal);
    k.rod([x+48,y-38,-148],[x+171,y+11,-120],72,P.steel);
    k.rod([x+142,y,-127],[x+177,y+14,-118],85,P.oldOxide);
    k.rod([x+173,y+12,-119],[x+192,y+18,-115],79,P.nickel);
    k.rod([x+192,y+18,-115],[x+193,y+19,-115],62,P.oil);
    k.box(x-80,6,-159,241,83,174,P.darkSteel);
    k.shell(0x5e4737,[[-257,292,129],[-154,326,192],[89,284,134]],0.19,
      [0,0,-207],[0,0,-0.071],surface.leather);
    k.box(0,12,-283,283,104,41,P.pipe,0.11,0,-0.09);
    for (const side of sides) k.box(side*89,-89,-291,37,311,21,P.oil);
    for (const d of [-116,y-119]) k.rod([x,d-16,-157],[x,d+17,-157],81,P.pipe);
  } else if (flame) {
    const x = heavy ? 459 : 275, top = heavy ? 302 : role === 'sweeper' ? 272 : 99;
    const radius = heavy ? 169 : 94;
    k.shell(P.darkSteel,[[-223,x*2,119],[35,x*2,129]],0.14,[0,0,-208]);
    if (m.near) {
      k.box(0,-63,-281,247,186,28,P.steel);
      for (let i = 0; i < 5; i++) k.box(-13,-14-i*27,-306,171,12,32,P.oil,-0.21);
      k.cable([[x,-205,-223],[144,-161,-308],[-138,-237,-289],[-x,-172,-241]],17,P.copper);
    }
    for (const s of sides) {
      const a = s*x;
      k.rod([a,-320,-218],[a,top-65,-218],radius,P.oil,10);
      k.rod([a,top-65,-218],[a,top,-218],radius,P.darkSteel,10,undefined,radius*0.55);
      k.rod([a,top,-218],[a,top+53,-218],radius*0.48,P.copper);
      k.rod([a,top+35,-218],[a,top+64,-218],radius*0.6,P.flame);
      for (const y of [-262,top-114]) {
        k.rod([a,y-16,-218],[a,y+17,-218],radius+8,P.flame,10);
        k.box(a,y,-218-radius,98,72,21,P.steel);
      }
      k.cable([[s*168,240,-174],[s*189,157,-308],[a,top+40,-271],
        [a,top+40,-224]],28,P.oil,7,6);
    }
    // A separate flexible bight has clearance to pitch upward on pressure.
    const hose = m.on('hose');
    hose.cable([[0,0,0],[131,-128,87],[184,-318,164],[161,-454,244],
      [34,-427,348],[-68,-294,365]],heavy ? 46 : 32,P.darkSteel,m.near ? 18 : 8,7);
    hose.rod([131,-139,87],[151,-185,109],heavy ? 57 : 39,P.brass);
    hose.rod([-65,-292,364],[-88,-266,363],53,P.flame);
    if (heavy) k.rod([x,top,-208],[525,302,-57],61,P.copper);
    else k.rod([263,-246,-110],[358,-256,162],47,P.steel);
  } else {
    k.box(0,-32,-190,388,396,116,P.darkSteel);
    for (const s of sides) {
      k.box(s*129,-17,-246,66,367,46,P.rail);
      k.rod([s*129,-196,-273],[s*129,88,-273],19,P.nickel);
    }
  }
}

function limbs(m: Pattern, p: Cut) {
  const {heavy, rail, pipe, paint} = p;
  for (const s of sides) {
    const thigh = m.on(s < 0 ? 'thighL' : 'thighR'), shin = m.on(s < 0 ? 'shinL' : 'shinR');
    const boot = m.on(s < 0 ? 'bootL' : 'bootR'), arm = m.on(s < 0 ? 'armL' : 'armR');
    const cuff = m.on(s < 0 ? 'cuffL' : 'cuffR'), hand = m.on(s < 0 ? 'handL' : 'handR');
    // Upper and lower bones are pressed on a common 400 mm jig pointing down.
    // The solver supplies the actual lengths and the heavy transverse gauge.
    thigh.shell(0x444346,[[-412,154,154],[-187,214,214,12],[-73,242,236],[12,205,191]],0.29,
      [0,0,0],[0,0,0],surface.cloth);
    thigh.shell(heavy ? paint : 0x65513b,[[-125,39,108],[-57,62,156],[96,54,166]],0.17,
      [s*96,-165,23],[-0.1,s*0.12,-s*0.07],heavy ? undefined : surface.leather);
    if (m.near) {
      thigh.box(s*98,-171,24,71,54,177,0x4a382c,-0.06,s*0.08,0,surface.leather);
      thigh.box(s*128,-163,1,17,61,72,P.steel);
      thigh.box(s*82,-146,101,48,38,26,P.brass);
    }
    thigh.rod([0,-334,0],[0,-266,0],111,P.oil,8);
    shin.shell(0x493e33,[[-404,142,156],[-269,179,179,-23],[-127,199,187,-18],[-33,143,165]],0.24,
      [0,0,0],[0,0,0],surface.leather);
    shin.plate(heavy || rail ? P.steel : 0x76634c,[[-78,9],[-42,49],[66,27],[82,-72],
      [48,-215],[-29,-252],[-61,-166]],65,[0,-128,64],[-0.08,0,0]);
    shin.shell(P.oil,[[-83,176,201,23],[40,218,213],[89,169,169]],0.26);
    shin.plate(rail || heavy ? paint : P.gunmetal,[[-93,51],[-60,81],[74,81],[102,24],
      [62,-86],[-48,-104],[-89,-44]],61,[0,0,111],[0,0,s*0.065]);
    shin.bolt(s*57,26,144,15);
    if (m.near) {
      shin.box(0,-58,142,104,12,9,P.oil,0,0,0.11*s);
      shin.box(s*11,-40,143,112,8,9,P.wornEdge,0,0,0.11*s);
      shin.rod([s*91,0,0],[s*128,0,0],58,P.oil,8);
      shin.rod([s*118,0,0],[s*143,0,0],32,P.nickel,6);
      boot.box(0,71,-2,155,51,179,P.darkSteel);
    }
    if (rail) {
      shin.rod([s*113,11,0],[s*126,-211,0],26,P.darkSteel);
      shin.rod([s*126,-193,0],[s*111,-349,0],17,P.nickel);
      shin.rod([s*121,-171,0],[s*124,-210,0],32,P.rail);
      shin.box(s*89,-335,0,85,26,61,P.steel);
    }
    boot.shell(P.oil,[[-100,185,335,56],[-61,198,343,56],[-44,193,333,56]],0.17);
    boot.shell(0x584434,[[-57,191,329,52],[-9,185,307,54],[67,158,196,-3]],0.18,
      [0,0,0],[0,0,0],surface.leather);
    boot.shell(P.steel,[[-54,198,146,154],[-9,195,123,156],[14,165,92,143]],0.17);
    if (m.near) {
      boot.box(0,24,101,161,36,48,P.oldOxide,0.46);
      boot.bolt(s*62,27,128,9);
      boot.box(0,-49,225,115,7,6,P.nickel);
      shin.box(0,-288,93,128,23,21,pipe ? P.tape : P.steel);
      shin.box(-15,-231,103,55,7,8,P.dust,-0.1,0,0.16);
    }

    arm.shell(0x62584d,[[-419,151,159],[-236,184,203],[-81,217,220],[27,165,165]],0.28,
      [0,0,0],[0,0,0],surface.cloth);
    const shoulder = pipe || heavy || s === 1 ? paint : P.gunmetal;
    arm.shell(P.darkSteel,[[-196,241,255],[-44,253,276],[85,167,182]],0.26);
    arm.shell(shoulder,[[-105,271,290],[-17,277,285],[70,225,237],[101,135,149]],0.23);
    arm.shell(P.steel,[[-214,219,224],[-169,251,273],[-138,244,248]],0.23);
    arm.bolt(12,-46,145,16);
    if (heavy) {
      arm.shell(P.darkSteel,[[-88,317,344],[-14,326,356],[91,269,265],[125,172,192]],0.26);
      arm.shell(paint,[[-48,347,367],[22,341,357],[102,283,272],[141,178,205]],0.24);
      arm.bolt(9,-12,184,20);
    }
    if (rail) arm.plate(paint,[[0,0],[60,0],[77,191],[0,116]],101,[s*128,-119,2],[0,0,-s*0.16]);
    if (m.near) {
      arm.box(s*115,-81,53,26,37,52,P.wornEdge,0,-s*0.39,0.18);
      arm.box(s*120,-49,48,21,15,33,P.oldOxide,0,-s*0.39,-0.27);
      arm.box(s*78,-118,112,31,20,29,P.oil,0,-s*0.53);
      arm.rod([0,-357,0],[0,-322,0],97,P.darkSteel);
    }
    cuff.shell(P.darkSteel,[[-375,132,127],[-223,179,183],[-86,206,199],[48,146,154]],0.26);
    cuff.shell(rail ? P.steel : 0x654634,[[-282,177,159],[-117,205,201],[-78,197,192]],0.26);
    cuff.rod([0,-346,0],[0,-266,0],85,pipe ? P.tape : paint);
    if (pipe) cuff.box(s*74,-317,36,21,74,43,P.tape,0,-0.37,s*0.51);
    hand.shell(0x382f28,[[-82,101,127],[-33,153,163],[59,138,148],[81,81,111]],0.23,
      [0,0,0],[0,0,0],surface.leather);
    hand.box(s*57,41,-13,46,69,117,P.wood,0.27,0,-0.34*s);
    if (m.near) for (let i = 0; i < 4; i++) {
      hand.box(-s*47,-29,53-i*33,81,87,28,i === 1 ? P.tape : 0x5b4839,0,0,-s*0.18,surface.leather);
    }
  }
}

function fittings(m: Pattern, p: Cut) {
  const {heavy, paint} = p;
  const plate = m.on('weak'), pin = m.on('pin');
  const r = heavy ? 122 : 95;
  plate.disc(P.oil,0,0,-47,r,92,8);
  plate.disc(paint,0,0,0,r*0.91,24,8);
  plate.disc(P.darkSteel,0,0,17,r*0.77,26,8);
  pin.disc(P.brass,0,0,34,r*0.66,21,6);
  pin.disc(P.wornEdge,0,0,47,r*0.47,14,6);
  plate.disc(P.oil,0,0,56,r*0.22,8,6);
  if (m.near) for (const s of sides) plate.bolt(s*r*0.81,0,16,8);
  if (heavy) {
    const g = m.on('guard');
    g.plate(P.oil,[[-290,194],[-192,261],[179,246],[299,144],[239,-132],[76,-244],
      [-181,-192],[-292,-67]],101,[0,0,0]);
    g.plate(paint,[[-273,166],[-185,245],[161,227],[281,137],[222,-129],[58,-217],
      [-144,-182],[-269,-58]],44,[0,0,63]);
    if (p.pipe) {
      // Split apron, its lower edge cut into overlapping brass leaves.
      for (let i = 0; i < 4; i++) {
        const x = i*100-152, gap = 38*(i%2);
        g.plate(i%2 ? P.darkSteel : P.oil,[[-54,25],[54,23],[45,-108+gap],
          [-16,-128+gap],[-46,-101+gap]],46,[x,-162,33]);
        g.box(x,-227+gap,60,81,24,16,paint,0,0,0.19);
      }
      for (const s of sides) {
        g.box(s*103,16,92,241,49,21,P.oil,0,0,s*0.51);
        g.box(s*103,78,92,242,10,19,P.wornEdge,0,0,s*0.51);
      }
      g.tally(-61,-111,86);
    } else if (p.flame) {
      // Cast heat shield with a flanged, finned furnace door.
      g.disc(P.copper,0,8,86,181,42,12);
      g.disc(P.oil,0,8,109,150,16,12);
      for (let i=-2;i<=2;i++) {
        g.box(i*49,8,125,23,266-16*i*i,37,paint,-0.04,0.26);
      }
      for (const s of sides) g.box(s*223,25,82,38,215,41,P.darkSteel,0,0,-s*0.16);
    } else {
      // The Rail captain's pilot has splayed iron teeth and a central keel.
      for (const s of sides) {
        g.box(s*132,70,113,258,81,46,P.darkSteel,0,s*0.25);
        g.box(s*147,-123,151,295,38,53,P.nickel,0,s*0.29);
        for (let i=0;i<4;i++) {
          const x = 44+62*i;
          g.box(s*x,-39,144-17*i,41,302-14*i,40,i%2 ? P.gunmetal : P.steel,-0.23,0,s*0.11);
        }
      }
      g.box(0,-32,171,47,339,50,paint,-0.22);
    }
    for (const s of sides) {
      g.bolt(s*172,151,85,16);
      g.bolt(s*131,-123,85,12);
    }
  }

  m.on('scale').plate(P.rust,[[-74,-23],[-42,86],[-17,21],[18,49],[71,-34],
    [2,-15],[-31,-47]],41,[0,0,0]);
  const char = m.on('char');
  char.disc(0x131b20,0,0,0,78,23,8);
  char.plate(P.scorchCore,[[-22,-24],[12,59],[24,-19]],38,[0,0,4]);
  m.on('seam').box(0,0,0,33,214,19,0xc2edff,0,0,-0.24);
}

export function buildEnemy(role: Role, near: boolean) {
  const m = new Pattern(near), p = proportions(role);
  helmet(m,role);
  vest(m,p);
  pack(m,p,role);
  limbs(m,p);
  fittings(m,p);
  if (p.heavy || role === 'brakeman') {
    // Telescoping tie from elbow to guard, or shin to the knee crank.
    const link = m.on('link');
    link.rod([0,0,0],[0,-400,0],27,P.nickel);
    link.rod([0,-15,0],[0,-245,0],44,P.darkSteel);
    link.rod([0,-202,0],[0,-244,0],51,p.paint);
  }
  hardware(m,role,p.paint);
  const geometry = m.finish();
  geometry.name = role + (near ? '-close' : '-distant');
  return geometry;
}
