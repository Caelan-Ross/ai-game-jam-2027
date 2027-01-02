import * as T from 'three';
import { PALETTE as P, surface } from '../../lowPolyFactory';
import type { ScrapKit } from '../frames';
import type { PartRegistrar } from '../types';
import { boltLever, pawlMask, ramDetails, ratchetBrake, ratchetDetails } from './action';
import { billet, blade, brass, ferrule, gunmetal, knurl, left, nickel, plate, rag, screw, spring, turned, up, weld, wire } from '../machining';
import { harpoon, towHook } from './launchers';
import { BarrierClamp } from './barrierClamp';
import { flameLance } from './flameLance';
import { registerSights } from './optics';
import { jamShock } from '../recoil';

const copper = P.copper;
const quarter = Math.PI / 2;
const sides = [-1, 1];

function receiver(k: ScrapKit, color: number) {
  // The charging linkage occupies the left cheek. The opposite side has a
  // recessed extraction slot and a sloped deflector just aft of the port.
  k.anchor('ejection-port', 87, 25, 66);
  if (k.enhanced) {
    billet(k, gunmetal, [75,24,56], 15,56,166,7);
    billet(k, P.oil, [83,25,56], 5,42,133,4);
    billet(k, nickel, [85,3,54], 6,4,126,1);
    billet(k, P.darkSteel, [89,24,135], 23,59,18,5,[0,-0.51,0]);
    for (const z of [-18,129]) screw(k, [82,39,z], 5, [0,quarter,0]);
  }
  k.box(P.oil, 0, 24, 0, 124, 48, 402);
  k.box(color, 0, 31, 19, 144, 30, 300);
  k.forging(P.steel, -86, 7, 35, 38, 73, 243, 7);
  for (const z of [-56, 121]) k.rod(P.wornEdge, [-104, 7, z], [-115, 7, z], 11);
}

// Every bore finishes with the same 40 mm straight boss, diameter 50 mm.
function collar(k: ScrapKit, length: number) {
  k.pipe(P.oil, 0, 0, 56 - length, 49, 32, 12, 25);
  if (k.enhanced) {
    // Match the shoulder and muzzle vertices exactly on both seams. The
    // adjoining pieces already cap these ends, so only cut the boss wall.
    k.add(new T.CylinderGeometry(25,25,40,k.facets,1,true),
      P.wornEdge, 0,0,20-length, [-quarter,0,0], surface.polished);
  } else k.pipe(P.wornEdge, 0, 0, 20 - length, 25, 40);
  if (k.enhanced) {
    const r = 52;
    turned(k, [0,0,-length], k.facets, [
      [43,64], [r,68,nickel,surface.polished], [r,74], [41,78],
    ], P.darkSteel);
    if (k.machined) knurl(k, [0,0,69-length], 51, 8, 24);
  }
  return { frontCollar: k.anchor('frontCollar', 0, 0, -length) };
}

function muzzle(k: ScrapKit, length: number) {
  k.pipe(P.steel, 0, 0, -14, 25, 28, 12, 51);
  return { muzzleTip: k.anchor('muzzleTip', 0, 0, -length) };
}

// A common insertion block mates the different feed bodies to socket 3.
// The two lips pass between the receiver rails, leaving the round exposed.
function feedBlock(k: ScrapKit, magnetic = false) {
  billet(k, gunmetal, [0,-13,0],120,36,154,6);
  if (magnetic) k.ring(nickel,0,14,0,46,32,24,24,up);
  else {
    for (const s of sides) billet(k,nickel,[s*40,12,0],10,28,116,4);
    billet(k,P.darkSteel,[0,5,0],64,9,110,4);
  }
}

export function registerRifleParts(part: PartRegistrar) {
  part(1, 'bolt', 'Pipe', k => {
    receiver(k, P.pipe);
    k.pipe(P.wornEdge, -108, 13, 22, 26, 262);
    k.pipe(P.pipe, -108, 13, -81, 32, 32, 8);
    const lever = k.moving('elbow', -112, 13, 78);
    if (k.enhanced) boltLever(k, lever);
    else {
      lever.box(P.steel, -61, 0, 0, 146, 30, 35);
      lever.rod(P.wornEdge, [-121, 0, 0], [-146, 58, 0], 19);
      lever.pipe(P.oil, -146, 58, 22, 34, 133, 8);
      for (let i = 0; i < 3; i++) lever.pipe(P.tape, -146, 58, i * 33, 36, 29, 8);
      lever.box(P.tape, -183, 49, 58, 6, 38, 17, [0, 0, -0.35]);
      lever.pipe(P.oldOxide, -146, 58, 93, 22, 10, 6);
    }
    const chargingHandle = k.machined ? lever.anchor('bolt-grip', -146,58,42) : undefined;
    return { hooks: { chargingHandle, update(w) {
      const t = 1 - w.cycleTicks / w.plans.rifle.cycleTicks;
      const ease = T.MathUtils.smoothstep;
      lever.root.rotation.z = -0.89 * (ease(t, 0.07, 0.2) - ease(t, 0.78, 0.87));
      lever.root.position.z = 0.078 + 0.183 * (ease(t, 0.2, 0.39) - ease(t, 0.53, 0.77));
    } } };
  });

  part(1, 'ratchet', 'Flame', k => {
    receiver(k, P.flame);
    k.box(P.flame, -126, 24, -21, 71, 48, 47);
    k.pipe(P.steel, -172, 16, 31, 30, 132, 8);
    const wheel = k.moving('ratchet-wheel', -192, 16, 95);
    wheel.pipe(P.oil, 0, 0, 0, 87, 62, 8);
    wheel.pipe(P.flame, 0, 0, 35, 78, 22, 8);
    wheel.pipe(P.wornEdge, 0, 0, 56, 34, 29, 6);
    for (let i = 0; i < 10; i++) {
      const a = i * Math.PI / 5;
      if (k.machined) billet(wheel,P.steel,[-89*Math.sin(a),89*Math.cos(a),0],32,39,51,5,[0,0,a]);
      else wheel.box(P.steel, -89 * Math.sin(a), 89 * Math.cos(a), 0, 32, 39, 51, [0, 0, a]);
    }
    if (!k.machined) k.add(new T.BoxGeometry(24,75,30), copper, -120,96,85,[0,0,-0.58],surface.plain);
    if (k.enhanced) ratchetDetails(k, wheel);
    pawlMask(k);
    wheel.anchor('ratchet-vent', -46, 49, 64);
    let heat = 0, angle = 0;
    const chargingHandle = k.machined ? wheel.anchor('ratchet-grip', 0,0,54) : undefined;
    const brake = k.machined ? ratchetBrake(k,wheel) : undefined;
    return { hooks: { chargingHandle, update(w, _dt, reduced) {
      // Complete the final tooth even if several firing ticks arrived in
      // one frame. Never arrest the wheel mid-cycle under the steel claw.
      if (!w.jamTicks || (brake && w.heat > heat)) {
        angle += Math.max(0, w.heat - heat) * Math.PI / 5;
        wheel.root.rotation.z = angle + (w.jamTicks ? 0 : 0.09*w.cycleTicks);
      } else angle = wheel.root.rotation.z;
      heat = w.heat;
      const slam = reduced ? 0 : jamShock(w);
      wheel.root.rotation.y = (w.jamTicks ? 0.116 : 0) + 0.18*slam;
      wheel.root.position.x = -0.192 - 0.015*slam;
      wheel.root.position.z = 0.095 + 0.046 * Math.sin(w.ventTicks * Math.PI / 6) + 0.036*slam;
      brake?.(!!w.jamTicks,w.warning);
      k.material.emissive.setHex(w.jamTicks ? P.danger : P.flame);
      k.material.emissiveIntensity = w.ventTicks ? w.ventTicks / 3 : w.warning || w.jamTicks ? 2 : 0;
    } } };
  });

  part(1, 'pile_driver', 'Rail', k => {
    receiver(k, P.rail);
    k.box(P.steel, -138, 10, -40, 93, 71, 157);
    k.ring(P.oil, -202, 17, -31, 61, 46, 260, 12);
    k.anchor('ram-gland', -202, 17, 99);
    k.box(P.rail, -202, 94, -123, 24, 80, 100, [-0.18, 0, 0]);
    k.ring(P.rail, -202, 17, 74, 66, 46, 35);
    const ram = k.moving('cheek-piston', -202, 17, 99);
    // Rod runs from -251 to +112 mm. The rear travel limit is +279 mm,
    // leaving 71 mm engaged in the fixed gland even at full extension.
    ram.pipe(P.wornEdge, 0, 0, -69.5, 45, 363);
    ram.anchor('ram-heel', 0, 0, -251);
    ram.pipe(P.darkSteel, 0, 0, 111, 74, 56, 8);
    ram.pipe(P.rail, 0, 0, 142, 57, 12, 8);
    ram.pipe(P.steel, 0, 0, 157, 29, 26, 6);
    if (k.enhanced) ramDetails(k, ram);
    const chargingHandle = k.machined ? ram.anchor('ram-grip', 0,0,131) : undefined;
    return { hooks: { chargingHandle, update(w) {
      const t = 1 - Math.min(1, w.cycleTicks / w.plans.rifle.cycleTicks);
      const pressure = 1 - T.MathUtils.smoothstep(t, 0.23, 0.95);
      const lock = 0.013 * T.MathUtils.smoothstep(t, 0.91, 0.97);
      ram.root.rotation.z = 0;
      ram.root.position.z = 0.099 + 0.167 * pressure + (t < 0.94 ? 0.013 : 0.013 - lock);
    } } };
  });

  part(2, 'welded_pipe', 'Pipe', k => {
    k.pipe(P.steel, 0, 0, -259, 61, 518);
    for (const z of [-93, -367]) {
      k.pipe(P.oldOxide, 0, 0, z, 68, 48);
      k.pipe(P.wornEdge, 0, 0, z, 71, 23, 12, 71, [-quarter + 0.12, 0, 0.08]);
      k.box(P.oil, -34, 57, z, 29, 23, 37, [0, 0, 0.37]);
      if (k.enhanced) {
        screw(k, [-35,69,z], 10, up);
        if (k.detailed) weld(k, [-50,46,z+22], [-13,67,z+24], 4.3, 6);
        if (k.machined) {
          // A filed arc runs obliquely around the pipe clamp.
          const points = Array.from({length: 12}, (_, i): [number,number,number] => {
            const a = -0.3+i*0.2;
            return [-68*Math.sin(a),68*Math.cos(a),z+15-6*Math.cos(a)];
          });
          wire(k,gunmetal,points,3.4,22,6,surface.polished);
          weld(k, [-36,59,z-25], [7,68,z-22], 4, 9);
        }
      }
    }
    k.pipe(P.pipe, 0, 0, -484, 65, 28);
    for (let i = 0; i < 3; i++) k.box(P.oldOxide, -25 + 6 * i, 60 + i, -477 + i * 1.5, 5, 7, 18 - i * 4);
    return collar(k, 590);
  });

  part(2, 'split_chute', 'Flame', k => {
    // Flatten the fan across the bore. Its side rails stop before the neck.
    k.pipe(P.darkSteel, 0, 0, -244, 51, 488);
    for (const side of sides) {
      k.box(P.flame, side * 67, 0, -195, 100, 85 + side, 358, [0, -side * 0.28, 0]);
      k.box(P.steel, side * 118, 0, -198, 21, 97, 347, [0, -side * 0.28, 0]);
      k.rod(P.oil, [side * 155, 0, -355], [side * 27, 0, -465], 32, 26, 8);
      k.box(P.oldOxide, side * 98, 0, -365, 145, 94, 50);
      for (let i = 0; i < 3; i++) {
        k.box(P.oil, side * (63 + i * 11), 43, -215 - i * 41, 74, 6, 14, [0, -side * 0.28, 0]);
      }
      if (k.enhanced) {
        for (const x of [66,137]) screw(k, [side*x,47,-362], 11, up);
        for (let i = 0; i < 3; i++) {
          billet(k, gunmetal, [side*(66+i*11),50,-223-i*41], 78,11,10,3,[0,-side*0.28,0]);
        }
        if (k.detailed) {
          weld(k, [side*81,47,-126], [side*132,47,-303], 5.7, 14);
          billet(k, P.oil, [side*78,43,-136], 46,13,69,5,[0,-side*0.28,0]);
          if (k.machined) {
            for (let i=0; i<6; i++) billet(k, nickel,[side*(70+i*3),52,-112-i*10],41,8,6,2,[0,-side*0.28,0]);
            wire(k, copper, [[side*85,49,-162],[side*121,53,-219],
              [side*159,49,-328],[side*129,47,-369]], 5,18,8,surface.polished);
          }
        }
      }
    }
    return collar(k, 560);
  });

  part(2, 'survey_barrel', 'Rail', k => {
    k.pipe(P.darkSteel, 0, 0, -424, 43, 848);
    for (const s of sides) k.box(P.steel, 39 * s, 24, -413, 21, 42, 821);
    for (const z of [-65, -760]) k.pipe(P.rail, 0, 0, z, 61, 36);
    for (const s of sides) k.box(P.rail, 25 * s, 85, -610, 10, 102, 12);
    for (let i = 0; i < 4; i++) k.box(P.rail, 0, 60 + i * 23, -610, 48, 7, 10);
    if (k.enhanced) {
      billet(k, P.oil, [0,42,-610], 76,26,34,7);
      for (const s of sides) {
        screw(k, [s*26,47,-593], 8);
        billet(k, nickel, [s*39,46,-411], 10,6,810,2,undefined,surface.polished);
      }
      for (const z of [-65,-760]) {
        ferrule(k, P.darkSteel, [0,0,z-14], 64, 9);
        if (k.detailed) {
          screw(k, [0,61,z], 10, up);
          weld(k, [-39,46,z+20], [-13,58,z+20], 4,6);
        }
        if (k.machined) knurl(k, [0,0,z], 61, 16, 40);
      }
      if (k.machined) for (let i=0; i<4; i++) {
        for (const x of [-17,17]) k.box(P.wornEdge,x,60+i*23,-604,7,2,2);
      }
    }
    return collar(k, 920);
  });

  part(3, 'box_mag', 'Salvage', k => {
    if (k.machined) {
      feedBlock(k);
      billet(k,P.darkSteel,[0,-46,0],123,36,157,8);
    } else k.forging(P.oil, 0, -28, 0, 123, 56, 157, 10);
    k.box(P.steel, 0, -143, 13, 106, 201, 134, [-0.13, 0, 0]);
    k.box(P.oldOxide, 0, -241, 26, 118, 30, 149, [-0.13, 0, 0]);
    k.box(P.darkSteel, -52, -156, -22, 9, 124, 19, [-0.1, 0, 0.05]);
    for (let i = 0; i < 4; i++) k.box(P.ivory, -55, -111, 4 + i * 13, 4, 36, 4, [-0.2, 0, 0]);
    k.box(P.wornEdge, -56, -117, 44, 5, 5, 39, [-0.27, 0, 0]);
    if (k.enhanced) {
      billet(k, gunmetal, [-51,-151,73], 12,150,14,4, [-0.13,0,0]);
      screw(k, [-62,k.machined ? -46 : -26,46], 8, left);
      if (k.detailed) {
        for (const y of [-154, -180, -206]) {
          k.rod(P.oil, [-53,y,32], [-55,y,32], 7,7,10);
          k.rod(brass, [-55,y,32], [-56,y,32], 4,4,8);
        }
      }
      if (k.machined) {
        weld(k, [-54,-63,-34], [-54,-65,45], 3, 12);
        screw(k, [-57,-189,77], 7, left);
        billet(k, P.darkSteel, [0,-139,80], 65,152,12,5,[-0.13,0,0]);
      }
    }
    return { hooks: { update(w) {
      if (!k.machined) k.root.position.y = -0.16 * Math.sin(Math.PI * w.reloadTicks / w.plans.rifle.reloadTicks);
    } } };
  });

  part(3, 'magnet_mag', 'Pipe', k => {
    const vertical: [number, number, number] = [quarter, 0, 0];
    if (k.machined) {
      feedBlock(k,true);
      k.ring(P.darkSteel,0,-56,0,70,43,56,8,vertical);
    } else k.ring(P.darkSteel, 0, -42, 0, 70, 43, 84, 8, vertical);
    for (const s of sides) k.box(P.steel, s * 63, -113, 0, 21, 100, 55);
    k.ring(P.oil, 0, -166, 0, 92, 48, 28, 16, vertical);
    k.ring(P.pipe, 0, -200, 0, 99, 48, 40, 16, vertical);
    k.ring(P.wornEdge, 0, -224, 0, 86, 48, 8, 16, vertical);
    if (k.enhanced) for (const s of sides) {
      screw(k, [s*63,-100,28], 10);
      billet(k, P.oldOxide, [s*65,-191,52], 38,51,27,7);
      if (k.detailed) {
        screw(k, [s*65,-191,66], 8);
        wire(k, copper, [[s*57,-31,28],[s*73,-62,48],[s*69,-121,45],[s*65,-170,57]], 6, 10);
      }
      if (k.machined) spring(k, copper, [s*65,-135,0], 21,59,5,3.5,up);
    }
  });

  part(3, 'drum_feed', 'Rail', k => {
    k.box(P.darkSteel, 0, -39, 0, 109, 78, 106);
    k.pipe(P.rail, 0, -159, 0, 124, 145, 8);
    for (let i = 0; i < 12; i++) {
      const a = i * Math.PI / 6;
      k.box(P.steel, -120 * Math.sin(a), -159 + 120 * Math.cos(a), 0, 15, 20, 155, [0, 0, a]);
    }
    k.pipe(P.oil, 0, -159, 79, 90, 20, 8);
    const key = k.moving('winding-key', 0, -159, 102);
    key.pipe(P.wornEdge, 0, 0, 0, 25, 32, 6);
    for (const s of sides) key.ring(P.wornEdge, 35 * s, 0, 14, 23, 13, 14, 8);
    if (k.enhanced) {
      ferrule(k, P.darkSteel, [0,-159,66], 124.5, 18);
      screw(key, [0,0,16], 13);
      if (k.detailed) {
        for (let i=0; i<6; i++) {
          const a = i*Math.PI/3;
          screw(k, [105*Math.cos(a),-159+105*Math.sin(a),73], 8);
        }
        if (k.machined) {
          feedBlock(k);
          knurl(k,[0,-159,81],89,10,56);
          spring(k, brass,[0,-159,90],17,11,2,2);
        }
      }
    }
    return { hooks: { update(w) {
      key.root.rotation.z = k.machined ? 0 : w.reloadTicks * Math.PI / 15;
    } } };
  });

  part(4, 'tubular_stock', 'Pipe', k => {
    for (const s of sides) k.pipe(P.steel, s * 54, -17, 189, 29, 374, 8);
    k.forging(P.pipe, 0, 4, 36, 174, 112, 72, 17);
    k.forging(P.wood, 0, 17, 161, 139, 68, 184, 13);
    k.box(P.oil, 0, -36, 395, 155, 180, 43);
    if (k.enhanced) {
      billet(k, P.tape, [0,-49,95], 168,72,68,9,undefined,surface.cloth);
      // The catch and the flush screws read in the strip above the HUD.
      billet(k, P.darkSteel, [0,54,44], 91,16,37,6);
      for (const s of sides) screw(k, [s*31,62,44], 8, up);
      if (k.detailed) {
        plate(k, P.oldOxide, [-77,12,51], [[-22,-28],[15,-30],[31,-6],[19,27],[-18,28]],
          25,2,left,surface.rust);
        screw(k, [-90,19,52], 9, left);
        for (const s of sides) ferrule(k, gunmetal,[s*54,-17,146],31,16,16);
      }
      if (k.machined) {
        for (const s of sides) {
          screw(k, [s*42,51,112], 8, up);
          wire(k, nickel, [[s*59,52,73],[s*60,46,81],[s*59,46,187],[s*57,43,205]],3,10,6,surface.polished);
        }
        weld(k, [-46,59,24], [44,59,24], 2.8,14);
      }
    } else k.box(P.tape, 0, -49, 95, 168, 72, 68);
    k.box(P.tape, -92, -84, 109, 31, 6, 32, [0, -0.21, 0.54]);
    for (let i = 0; i < 5; i++) k.box(P.wood, -85, -71 + i * 11, 99, 5, 4, 32, [0.28, 0, 0]);
  });

  part(4, 'spade_stock', 'Rail', k => {
    k.forging(P.steel, 0, 0, 172, 117, 97, 344, 13);
    k.box(P.rail, -64, -29, 171, 33, 54, 333);
    for (let i = 0; i < 6; i++) k.box(P.ivory, -82, -29, 65 + i * 33, 4, 53, 13, [-0.3, 0, 0]);
    k.rod(P.wornEdge, [-85, -32, 315], [79, -32, 315], k.enhanced ? 25 : 33);
    const foot = k.moving('hinged-spade', 0, -32, 315);
    foot.box(P.darkSteel, 0, -49, -118, 84, 44, 255);
    foot.box(P.rail, 0, -75, -245, 179, 95, 32);
    if (k.enhanced) {
      screw(k, [-84,-32,315], 12, left);
      billet(k, P.darkSteel, [0,43,66], 120,13,93,5);
      for (const s of sides) {
        screw(k, [s*41,49,68], 8, up);
        billet(foot, gunmetal, [s*72,-75,-226], 28,95,14,5);
        if (k.detailed) {
          screw(foot, [s*72,-84,-218],10);
          weld(foot, [s*40,-53,-230], [s*40,-53,-190], 4,7);
        }
      }
      if (k.machined) {
        spring(foot, brass, [-55,0,0], 29, 30, 3, 3.5, left);
        for (const x of [-54,-26,0,26,54]) billet(foot, P.darkSteel,[x,-108,-245],12,27,39,4);
      }
    }
    return { hooks: { update(w) { foot.root.rotation.x = w.planted ? -1.35 : 0; } } };
  });

  part(4, 'spring_sling', 'Salvage', k => {
    k.forging(P.wood, 0, -13, 171, 114, 129, 342, 14);
    k.pipe(P.oil, -76, 7, 139, 25, 274, 8);
    if (k.enhanced) {
      spring(k, nickel, [-76,7,24], 35, 222, 7.5, 7);
      for (const z of [14,262]) ferrule(k, P.oldOxide, [-76,7,z],38,22,16);
      screw(k, [-76,7,276],15);
      if (k.detailed) {
        for (const z of [20,258]) {
          billet(k,P.darkSteel,[-52,11,z],44,61,26,8);
          screw(k,[-44,41,z],9,up);
        }
        rag(k, [-36,-192,239],51,75,[-0.3,0,0.21]);
        if (k.machined) knurl(k,[-76,7,262],38,14,24);
      }
    } else for (let i = 0; i < 8; i++) {
      k.ring(P.wornEdge, -76, 7, 30 + 30 * i, 42, 27, 12, 8, [0.17, 0, 0]);
    }
    k.box(P.tape, -27, -113, 213, 62, 160, 14, [-0.3, 0, -0.15]);
    for (let i = 0; i < 4; i++) k.box(P.tape, -58 + i * 14, -200, 239, 10, 35 + i * 12, 11);
  });

  registerSights(part);
  registerMuzzles(part);
  registerTools(part);
}

function registerMuzzles(part: PartRegistrar) {
  part(6, 'whistle_cap', 'Salvage', k => {
    if (k.enhanced) {
      turned(k, [0,0,0], k.facets, [
        [25,-152,nickel,surface.polished],[53,-152,nickel,surface.polished],[57,-148],
        [57,-135,P.oldOxide],[62,-131,P.oldOxide],[62,-116,gunmetal],[55,-111],
        [55,-32,nickel,surface.polished],[51,-28,P.oil],[24,-28,P.oil],[25,-152],
      ], P.steel);
      billet(k, nickel,[0,60,-93],40,44,44,7,[0.15,0,0],surface.polished);
      billet(k, P.oil,[0,69,-67],25,9,7,3);
      if (k.detailed) {
        screw(k, [-21,66,-94], 7,left);
        if (k.machined) {
          weld(k, [-21,51,-111], [-21,51,-74],3.6,7);
          knurl(k, [0,0,-124],62,10,34,undefined,P.oldOxide);
        }
      }
    } else {
      k.ring(P.steel, 0, 0, -79, 55, 24, 102);
      k.ring(P.oldOxide, 0, 0, -123, 62, 27, 23);
      k.ring(P.wornEdge, 0, 0, -143, 57, 25, 18);
      k.box(P.wornEdge, 0, 60, -93, 40, 44, 44, [0.15, 0, 0]);
      k.box(P.oil, 0, 69, -67, 25, 9, 6);
    }
    return muzzle(k, 152);
  });

  part(6, 'scrap_brake', 'Pipe', k => {
    // Four hoops bridged by staves leave three rows of open gas ports.
    for (let i = 0; i < 4; i++) k.ring(P.pipe, 0, 0, -41 - i * 52, 76, 46, 26);
    for (let i = 0; i < 8; i++) {
      const a = i * Math.PI / 4 + Math.PI / 8;
      k.box(P.pipe, -60 * Math.sin(a), 60 * Math.cos(a), -119, 20, 25, 146, [0, 0, a]);
    }
    k.ring(P.oil, 0, 0, -217, 73, 39, 14);
    if (k.enhanced) {
      ferrule(k, P.darkSteel, [0,0,-35], 77,12);
      for (const s of sides) {
        screw(k, [s*45,39,-28], 8);
        if (k.detailed) for (const z of [-92,-145,-197]) {
          weld(k, [s*19,72,z], [s*36,65,z], 4.1, 4);
        }
      }
      if (k.machined) knurl(k, [0,0,-41],77,12,48);
    }
    return muzzle(k, 224);
  });

  part(6, 'choke_cone', 'Flame', k => {
    k.pipe(copper, 0, 0, -62, 51, 68, 12, 85);
    k.pipe(copper, 0, 0, -137, 85, 82, 12, 30);
    k.ring(P.flame, 0, 0, -96, 89, 79, 16);
    k.ring(P.oil, 0, 0, -197, 32, 17, 38);
    k.ring(P.wornEdge, 0, 0, -218, 35, 17, 4);
    if (k.enhanced) {
      ferrule(k, gunmetal, [0,0,-169],41,14);
      for (let i=0; i<6; i++) {
        const a = i*Math.PI/3;
        k.rod(P.darkSteel, [53*Math.sin(a),53*Math.cos(a),-35],
          [82*Math.sin(a),82*Math.cos(a),-88],6,9,8);
        if (k.detailed) screw(k,[79*Math.sin(a),79*Math.cos(a),-87],7);
      }
      if (k.machined) {
        for (let i=0; i<4; i++) ferrule(k, brass, [0,0,-116-i*12], 76-i*8, 7);
      }
    }
    return muzzle(k, 220);
  });
}

function registerTools(part: PartRegistrar) {
  part(7, 'rusted_harpoon', 'Salvage', k => {
    if (k.machined) return harpoon(k);
    k.forging(P.darkSteel, -21, 0, -49, 55, 84, 207, 9);
    for (const s of sides) {
      const y = s * 29;
      const z = s > 0 ? -462 : -318;
      k.pipe(P.oldOxide, -31, y, z / 2, 18, -z, 8);
      if (k.enhanced) {
        blade(k, P.rust, [[[-31,y,z+5],23,18], [[-31,y,z-12],37,37]], [-31,y,z-95]);
        if (k.detailed) {
          ferrule(k, P.darkSteel, [-31,y,z+17],21,16,12);
        }
      } else k.pipe(P.rust, -31, y, z - 45, 37, 100, 6, 0);
      k.rod(P.oldOxide, [-31, y, z - 18], [-83, y, z + 48], 21, 0);
    }
    if (k.enhanced) {
      screw(k, [-21,0,55], 15);
      billet(k, P.oldOxide, [-23,1,-130], 60,90,23,8,undefined,surface.rust);
      if (k.detailed) {
        screw(k, [-23,46,-130],9,up);
        weld(k, [-49,19,-123], [-49,-29,-123],3,6);
      }
    }
    for (let i = 0; i < 3; i++) k.pipe(P.steel, -31, 29, -47 - i * 25, 26, 12, 8);
  });

  part(7, 'tow_hook', 'Pipe', k => {
    if (k.machined) return towHook(k);
    k.box(P.steel, -34, 0, -98, 70, 68, 247);
    const reel = k.moving('cable-reel', -34, 0, -6);
    reel.pipe(P.darkSteel, 0, 0, 0, 72, 86, 8);
    for (const z of [-43, 43]) reel.pipe(P.pipe, 0, 0, z, 89, 16, 8);
    reel.pipe(P.oil, 0, 0, 56, 57, 17, 8);
    reel.pipe(P.wornEdge, 0, 0, 71, 24, 20, 6);
    reel.pipe(P.steel, -31, 19, 65, 11, 14, 6);
    k.rod(P.oil, [-77, 22, 0], [-77, 22, -325], 12);
    k.rod(P.wornEdge, [-77, 22, -325], [-140, 22, -385], 18);
    k.rod(P.pipe, [-140, 22, -385], [-203, 22, -327], 23);
    k.rod(P.pipe, [-203, 22, -327], [-182, 22, -274], 19, 0);
    k.pipe(P.pipe, -64, 0, -218, 62, 32, 8);
    if (k.enhanced) {
      ferrule(reel, P.darkSteel,[0,0,45],89,14);
      screw(reel,[0,0,81],15);
      for (const z of [-330,-284]) ferrule(k,P.steel,[-77,22,z],18,18,16);
      if (k.detailed) {
        spring(reel,gunmetal,[0,0,-33],74,66,5,6);
        for (let i=0; i<5; i++) screw(reel,[71*Math.sin(i*1.257),71*Math.cos(i*1.257),52],8);
      }
    }
    return { hooks: { update(w, dt) {
      if (w.toolCooldowns[w.plans.rifle.partIds[6]]) reel.root.rotation.z += dt * 5;
    } } };
  });

  part(7, 'flame_lance', 'Flame', k => {
    if (k.machined) return flameLance(k);
    k.box(P.flame, -42, 0, -99, 99, 171, 54);
    for (const s of sides) {
      k.pipe(P.oil, -58, 64 * s, -65, 57, 262, 8);
      k.pipe(P.steel, -58, 64 * s, 80, 52, 28, 8, 57);
      k.pipe(copper, -58, 64 * s, 107, 22, 30, 6);
      k.pipe(P.flame, -58, 64 * s, -32, 60, 20, 8);
    }
    k.rod(copper, [-58, 64, 121], [-162, 52, 141], 13);
    k.rod(P.darkSteel, [-162, 52, 141], [-169, -48, 142], 15);
    k.rod(copper, [-169, -48, 142], [-58, -64, 121], 13);
    k.pipe(P.steel, -58, 0, -302, 31, 368, 8);
    k.pipe(copper, -58, 0, -486, 34, 96, 12, 61);
    k.ring(P.oil, -58, 0, -546, 62, 30, 24);
    if (k.enhanced) {
      for (const s of sides) {
        ferrule(k, P.darkSteel, [-58,64*s,80],58,21);
        screw(k, [-58,64*s,122],14,undefined,brass);
        if (k.detailed) {
          for (const x of [-94,-22]) screw(k,[x,64*s,94],9);
          ferrule(k, copper,[-58,64*s,-138],60,19);
        }
      }
    }
  });

  part(7, 'barrier_clamp', 'Rail', k => {
    if (k.machined) return { hooks: new BarrierClamp(k) };
    k.forging(P.steel, -46, -74, -51, 107, 197, 95, 19);
    const lever = k.moving('clamp-lever', -42, 10, -14);
    lever.box(P.rail, -18, 54, 0, 39, 197, 48, [0, 0, 0.53]);
    k.pipe(P.wornEdge, -42, 10, 19, 25, 22, 6);
    for (const s of sides) {
      k.box(P.darkSteel, -53, -111 + 70 * s, -185, 137, 33, 251);
      for (let i = 0; i < 5; i++) {
        const z = -145 - i * 36;
        k.rod(P.wornEdge, [-55, -111 + 54 * s, z], [-55, -111 + 25 * s, z], 17, 2);
      }
    }
    if (k.enhanced) {
      screw(k, [-42,10,30],16);
      billet(lever, P.darkSteel, [-55,116,0],48,57,53,9,[0,0,0.53]);
      for (const s of sides) {
        screw(k, [-86,-111+70*s,-59],11);
        if (k.detailed) {
          billet(k, P.steel, [-113,-111+70*s,-180],22,42,204,7);
          weld(k, [-123,-111+70*s,-92], [-123,-111+70*s,-132],4,8);
        }
      }
    }
    return { hooks: { update(w) {
      const alt = w.plans.rifle.alt;
      const lock = w.ripTicks && alt.action === 'barrierClamp' ? w.ripTicks / alt.ripTicks : Number(w.clamped);
      lever.root.rotation.z = lock * -1.1;
    } } };
  });
}
