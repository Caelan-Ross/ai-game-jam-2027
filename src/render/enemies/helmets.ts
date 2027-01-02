import type { Role } from '../../sim/enemies/types';
import { PALETTE as P, surface } from '../lowPolyFactory';
import { Pattern, Press, sides } from './forge';

function lens(h: Press, eye: Press, x: number, y: number, z: number, r: number) {
  h.disc(P.oil,x,y,z-33,r+12,82);
  h.disc(P.brass,x,y,z,r+6,32,12);
  h.disc(P.oil,x,y,z+17,r-5,10,12);
  eye.disc(0x2f5650,x,y,z+22,r-13,5,12);
  h.disc(0x233736,x,y,z+25,r-20,5,12);
  if (!h.near) return;
  h.plate(0x779b8b,[[-r*0.5,r*0.25],[0,r*0.68],[r*0.47,r*0.39],[-r*0.37,0]],
    3,[x,y,z+28],[0,0,0],surface.polished);
  h.plate(P.ivory,[[-17,0],[-1,13],[15,16],[6,5]],3,[x-r*0.28,y+r*0.42,z+31]);
  for (const s of sides) h.bolt(x+s*(r+5),y,z+14,7);
}

function pipe(h: Press, eye: Press, role: Role) {
  if (role === 'pipe_captain') {
    h.shell(P.darkSteel,[[-225,294,304],[-107,451,414],[163,432,376],[234,290,317]],0.2);
    h.plate(P.pipe,[[-190,143],[-153,212],[136,203],[192,117],[180,-76],[84,-218],
      [-86,-201],[-183,-92]],47,[0,0,200],[-0.12,0,0]);
    h.box(0,41,235,376,87,49,P.oil);
    h.box(-5,85,255,418,30,74,P.steel,0,0,-0.026);
    eye.box(-13,43,261,280,24,8,0xffcf73);
    for (const s of sides) {
      h.rod([-s*163,142,0],[s*199,364,0],41,P.steel,8);
      h.rod([s*151,332,0],[s*201,364,0],52,P.pipe,8);
      h.rod([s*201,364,0],[s*212,371,0],45,P.oil,8);
      h.disc(P.oil,s*135,-93,224,76,79,8);
      h.disc(P.copper,s*135,-93,267,65,21,8);
      h.disc(P.darkSteel,s*135,-93,279,49,14,8);
      h.disc(P.nickel,s*135,-93,294,23,19,6);
      if (h.near) for (let i = 0; i < 3; i++) {
        h.box(s*135,-93,287,106,9,12,P.brass,0,0,i*1.047);
        h.bolt(s*(60+i*36),153-i*5,209,11);
      }
    }
    h.disc(P.oil,116,146,237,91,75);
    h.disc(P.brass,116,146,275,86,24,12);
    h.disc(P.wornEdge,116,146,288,69,6,12);
    h.rod([116,146,294],[157,183,294],6,P.rail,5,undefined,2);
    if (h.near) for (let i = -4; i <= 4; i++) {
      const a = i*0.48;
      h.box(116+Math.sin(a)*54,146+Math.cos(a)*54,292,6,13,4,P.oil,0,0,-a);
    }
    return;
  }

  // Sunburnt cheeks between a torn neck wrap and the mismatched eyecups.
  h.shell(0xd49665,[[-146,175,150,51],[-88,244,224,27],[37,287,273],[120,212,210]],0.24,
    [0,0,0],[0,0,0],surface.skin);
  h.shell(P.oil,[[-108,222,187,-41],[36,307,247,-33],[126,262,221,-32]]);
  h.shell(0x654333,[[-187,226,222],[-145,300,297,6],[-101,264,276,2]],0.23,
    [0,0,0],[0,0,-0.08],surface.cloth);
  h.plate(0xc48663,[[-23,-17],[1,43],[29,-20],[12,-28],[-18,-25]],43,[0,-36,145]);
  h.box(0,-86,145,83,7,16,0x381f18,0,0,-0.09);
  h.plate(0x926049,[[-70,-6],[-15,16],[65,6],[24,-24],[-27,-27]],35,[0,-109,134]);
  h.plate(0x5a3423,[[-64,4],[-45,23],[17,10],[56,15],[46,-11],[-40,-15]],23,[0,-119,146]);
  h.box(0,15,133,328,54,39,P.darkSteel);
  const bell = role === 'bell_runner';
  lens(h,eye,bell ? -102 : 110,13,181,bell ? 76 : 95);
  lens(h,eye,bell ? 74 : -67,21,156,bell ? 53 : 43);

  if (bell) {
    // A cut-out in the raised face shield straddles a bent retaining clip.
    h.shell(P.steel,[[65,341,328],[154,297,305],[185,215,223]]);
    h.plate(P.darkSteel,[[-238,-15],[-275,127],[-237,194],[-76,173],[-41,123],[45,115],
      [62,174],[198,187],[244,117],[216,-38],[26,5]],76,[0,107,81],[-0.49,0,-0.13]);
    h.plate(P.pipe,[[-227,-10],[-251,132],[-212,165],[-84,150],[-58,94],[57,101],
      [76,148],[183,161],[215,111],[194,-16],[28,14]],32,[0,114,127],[-0.49,0,-0.13]);
    h.plate(P.nickel,[[-54,8],[-70,149],[-35,125],[-23,187],[11,104],[36,163],[44,12]],
      53,[-138,215,40],[-0.25,0,0.28]);
    h.box(33,169,115,191,44,59,P.oil,-0.44,0,-0.13);
    h.box(32,168,144,159,12,11,P.steel,-0.44,0,-0.13);
    h.bolt(182,131,149,14);
    h.bolt(-189,180,122,10);
  } else {
    h.shell(0x92613e,[[34,354,332],[99,362,318],[168,285,303],[182,191,247]],0.29,
      [0,0,-13],[0.07,0,-0.19],surface.leather);
    h.shell(P.pipe,[[48,367,344],[95,368,333]],0.21,[0,0,-10],[0.07,0,-0.19]);
    h.shell(P.darkSteel,[[-15,391,332],[6,422,338],[17,407,308]],0.16,[0,114,107],[0.045,0,-0.15]);
    h.rod([-127,4,-18],[-227,76,-15],36,P.oldOxide);
    h.rod([-227,76,-15],[-267,193,-23],37,P.steel);
    h.rod([-257,172,-20],[-279,225,-25],46,P.nickel);
    h.rod([-279,225,-25],[-281,232,-26],31,P.oil);
    h.bolt(-155,33,94,16);
  }
}

function flame(h: Press, eye: Press, role: Role) {
  const boss = role === 'flame_captain', bell = role === 'fan_gunner';
  if (boss) {
    h.shell(P.oil,[[-245,546,459],[-170,476,442],[136,431,418],[192,352,329],[212,255,250]],0.29);
    h.shell(P.copper,[[-244,576,516],[-202,562,489],[-171,479,429]]);
    h.shell(P.flame,[[93,483,443],[145,463,423],[177,395,363]]);
    for (const s of sides) {
      // Short, wide-mouthed stacks at the outside of the bell. Their span
      // reads even when only the crown clears the top of a barricade.
      const x = s*246, z = -88;
      h.rod([x,-51,z],[x,261,z],70,P.darkSteel,8);
      h.rod([x,196,z],[x,248,z],85,P.flame,8);
      h.rod([x,246,z],[x,269,z],95,P.copper,8);
      h.rod([x,268,z],[x,283,z],79,P.oil,8);
      h.rod([x,282,z],[x,286,z],56,0x090e0e,8);
      h.disc(P.brass,s*197,-68,123,58,92,8);
    }
    h.shell(P.copper,[[-207,198,201,232],[-142,306,234,241],[-9,241,202,214]],0.16);
    h.box(0,-109,353,221,143,26,P.oil,0.19);
    for (let i = -3; i <= 3; i++) {
      h.box(i*32,-111,368,18,144,34,i%2 ? P.copper : P.flame,0.19,0,i*0.04);
    }
  } else if (bell) {
    h.shell(P.darkSteel,[[-149,415,353],[-79,385,351],[96,357,331],[141,287,258]],0.3);
    for (const y of [-144,85]) h.shell(P.flame,[[y,421,383],[y+32,419,381]],0.3);
    h.rod([0,132,0],[0,161,0],104,P.copper,10);
    h.shell(P.oil,[[-157,133,191,168],[-44,202,158,156],[-12,148,124,158]]);
    for (const s of sides) {
      h.rod([s*80,-53,109],[s*211,-128,219],76,P.oil,8);
      h.rod([s*150,-89,167],[s*203,-119,211],87,P.copper,8);
      h.rod([s*204,-119,211],[s*221,-128,225],81,P.darkSteel,8);
      h.rod([s*220,-128,225],[s*226,-132,230],54,P.nickel,8);
      h.rod([s*226,-132,230],[s*229,-134,233],39,P.oil,8);
    }
  } else {
    h.shell(P.oil,[[-175,208,245],[-66,375,346],[30,347,348],[162,230,243,-24],
      [216,107,135,-37]],0.28);
    h.shell(P.copper,[[152,244,255,-22],[175,208,219,-26],[183,181,205,-26]],0.28);
    h.disc(P.darkSteel,0,-71,185,93,126);
    h.disc(P.flame,0,-71,249,108,68);
    h.disc(P.oil,0,-71,298,91,42);
    h.disc(P.copper,0,-71,322,79,17);
    h.disc(0x17191a,0,-71,332,68,8);
    if (h.near) for (let i = -2; i <= 2; i++) {
      h.box(0,-71+i*22,338,119-i*i*10,7,6,P.steel);
    }
  }

  const w = boss ? 364 : bell ? 331 : 264, z = boss ? 210 : 168;
  h.shell(P.oil,[[0,w,72],[81,w+11,89]],0.15,[0,0,z]);
  eye.box(0,36,z+43,w-54,bell ? 29 : 18,7,0xff9031);
  h.box(0,73,z+36,w+12,17,31,P.copper);
  for (const s of sides) {
    h.bolt(s*(w/2-10),32,z+41);
    const r = boss ? 1.34 : 1;
    h.cable([[s*112*r,-67,144],[s*173*r,-131,119],[s*204*r,-198,28],
      [s*198*r,-224,-113],[s*162*r,-202,-233]],boss ? 34 : 25,P.darkSteel,h.near ? 10 : 5,6);
    h.rod([s*117*r,-78,138],[s*151*r,-104,132],boss ? 46 : 34,P.brass,8);
  }
}

function rail(h: Press, eye: Press, role: Role) {
  const boss = role === 'rail_captain', tower = role === 'surveyor';
  const w = boss ? 488 : tower ? 249 : 380;
  const crown = boss ? 193 : tower ? 254 : 137;
  const front = boss ? 220 : 173;
  h.shell(P.steel,[[-178,w*0.69,front*1.74,-11],[-35,w,front*2],[crown-14,w,front*2],
    [crown,w-26,front*2-25]],tower ? 0.22 : 0.12);
  h.shell(P.darkSteel,[[crown-44,w+16,front*2+12],[crown-11,w+18,front*2+17]],0.09);
  h.box(0,22,front,w+13,89,86,P.oil);
  for (const s of sides) {
    h.rod([s*(w/2-12),-28,0],[s*(w/2+16),-28,0],69,P.oil,8);
    h.rod([s*(w/2+15),-28,0],[s*(w/2+29),-28,0],51,P.rail,8);
    h.rod([s*(w/2+29),-28,0],[s*(w/2+36),-28,0],25,P.gunmetal,6);
    if (h.near) {
      h.box(s*(w/2-8),56,0,46,32,front*1.61,P.darkSteel);
      for (let i = -1; i <= 1; i++) h.box(s*(w/2),101,i*51,18,46,22,P.oil,0.19);
    }
  }
  h.box(0,72,front+29,w+36,35,113,P.darkSteel,0.085);
  eye.box(0,19,front+44,w-59,15,7,0xffb780);
  for (const s of sides) {
    h.bolt(s*(w/2-8),21,front+45);
    h.box(s*(w/2-26),-93,front-29,73,boss ? 202 : 146,145,P.gunmetal,0,0,-s*0.09);
    h.bolt(s*(w/2-20),-108,front+44,16);
    if (boss || !tower && s === 1) {
      // In side view the blade has a swept heel and a sheared, square leading edge.
      const x = boss ? s*124 : 0;
      h.plate(P.rail,boss
        ? [[-167,0],[-119,66],[86,246],[204,246],[129,0]]
        : [[-147,0],[-95,48],[76,156],[159,161],[116,0]],
        boss ? 78 : 49,[x,crown-14,11],[0,-Math.PI/2,0]);
      h.box(x,crown+12,0,91,42,294,P.oil);
    }
  }
  if (tower) {
    h.plate(P.rail,[[-117,0],[-109,106],[42,99],[87,132],[83,12]],54,
      [8,33,front+56],[0,0,-0.17]);
    h.box(-64,22,front+74,123,76,43,P.oil,0,0,-0.09);
    h.disc(P.nickel,-149,86,front+69,37,42,8);
    eye.disc(0xff5847,-64,23,front+101,23,11,8);
    h.box(0,183,front+3,29,84,21,P.rail);
  }
  const jaw = boss ? 196 : tower ? 93 : 133;
  for (const s of sides) {
    h.box(s*jaw*0.5,-112,front+62,jaw*1.24,boss ? 179 : 121,46,P.darkSteel,0,0.5*s);
    h.box(s*jaw*0.5,-62,front+87,jaw*1.18,23,16,P.rail,0,0.5*s);
    for (let i = 0; i < (boss ? 5 : 3); i++) {
      const d = 0.08+i/(boss ? 5 : 3);
      h.box(s*jaw*d,-126,front+97+jaw*(0.5-d)*0.54,boss ? 25 : 15,
        boss ? 159 : 98,28,P.gunmetal,-0.18,0.5*s);
    }
  }
}

export function helmet(m: Pattern, role: Role) {
  const h = m.on('head'), eye = m.on('glass');
  switch (role) {
    case 'reel_hand': case 'bell_runner': case 'pipe_captain': return pipe(h,eye,role);
    case 'sweeper': case 'fan_gunner': case 'flame_captain': return flame(h,eye,role);
    case 'brakeman': case 'surveyor': case 'rail_captain': return rail(h,eye,role);
  }
}
