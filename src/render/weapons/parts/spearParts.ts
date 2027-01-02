import { CylinderGeometry, MathUtils } from 'three';
import { PALETTE as P, surface } from '../../lowPolyFactory';
import type { ScrapKit } from '../frames';
import { billet, blade, brass, ferrule, gunmetal, knurl, left, nickel, plate, rag, screw, spring, turned, up, weld, wire } from '../machining';
import type { PartRegistrar } from '../types';

// Cross-section is baked into the mesh, so off-axis tip anchors need the same scale.
export const SPEAR_CROSS_SECTION = 1.28;
export const spearExtension = (progress: number) => MathUtils.smoothstep(progress, 0, 1);

/** A replacement leather grip tied onto the old rail, forward of the butt.
 * The two cords cross on the outward face. Rip the exposed end of the wrap
 * into loose fibres and clamp the other end with a stepped steel sleeve. */
function railGrip(k: ScrapKit) {
  const n = k.facets;
  // Rolled-under leather at each end closes the gap to the flat rail.
  k.pipe(P.tape,0,0,269,55,50,n);
  for (const z of [258,628]) k.ring(0x5c4132,0,0,z,56,40,12,n);
  for (const z of [301,650]) {
    k.ring(P.darkSteel,0,0,z,61,40,24,n);
    billet(k,gunmetal,[-43,38,z],33,25,31,5,[0,0,0.69]);
    screw(k,[-43,50,z],7,up);
    if (k.machined) knurl(k,[0,0,z],61,14,40);
  }
  for (let i = 0; i < 6; i++) {
    const z = 338 + 55*i, slope = -0.148 - 0.03*Math.cos(i);
    const wrap = new CylinderGeometry(54+i%2,58,65,n,1,true);
    k.add(wrap,i%2 ? 0x775039 : 0x68412e,0,0,z,[-Math.PI/2+slope,0,0],surface.leather);
    if (k.detailed) {
      k.add(new CylinderGeometry(57,59,6,n,1,true),0x945a39,0,0,z+29,
        [-Math.PI/2+slope,0,0],surface.leather);
    }
  }
  rag(k,[-44,-22,336],38,102,[0.28,-0.68,0.25]);
  for (const s of [-1,1]) {
    const path = Array.from({length:13},(_,i): [number,number,number] => {
      const a = 0.21 + i*0.25;
      const r = s === 1 ? 59.5 : 62;
      return [-Math.sin(a)*r,Math.cos(a)*r,475+s*(i-6)*25];
    });
    wire(k,0xb19c79,path,4.8,k.machined ? 46 : 18,k.machined ? 8 : 5,surface.cloth);
    if (k.detailed) {
      for (const cap of [path[0],path[12]]) ferrule(k,brass,cap,6.2,19,12);
    }
  }
  if (!k.machined) return;
  // A pair of strands twisted around the thumb stop next to the aft wrap.
  for (const phase of [0, Math.PI]) {
    const lacing = Array.from({length:121},(_,i): [number,number,number] => {
      const angle = i*Math.PI/40;
      const lay = phase + angle*18;
      const r = 57.3+Math.cos(lay)*1.9;
      return [-Math.sin(angle)*r,Math.cos(angle)*r,273+1.93*angle+Math.sin(lay)*1.9];
    });
    wire(k,0x9c7550,lacing,2.2,160,5,surface.leather);
  }
}

// Overlapping folds share open ends. A standalone wrap needs its edges
// turned under the shaft, even on the low side of the angled lay.
function binding(k: ScrapKit, z: number, radius: number, width: number, lean: number, under?: number) {
  const n = k.machined ? 32 : k.detailed ? 20 : 16;
  if (under !== undefined) {
    turned(k, [0,0,z], n, [
      [under,-width/2], [radius-1,-width/2], [radius,width/2], [under,width/2],
    ], P.tape, [lean,0,0], surface.cloth);
  } else {
    const roll = new CylinderGeometry(radius-1, radius, width, n, 1, true);
    k.add(roll, P.tape, 0,0,z,[-Math.PI/2+lean,0,0],surface.cloth);
  }
  if (!k.detailed) return;
  const edge = new CylinderGeometry(radius+1, radius-1, 7, n, 1, true);
  k.add(edge, P.dust, 0,0,z+width/2-3,[-Math.PI/2+lean,0,0],surface.cloth);
  if (k.machined) {
    const thread = Array.from({length: 12}, (_,i): [number,number,number] => {
      const a = (i-4)*0.28;
      return [-(radius+1)*Math.sin(a),(radius+1)*Math.cos(a),z+width/2-7+lean*radius*Math.cos(a)];
    });
    wire(k, P.wood, thread, 1.9, 16, 5, surface.leather);
  }
}

export function registerSpearParts(part: PartRegistrar) {
  part(1, 'track_haft', 'Salvage', k => {
    k.pipe(P.wood, 0, 0, -134, 44, 1712, 8);
    // Plane down the inner rail so its farthest corner (50.9 mm) lies
    // comfortably inside the narrow end of the 56 mm canvas binding.
    if (k.machined) k.box(P.steel,-29,7,-135,20,30,1650);
    else if (k.enhanced) k.box(P.steel,-30.5,11.7,-135,23,34,1650);
    else k.box(P.steel,-32,17,-135,24,45,1650);
    // The tilted wraps leave alternating wedges open along the grip. Keep
    // a continuous canvas underlay beneath both the carry and solo seats.
    k.pipe(P.tape,0,0,173,54,210,16);
    for (const [i,z] of [100,160,220,-650,-710,-770].entries()) {
      if (k.enhanced) binding(k,z,57,59,i % 2 ? 0.13 : -0.06);
      else k.pipe(P.tape, 0, 0, z, 57, 54, 8);
    }
    // Leave the neck clear from -600 to -145 mm for a sliding lead hand.
    // Keep the identification plate, wear marks and screws between grips.
    const trim = k.machined ? 0.41 : 1;
    const mark = (z: number) => z*trim + (k.machined ? 12 : 0);
    const edge = (points: [number,number][]): [number,number][] => points.map(([z,y]) => [z*trim,y]);
    if (k.enhanced) {
      railGrip(k);
      // Side armor on the track stock stays exposed between both thumbs.
      plate(k,P.darkSteel,[-44,5,mark(-139)], edge([[-170,-17],[-170,20],[-108,28],[101,28],
        [156,16],[172,-11],[147,-26],[-129,-26]]),9,2,left);
      plate(k,P.pipe,[-49,6,mark(-139)], edge([[-157,-12],[-157,14],[-106,22],[92,22],
        [144,12],[154,-7],[137,-20],[-120,-20]]),6,1.4,left);
      for (const z of [-258,-30]) screw(k,[-52,9,mark(z)],9,left);
      // Hand-filed score marks on the cut-down rail, with dark valleys
      // and a sliver of bare metal on the trailing side of each cut.
      for (const [i,z] of [-190,-160,-132,-99].entries()) {
        const lean = (i === 1 ? 0.28 : 0.14);
        const height = [14,17,12,15][i];
        plate(k,P.oil,[-52.4,6,mark(z)],[[-5,-height],[1,height],[6,height-1],[2,-height+2]],
          1.2,0.2,left);
        k.box(nickel,-53,6,mark(z)+5,1.3,height*1.8,2,[lean,0,0]);
      }
      rag(k,[-49,-11,-641],32,67,[0.27,-0.9,-0.3]);
      ferrule(k,gunmetal,[0,0,-918],59,26);
      if (k.detailed) {
        const stop = k.machined ? -132 : -353;
        for (const z of [-848,stop,45]) {
          ferrule(k,P.oldOxide,[0,0,z],52,23,20,undefined,surface.rust);
          billet(k,gunmetal,[-30,35,z],34,19,26,6,[0,0,0.5]);
          screw(k,[-32,47,z],8,up);
        }
        weld(k,[-45,18,mark(-278)],[-45,18,mark(-232)],3.6,7);
        rag(k,[-45,-12,-673],21,87,[0.19,-0.88,-0.58]);
        if (k.machined) {
          wire(k,P.oldOxide,[[-34,35,-132],[-51,17,-124],[-55,-5,-108],
            [-53,-10,-92]],6,16,8,surface.leather);
          for (const z of [-918,-848,45]) knurl(k, [0,0,z],z === -918 ? 59 : 52,10,32);
          for (const z of [-258,-30]) weld(k,[-47,29,mark(z)-11],[-47,29,mark(z)+11],3.2,9);
          for (let i=0; i<4; i++) wire(k,P.dust,[[-56,-31,-639+i*6],[-61,-43,-640+i*7],
            [-63,-47-i*3,-642+i*8]],1.6,6,5,surface.cloth);
        }
      }
    }
    k.box(P.tape, -53, 12, -651, 7, 66, 27, [0.14, 0, -0.33]);
    for (let i = 0; i < 5; i++) k.box(P.ivory, -23, 41, mark(-185 - 26 * i), 39, 6, 6, [0, 0.26, 0]);
    k.box(P.oldOxide, -24, 45, mark(-271), 48, 7, 9, [0, -0.4, 0]);
    k.pipe(P.steel, 0, 0, -947, 54, 81, 8);
  });

  part(1, 'piston_haft', 'Rail', k => {
    // Move the entire rear pressure chamber (including its hose and both
    // ports) behind the guide instead of letting the palm cross the gland.
    const offset = k.machined ? 221 : 0;
    k.pipe(P.darkSteel,0,0,178+offset/2,51,1088-offset);
    k.pipe(P.wornEdge, 0, 0, -697, 39, 581);
    // The support hand closes on the neck between the pressure chambers.
    k.pipe(P.rail,0,0,-287.5+offset,67,151);
    k.pipe(P.rail,0,0,-619,67,34);
    k.pipe(P.darkSteel,0,0,-481+offset/2,45.5,244+offset);
    if (k.enhanced) for (const z of [-582,-383+offset]) ferrule(k,gunmetal,[0,0,z],49,16);
    const glands = [-234+offset,-618,-923];
    for (const z of glands) k.pipe(P.steel, 0, 0, z, 74, 38, 8);
    k.pipe(P.rail, 0, 0, -963, 63, 54, 8);
    for (const s of [-1, 1]) k.pipe(P.darkSteel, 51 * s, 0, -760, 15, 320, 6);
    if (k.enhanced) {
      for (const z of glands) {
        ferrule(k, P.darkSteel, [0,0,z+12], 75,17);
        billet(k, gunmetal,[-41,54,z],34,34,42,7,[0,0,0.56]);
        screw(k,[-44,71,z],9,up);
      }
      for (const z of [-667,-875]) ferrule(k, nickel,[0,0,z],44,16, k.facets, undefined, surface.polished);
      if (k.detailed) {
        for (const s of [-1,1]) {
          ferrule(k,gunmetal,[s*51,0,-662],19,53,18);
          ferrule(k, P.rail,[s*51,0,-878],19,49,18);
          k.rod(nickel,[s*51,0,-687],[s*51,0,-861],15.5,15.5,16);
        }
        // Keep both hose ports behind the thumb, on the red jacket.
        for (const z of [-257+offset,-344+offset]) {
          k.rod(gunmetal,[-40,49,z],[-60,56,z],15,12,12);
          screw(k,[-60,56,z],9,up);
        }
        wire(k,P.oil,[[-60,56,-257+offset],[-68,59,-278+offset],[-73,52,-304+offset],[-68,46,-327+offset],[-60,56,-344+offset]],8,16,8);
        if (k.machined) {
          spring(k, nickel,[0,0,-844],43,143,5,4);
          for (let i=0; i<5; i++) ferrule(k,P.darkSteel,[0,0,-269+offset-i*16],70,7,48);
          for (const z of [-234+offset,-618]) weld(k,[-57,53,z],[-29,69,z],4.5,8);
        }
      }
    }
    k.box(P.wornEdge,0,67,-297+offset,19,7,104);
  });

  part(1, 'slide_pole', 'Pipe', k => {
    const sleeve = k.moving('telescoping-section', 0, 0, 0);
    sleeve.pipe(P.wornEdge, 0, 0, -607, 29, 764);
    sleeve.pipe(P.steel, 0, 0, -1019, k.enhanced ? 40 : 57, 62, 8);
    if (!k.enhanced) {
      k.pipe(P.darkSteel,0,0,373,54,698);
      k.pipe(P.steel,0,0,-162,50,372);
      k.pipe(P.darkSteel,0,0,-668,41,640);
      k.pipe(P.steel,0,0,-487,46,214);
      for (const z of [46,-326,-966]) {
        k.pipe(P.pipe,0,0,z,57,44);
        k.pipe(P.wornEdge,0,0,z+44,54,12);
      }
    } else {
      // The slide runs inside a stationary handhold. Its largest radius after
      // scaling is 51.2 mm, which fits through the 61 mm frame socket. The 700 mm
      // heavy stroke always leaves 63 mm of inner rod in the main sleeve.
      const stop = k.machined ? -144 : -348;
      const stations = [722, 24, stop, -988];
      for (let i = 0; i < 3; i++) {
        const start = stations[i], end = stations[i+1], r = [54,50,41][i];
        k.pipe(i === 1 ? P.steel : P.darkSteel,0,0,(start+end)*0.5,r,start-end);
        k.pipe(P.pipe,0,0,end+22,r+8,44);
        k.pipe(P.wornEdge,0,0,end+66,r+3,12);
        ferrule(k,P.darkSteel,[0,0,end+48],r+5,14);
        billet(k,P.pipe,[-r*0.62,r*0.76,end+24],43,32,44,7,[0,0,0.64]);
        screw(k,[-r*0.62,r*0.76+16,end+24],9,up);
        if (!k.detailed) continue;
        // Separate slotted slide rules, kept out from under both palms.
        const low = [339,stop+82,-901][i], high = [672,-17,-609][i];
        const short = k.machined && i === 1;
        billet(k,gunmetal,[-r,0,(low+high)/2],12,32,high-low,5);
        for (let j=0; j<7; j++) {
          k.box(j ? P.darkSteel : P.pipe,-r-6.5,0,low+(short ? 6+j*5.5 : 41+j*23),2,j%2 ? 12 : 22,5);
        }
        if (k.machined) {
          knurl(k,[0,0,end+22],r+8,22,44);
          for (const z of short ? [low+4,high-3] : [low+20,high-46,high-16]) screw(k,[-r-6,0,z],7,left);
        }
      }
      const end = k.machined ? stop : -380;
      k.pipe(P.steel,0,0,(-594+end)/2,46,594+end);
      for (const z of [-589,end-5]) ferrule(k,gunmetal,[0,0,z],47,14);
      if (k.detailed) {
        for (let i = 0; i < 8; i++) ferrule(sleeve,i%4 ? gunmetal : P.pipe,[0,0,-941+i*73],31,9,18);
      }
    }
    return { tipCarrier: sleeve.root, hooks: { update(w) {
      const extra = w.thrust?.heavy ? w.effectiveRange - w.plans.spear.range : 0;
      sleeve.root.position.z = -extra * 0.35 * spearExtension(w.thrust?.progress ?? 0);
    } } };
  });

  part(1, 'dock_haft', 'Salvage', k => {
    k.pipe(P.steel, 0, 0, -390, 37, 1200, 8);
    const offset = k.machined ? 202 : 0;
    k.pipe(P.wood, 0, 0, -41+offset/2, 56, 501-offset, 8);
    k.pipe(P.wood,0,0,261,55,111);
    k.pipe(P.oil,0,0,518,73,405,8);
    const guide = k.machined ? 237 : 0;
    k.pipe(P.steel,0,0,-485+guide/2,45,206+guide);
    for (let i = 0; i < 10; i++) {
      const a = i * Math.PI / 5;
      k.ring(i % 2 ? P.oldOxide : P.steel, -74 * Math.sin(a), 74 * Math.cos(a),
        345 + 32 * i, 37, 22, 19, 8, [Math.PI / 2, a, 0]);
    }
    for (const z of [k.enhanced ? -263+offset : -270, 193, 686]) {
      if (k.enhanced) binding(k,z,z > 200 ? 80 : z > 0 ? 58.5 : 62,46,0.07,z > 200 ? 66 : 50);
      else k.pipe(P.tape, 0, 0, z, z > 200 ? 79 : 60, 36, 8);
    }
    if (k.enhanced) {
      // The steel core here is only 37 mm. The standard lip would leave a
      // 3.28 mm annular gap around it, most apparent in the inspection pose.
      for (const z of [-330+offset,-858]) turned(k, [0,0,z], k.facets, [
        [32,-24], [47,-24], [53,-18], [53,18,nickel,surface.polished], [47,24], [32,24],
      ], P.oldOxide);
      turned(k, [0,0,-982], k.facets, [
        [34,-11], [44,-11], [44,3,nickel,surface.polished], [39,8], [34,8],
      ], P.darkSteel);
      if (k.machined) plate(k,gunmetal,[-53,0,29],[[-64,-16],[-58,22],[31,31],[51,13],[49,-19],[33,-27]],14,2,left);
      else plate(k,gunmetal,[-53,0,-42],[[-163,-16],[-155,22],[112,31],[161,13],[160,-19],[121,-27]],14,2,left);
      for (const z of [k.machined ? -14 : -159,62]) screw(k,[-60,0,z],10,left);
      if (k.detailed) {
        rag(k,[-54,-32,-270+offset],43,86,[0.18,-1.1,-0.28]);
        wire(k,P.oil,[[-17,48,-305+offset],[-45,24,-327+offset],[-38,-26,-345+offset],[-13,-45,-322+offset]],7,14);
        for (const z of [-812,-709,-614]) binding(k,z,46,61,0.16,30);
        if (k.machined) {
          spring(k,nickel,[0,0,-826],41,106,4,4);
          weld(k,[-56,24,-20],[-56,24,45],3,14);
          knurl(k,[0,0,-858],53,22,36);
        }
      }
    }
  });

  part(2, 'rusted_spike', 'Salvage', k => {
    k.forging(P.oldOxide, 0, 0, -31, 142, 135, 62, 21);
    k.box(P.wornEdge, -21, 63, -36, 71, 14, 44, [0.09, 0, -0.09]);
    if (k.enhanced) {
      // The raised spine bends twice on the way to the old rail-spike point.
      blade(k, P.rust, [[[0,0,-56],69,56], [[0,0,-128],62,51],
        [[-3,2,-233],51,41], [[-33,18,-352],37,28]], [-54,41,-486]);
      ferrule(k, gunmetal,[0,0,-73],72,24,12);
      screw(k, [-71,1,-32],14,left);
      if (k.detailed) {
        billet(k,gunmetal,[-55,9,-127],23,41,82,8,[0.08,0.14,0.19]);
        screw(k,[-67,11,-137], 9,left);
        weld(k, [-53,32,-106],[-48,28,-166],5,8);
        // Deep ridge and battered cheek of the striking head.
        k.rod(P.oldOxide,[0,49,-131],[-5,43,-235],6,3);
        plate(k,nickel,[-74,2,-32],[[-19,34],[4,43],[21,26],[16,18],[-15,23]],
          4,1,left,surface.polished);
        if (k.machined) {
          spring(k,brass,[0,0,-104],68,26,2.5,4);
          wire(k, P.oldOxide,[[-53,33,-120],[-67,3,-156],[-64,-12,-181],[-52,-18,-202]],6,12,7,surface.rust);
          for (const z of [-13,-42]) screw(k,[35,67,z],8,up);
        }
      }
    } else {
      k.pipe(P.oldOxide, 0, 0, -154, 70, 192, 6, 49);
      k.rod(P.rust, [0, 0, -242], [-54, 41, -486], 51, 0);
    }
    k.pipe(P.rust, 0, 0, -99, 69, 22, 6);
    k.box(P.oldOxide, -51, 18, -129, 24, 22, 40, [0.4, 0, 0.6]);
    return { muzzleTip: k.anchor('point', -54 * SPEAR_CROSS_SECTION, 41 * SPEAR_CROSS_SECTION, -486) };
  });

  part(2, 'stove_fork', 'Flame', k => {
    // Clock the fork, so neither tine hides the other in a side-on grip.
    if (k.enhanced) k.boreRoll = 0.762;
    k.box(P.oil, 0, 0, -41, 355, 81, 82);
    for (const s of [-1, 1]) {
      k.pipe(P.darkSteel, s * 148, 0, -211, 37, 361, 6);
      if (k.enhanced) {
        const x = s*148;
        blade(k,P.oil,[[[x,0,-380],37,37],[[x,3,-413],36,28]], [x,0,-502.5]);
        ferrule(k,gunmetal,[x,0,-375],41,27);
        billet(k,gunmetal,[s*114,17,-47],91,47,73,9);
        screw(k,[s*117,41,-47],11,up);
        if (k.detailed) {
          // Keep the high edge proud of the 37 mm tine and its retaining
          // bands, with the low edge embedded along the full taper.
          k.rod(P.flame,[x,35,-206],[x,39,-341],11,6,10);
          weld(k,[s*93,41,-81],[x,41,-81],5,8);
          if (k.machined) {
            spring(k,brass,[x,0,-248],38,48,3,3);
            for (const z of [-333,-301,-269]) ferrule(k,P.darkSteel,[x,0,z],39,12,32);
          }
        }
      } else k.pipe(P.oil, s * 148, 0, -445, 38, 115, 6, 0);
      k.pipe(P.flame, s * 148, 0, -109, 41, 39, 8);
      for (const z of [-148, -171]) k.pipe(P.copper, s * 148, 0, z, 40, 17, 8);
    }
    return { muzzleTip: k.anchor('between-tines', 0, 0, -502.5) };
  });

  part(2, 'crook_barb', 'Pipe', k => {
    k.pipe(P.steel, 0, 0, -166, 54, 332, 8);
    k.box(P.pipe, 0, 49, -165, 67, 21, 321);
    k.box(P.oldOxide, -20, 60, -225, 27, 7, 33, [0, 0.34, 0]);
    k.rod(P.pipe, [0, 4, -312], [0, -86, -428], 57, 42, 8);
    k.rod(P.darkSteel, [0, -81, -423], [0, -190, -364], 43, 36, 8);
    k.rod(P.wornEdge, [0, -187, -365], [0, -168, -202], 37, 0);
    if (k.enhanced) {
      plate(k,P.pipe,[-37,0,0],[[-282,31],[-328,26],[-419,-78],[-403,-115],
        [-367,-153],[-353,-136],[-379,-84],[-300,-21]],15,3,left);
      for (const [y,z] of [[0,-303],[-85,-402]]) screw(k,[-45,y,z],12,left);
      ferrule(k,gunmetal,[0,0,-43],56,44);
      if (k.detailed) {
        plate(k,nickel,[-27,0,0],[[-369,-197],[-326,-203],[-206,-169],
          [-304,-181],[-366,-173]],11,2,left,surface.polished);
        weld(k,[-46,-46,-351],[-46,-75,-378],4.6,7);
        if (k.machined) {
          knurl(k,[0,0,-44],56,19,36);
          for (const z of [-101,-154,-211,-266]) screw(k,[0,60,z],9,up);
        }
      }
    }
    return { muzzleTip: k.anchor('hook', 0, -86 * SPEAR_CROSS_SECTION, -428) };
  });

  part(2, 'breaker_wedge', 'Rail', k => {
    k.pipe(P.darkSteel, 0, 0, -101, 64, 202, 8);
    k.forging(P.steel, 0, 0, -225, 247, 164, 156, 19);
    for (const s of [-1, 1]) {
      k.box(P.rail, 0, s * 55, -333, 267 + s, 65, 131, [-s * 0.47, 0, 0]);
      for (const x of [-83, 83]) k.pipe(P.wornEdge, x, s * 49, -141, 19, 27, 6);
    }
    k.box(P.wornEdge, 0, 0, -391, 263, 49, 26);
    if (k.enhanced) {
      for (const s of [-1,1]) {
        plate(k, gunmetal,[s*121,0,0],[[-155,-55],[-254,-81],[-371,-37],[-397,-16],
          [-397,16],[-371,37],[-254,81],[-155,55]],19,3,left);
        for (const y of [-49,49]) screw(k,[83*s,y,-127],12);
      }
      billet(k,nickel,[0,0,-395],264,27,18,6,undefined,surface.polished);
      if (k.detailed) {
        for (const y of [-39,39]) screw(k,[-131,y,-237],15,left);
        weld(k, [-103,86,-282], [104,86,-282], 6,19);
        ferrule(k,P.rail,[0,0,-117],73,36);
        if (k.machined) {
          for (const x of [-81,-26,26,81]) {
            billet(k,gunmetal,[x,65,-340],25,36,90,6,[-0.47,0,0]);
            screw(k,[x,82,-335],8,up);
          }
          knurl(k,[0,0,-113],73,14,44);
        }
      }
    }
    return { muzzleTip: k.anchor('edge', 0, 0, -404) };
  });
}
