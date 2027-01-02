import { PALETTE as P, surface } from '../../lowPolyFactory';
import type { ScrapKit } from '../frames';
import type { PartMounts, PartRegistrar } from '../types';
import { billet, ferrule, gunmetal, knurl, left, nickel, plate, rag, screw, spring, up, weld, wire } from '../machining';
import { chamberedDrum, cylinderYoke, pumpBands } from './cylinder';
import { palmBrake } from './palmBrake';

const brass = [0xcd984d, 0xecbd70, 0xac763e, 0xe1af5c, 0xb88041, 0xdca965];
const copper = P.copper;

function cylinder(base: ScrapKit, count: number, color: number, trim: (kit: ScrapKit) => void): PartMounts {
  const crane = base.machined ? cylinderYoke(base) : undefined;
  const k = crane?.rotor ?? base;
  trim(k);
  if (k.enhanced) chamberedDrum(k, color, brass, count);
  else {
    const large = count === 3;
    k.pipe(color, 0, 0, -8, 126, 220, 8);
    k.pipe(P.steel, 0, 0, 116, 31, 52, 6);
    k.pipe(P.oil, 0, 0, 145, 16, 8, 6);
    for (let i = 0; i < count; i++) {
      const a = i * Math.PI * 2 / count;
      const x = Math.sin(a) * 80, y = Math.cos(a) * 80;
      k.pipe(P.oil, x, y, 104, large ? 47 : 36, 19, 8);
      k.pipe(brass[i], x, y, 119, large ? 42 : 31, 14, 8);
      k.pipe(P.oldOxide, x, y, 128, large ? 17 : 11, 7, 6);
      k.pipe(P.wornEdge, x, y, 133, large ? 10 : 6, 4, 6);
    }
  }
  return { hooks: {
    cylinder: crane && { yoke: crane.yoke.root, drum: k.root },
    update(w) {
      const remaining = Math.min(1, w.cycleTicks / w.plans.revolver.cycleTicks);
      const cycle = Math.max(0, (remaining - 0.56) / 0.44) ** 2;
      k.root.rotation.z = (w.ammo.revolver.loaded + cycle) * Math.PI * 2 / count;
    },
    rollCylinder(radians) { k.root.rotation.z += radians; },
  } };
}

function tip(k: ScrapKit, length: number) {
  const z = 59 - length;
  k.box(P.darkSteel, 0, 95, z, 17, 66, 21);
  k.box(0xffbc46, 0, 132, z, 11, 16, 16);
  if (k.enhanced) {
    billet(k, P.darkSteel,[0,79,z],29,34,38,6);
    if (k.detailed) {
      screw(k, [0,83,z+20],7);
      k.box(nickel,0,102,z+11,13,5,2);
    }
    if (k.machined) for (let i=0; i<4; i++) k.box(P.steel,0,105+i*4,z+11,15,1.7,2);
  }
  return { muzzleTip: k.anchor('muzzleTip', 0, 0, -length),
    adsEyeAnchor: k.anchor('ads-eye', 0, 140, 990), adsFov: 42 };
}

function sleeve(k: ScrapKit, color: number) {
  k.forging(color, 0, -86, 0, 101, 170, 94, 13);
  k.box(P.darkSteel, 0, -178, 0, 118, 24, 113);
  for (const y of [-40, -140]) {
    if (k.enhanced) screw(k,[0,y,47],10);
    else k.pipe(P.wornEdge, 0, y, 49, 10, 10, 6);
  }
  if (k.detailed) {
    billet(k,gunmetal,[0,-162,0],117,16,108,6);
    screw(k,[-59,-161,21],8,left);
  }
}

export function registerRevolverParts(part: PartRegistrar) {
  part(1, 'gate_six', 'Salvage', base => cylinder(base, 6, P.oldOxide, k => {
    k.box(P.steel, -118, 0, 88, 24, 78, 33, [0, 0, -0.2]);
    k.pipe(P.wornEdge, -122, 22, 112, 10, 18, 6);
    if (k.enhanced) {
      pumpBands(k);
      billet(k, P.darkSteel, [-123,0,82], 22,95,28,6,[0,0,-0.18]);
      screw(k, [-119,-26,105],8);
      if (k.detailed) {
        k.rod(nickel,[-131,-32,86],[-137,29,86],9,9,14);
        ferrule(k,gunmetal,[-134,0,86],12,32,16,up);
        if (k.machined) {
          spring(k,brass[0],[-132,-24,86],12,48,5,2,up);
          weld(k,[-127,-18,98],[-133,11,96],2.6,6);
        }
      }
    }
  }));

  part(1, 'fan_wheel', 'Pipe', base => cylinder(base, 6, P.darkSteel, k => {
    if (k.machined) k.ring(P.pipe, 0, 0, 76, 130, 119, 32);
    else k.pipe(P.pipe, 0, 0, 76, 130, 32, 8);
    for (let i = 0; i < 16; i++) {
      const a = i * Math.PI / 8;
      k.box(P.wornEdge, -132 * Math.sin(a), 132 * Math.cos(a), 76, 23, 22, 35, [0, 0, a]);
    }
    if (k.enhanced) {
      ferrule(k, P.darkSteel,[0,0,62],131,12);
      for (let i=0; i<8; i++) {
        const a = i*Math.PI/4;
        if (k.detailed) screw(k,[132*Math.sin(a),132*Math.cos(a),94], 6);
        if (k.machined) {
          billet(k, P.pipe,[142*Math.sin(a),142*Math.cos(a),76],17,7,24,3,[0,0,-a]);
        }
      }
      if (k.machined) knurl(k, [0,0,61],131,9,56);
    }
  }));

  part(1, 'slag_three', 'Rail', base => cylinder(base, 3, P.steel, k => {
    for (let i = 0; i < 3; i++) {
      const a = (i * 2 + 1) * Math.PI / 3;
      k.box(P.rail, -118 * Math.sin(a), 118 * Math.cos(a), 0, 43, 33, 234, [0, 0, a]);
      k.pipe(P.steel, -117 * Math.sin(a), 117 * Math.cos(a), 122, 12, 11, 6);
    }
    if (k.enhanced) for (let i=0; i<3; i++) {
      const a = (i*2+1)*Math.PI/3;
      const x = -Math.sin(a), y = Math.cos(a);
      screw(k, [117*x,117*y,127],9);
      billet(k, P.darkSteel,[134*x,134*y,0],28,9,190,4,[0,0,a]);
      if (k.detailed) for (const z of [-70,5,70]) {
        billet(k, gunmetal,[138*x,138*y,z],31,7,18,3,[0,0,a]);
        if (k.machined) weld(k,[123*x,123*y,z+14],[137*x,137*y,z+14],3,4);
      }
    }
  }));

  part(1, 'flash_drum', 'Flame', base => cylinder(base, 6, P.oil, k => {
    k.ring(copper, 0, 0, 98, 137, 121, 18);
    for (let i = 0; i < 6; i++) {
      const a = i * Math.PI / 3;
      k.pipe(copper, -125 * Math.sin(a), 125 * Math.cos(a), 0, 10, 190, 6);
      k.pipe(P.flame, -125 * Math.sin(a), 125 * Math.cos(a), 111, 13, 15, 6);
    }
    if (k.enhanced) {
      ferrule(k, gunmetal,[0,0,-84],134,23);
      for (let i=0; i<6; i++) {
        const a = i*Math.PI/3;
        const x = -125*Math.sin(a), y = 125*Math.cos(a);
        screw(k,[x,y,118],7);
        if (k.detailed) {
          ferrule(k, P.flame,[x,y,52],13,21,12);
          if (k.machined) spring(k,copper,[x,y,-41],11,86,3,2.4);
        }
      }
    }
  }));

  part(2, 'stub_iron', 'Pipe', k => {
    k.pipe(P.steel, 0, 0, -157, 69, 314);
    k.ring(P.wornEdge, 0, 0, -338, 73, 32, 48);
    k.pipe(P.tape, 0, 0, -280, 74, 40);
    k.box(P.tape, -75, 8, -272, 24, 7, 22, [0, 0.32, 0.39]);
    k.box(P.pipe, 0, 88, -280, 21, 48, 35);
    k.box(P.wornEdge, 0, 109, -280, 22, 9, 36);
    if (k.enhanced) {
      ferrule(k, gunmetal,[0,0,-103],74,32);
      billet(k, P.darkSteel,[0,64,-144],42,23,264,7);
      screw(k,[0,76,-55],9,up);
      if (k.detailed) {
        rag(k, [-79,-8,-278], 31,53,[0,-1.3,-0.29]);
        // The cylinder hides the lower barrel. Put the release and
        // sight shims on the left shoulder above the gate.
        billet(k,gunmetal,[-44,48,-125],31,37,189,7,[0,0,0.6]);
        screw(k,[-51,67,-104], 10,up);
        k.rod(nickel,[-63,38,-214],[-63,38,-43],9,9,14);
        if (k.machined) {
          weld(k,[-26,65,-248],[-26,65,-188],4,10);
          knurl(k,[0,0,-104],74,16,44);
          for (const z of [-53,-192]) ferrule(k, P.oldOxide,[-63,38,z],13,18,16);
        }
      }
    }
    return tip(k, 362);
  });

  part(2, 'ticket_punch', 'Rail', k => {
    k.forging(P.darkSteel, 0, 0, -203, 128, 126, 406, 15);
    k.box(P.steel, 0, 55, -207, 138, 26, 393);
    if (k.enhanced) {
      plate(k, nickel, [-65,0,-262], [
        [-126,-35],[-123,28],[-102,43],[78,43],[122,9],[95,-39],[-105,-43],
      ], 9, 2, left);
      for (let i = 0; i < 4; i++) {
        const z = -215 - i*44;
        k.box(P.oil, -70, 2, z, 3, 60, 19, [0.29,0,0]);
        k.box(P.wornEdge, -72, 2, z-10, 3, 60, 3, [0.29,0,0]);
      }
      screw(k, [-70,2,-370], 8, left);
      screw(k, [-70,2,-167], 8, left);
    } else {
      for (let i = 0; i < 4; i++) k.box(P.oil, -64, 6, -215 - i * 44, 6, 65, 19, [0.29, 0, 0]);
    }
    k.box(P.rail, -44, 89, -317, 38, 70, 68, [-0.28, 0, 0]);
    k.rod(P.wornEdge, [-69, 89, -317], [-58, 89, -317], 14);
    k.ring(P.steel, 0, 0, -420, 58, 29, 28);
    if (k.enhanced) {
      billet(k, gunmetal,[0,68,-172],121,12,280,5);
      screw(k,[-69,89,-317],10,left);
      for (const x of [-48,48]) {
        screw(k,[x,74,-51],8,up);
        if (k.detailed) {
          for (let i=0; i<5; i++) billet(k, P.oil,[x,74,-117-i*32],26,10,16,3,[0,0.25,0]);
          if (k.machined) weld(k,[x,69,-275],[x,69,-307],3,8);
        }
      }
      if (k.machined) spring(k, nickel,[-45,76,-292],13,37,4,2);
    }
    return tip(k, 434);
  });

  part(2, 'scrap_bell', 'Pipe', k => {
    k.pipe(P.steel, 0, 0, -69, 55, 138);
    k.pipe(P.pipe, 0, 0, -211, 55, 146, 12, 114);
    k.pipe(P.oldOxide, 0, 0, -284, 115, 16);
    for (const x of [-68, 0, 68]) {
      k.ring(P.pipe, x, 0, -312, 34, 23, 40);
      k.ring(P.wornEdge, x, 0, -338, 33, 23, 12);
    }
    if (k.enhanced) {
      ferrule(k,P.darkSteel,[0,0,-127],61,24);
      for (let i=0; i<8; i++) {
        const a = i*Math.PI/4, x = -Math.sin(a), y = Math.cos(a);
        k.rod(P.oldOxide,[55*x,55*y,-138],[109*x,109*y,-276],4,7,8);
        if (k.detailed) screw(k,[107*x,107*y,-276],6);
      }
      if (k.machined) {
        knurl(k, [0,0,-126],61,12,36);
        for (const x of [-68,0,68]) ferrule(k,gunmetal,[x,0,-323],34,14,32);
      }
    }
    return tip(k, 344);
  });

  part(2, 'counterweight', 'Rail', k => {
    k.pipe(P.steel, 0, 0, -282, 47, 564);
    k.box(P.darkSteel, 0, 54, -274, 54, 32, 532);
    k.box(P.rail, 0, 77, -505, 25, 28, 33);
    k.box(P.oil, 0, -91, -450, 92, 123, 124);
    k.forging(P.steel, 0, -134, -450, 113, 62, 139, 12);
    for (const z of [-401, -490]) k.rod(P.wornEdge, [-61, -132, z], [-51, -132, z], 13);
    k.ring(P.rail, 0, 0, -575, 51, 24, 22);
    if (k.enhanced) {
      for (const z of [-95,-414,-501]) {
        ferrule(k,gunmetal,[0,0,z],51,26);
        billet(k,P.darkSteel,[0,67,z],61,16,26,4);
        screw(k,[0,75,z],8,up);
      }
      if (k.detailed) {
        for (const z of [-404,-490]) screw(k,[-61,-132,z],11,left);
        for (let i=0; i<4; i++) billet(k, nickel,[0,-84,-410-26*i],106,8,11,3);
        if (k.machined) {
          k.rod(gunmetal,[-45,-8,-72],[-45,-8,-511],10,10,16);
          for (const z of [-95,-414,-501]) ferrule(k,P.rail,[-45,-8,z],15,17,14);
          weld(k,[-28,48,-391],[-28,48,-510],3.4,14);
        }
      }
    }
    return tip(k, 586);
  });

  part(3, 'rag_grip', 'Salvage', k => {
    sleeve(k, P.wood);
    // The upper turn compresses under the thumb. Keep the fuller wrap on
    // the palm and the knot clear of the index finger.
    for (let i = 0; i < 4; i++) k.box(P.tape, 0, -31 - i * 38, 1+i*0.7, i ? 114 : 105, 33, 108, [0, 0, 0.1]);
    k.box(P.dust, -60, -126, 36, 55, 44, 53, [0.4, 0, -0.45]);
    k.box(P.tape, -80, -176, 34, 28, 97, 19, [-0.1, 0, -0.48]);
    if (k.enhanced) {
      rag(k, [-78,-184,45], 34,87,[-0.08,0.09,-0.42]);
      billet(k, P.dust,[-67,-130,55],67,34,23,9,[0.33,0,-0.46],surface.cloth);
      if (k.detailed) {
        rag(k,[-88,-151,22],24,71,[0.32,0.45,-0.78]);
        wire(k,P.tape,[[-82,-104,38],[-99,-103,51],[-99,-128,55],[-85,-147,47]],9,9,6,surface.cloth);
        if (k.machined) for (let i=0; i<5; i++) {
          wire(k,i%2 ? P.dust : P.tape,[[-79+i*5,-209,45],[-84+i*6,-221,48],[-91+i*7,-224+4*Math.cos(i),52]],1.7,5,4,surface.cloth);
        }
      }
    }
  });

  part(3, 'knuckle_bow', 'Rail', k => {
    sleeve(k, P.darkSteel);
    if (!k.enhanced) {
      k.box(P.rail, -144, -90, 7, 31, 179, 60);
      for (const y of [-18, -166]) {
        k.box(P.steel, -88, y, 7, 121, 30, 59);
        k.pipe(P.wornEdge, -141, y, 42, 13, 13, 6);
      }
      for (let i = 0; i < 3; i++) k.box(P.wornEdge, -164, -49 - 42 * i, 7, 20, 22, 44);
      return;
    }
    // Route the bow forward of the thumb and return under the stock heel.
    // The space inside the bow stays open for the three curled fingers.
    billet(k, gunmetal, [-92,15,-55], 111,24,30,6);
    billet(k, P.rail, [-146,-92,-45], 31,209,55,7);
    billet(k, P.darkSteel, [-4,-194,-8], 122,19,103,5);
    billet(k, gunmetal, [-91,-198,-34], 114,20,41,5);
    for (const [y,z] of [[15,-49],[-196,-40]]) {
      billet(k, P.darkSteel, [-146,y,z], 44,32,60,8);
      screw(k, [-146,y,z+30], 10);
    }
    for (const y of [-43,-94,-145]) {
      billet(k, nickel, [-168,y,-45], 24,31,50,7);
      if (k.detailed) screw(k, [-168,y,-20], 7);
      if (k.machined) weld(k, [-159,y-11,-21], [-159,y+9,-21], 3,5);
    }
  });

  part(3, 'palm_brake', 'Salvage', k => {
    sleeve(k, P.wood);
    if (k.enhanced) return palmBrake(k);
    k.rod(P.steel, [-70, -173, 24], [70, -173, 24], 23);
    k.box(P.wornEdge, 0, -180, 86, 123, 29, 146, [0.22, 0, 0]);
    k.ring(P.oldOxide, 0, -132, 145, 79, 58, 48, 8);
  });

  part(3, 'ripcord_grip', 'Pipe', k => {
    sleeve(k, P.steel);
    if (k.enhanced) {
      // Mount the spring *below* the heel, on the pull reel. No turns
      // protrude into the pads as the fingers curl round the side of the grip.
      k.rod(P.darkSteel,[-48,-300,37],[-48,-185,37],13,13,16);
      billet(k,gunmetal,[-68,-299,43],89,24,31,6,[0.04,0.16,0]);
      spring(k,P.pipe,[-48,-283,37],22,77,4.25,5,up);
      for (const y of [-290,-198]) ferrule(k,gunmetal,[-48,y,37],29,18,18,up);
      k.rod(P.tape,[-61,-202,43],[-107,-300,49],7,7,10);
      if (k.detailed) {
        ferrule(k, P.darkSteel,[-107,-300,60],24,11,18);
        screw(k,[-107,-300,68],10);
        if (k.machined) {
          knurl(k,[-107,-300,55],23,12,22);
          wire(k, P.tape,[[-90,-289,41],[-120,-289,44],[-132,-308,44],[-119,-326,44],[-89,-323,44]],6,16,6,surface.cloth);
        }
      }
    } else {
      k.rod(P.darkSteel, [-48,-302,37], [-48,-185,37], 15);
      for (let i = 0; i < 6; i++) k.ring(P.pipe, -48, -204 - i*15, 37, 26, 14, 9, 8, [1.75,0,0]);
      k.rod(P.tape, [-61,-202,43], [-107,-300,49], 9);
    }
    k.rod(P.tape, [-107, -300, 49], [-71, -345, 32], 8);
    k.pipe(P.wood, -107, -300, 49, 22, 38, 6);
  });
}
