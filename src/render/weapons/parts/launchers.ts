import * as T from 'three';
import { PARTS, type SimSnapshot } from '../../../sim';
import { PALETTE as P, surface } from '../../lowPolyFactory';
import type { ScrapKit } from '../frames';
import { billet, blade, brass, ferrule, gunmetal, nickel, plate, screw, spring, turned, up, wire } from '../machining';
import type { PartAnimHooks, PartMounts } from '../types';
import { gauge, instrumentBatch } from './instruments';

const { smoothstep } = T.MathUtils;

// The incoming model is visible for nine ticks before the new plan seats.
// During that window use its own deadline, even when refitting mid-cycle.
function recharge(w: SimSnapshot['weapon'], id: string) {
  const stats = PARTS[id].stats;
  return 'resetTicks' in stats ? 1-(w.toolCooldowns[id] ?? 0)/stats.resetTicks : 1;
}

export function harpoon(k: ScrapKit): PartMounts {
  const x = -114, y = 91, z = -765;
  // Open channel, two bright runners and a spring-driven shoe. The full
  // shaft, fletching, ground head and both barbs leave this bed together.
  billet(k,P.steel,[-63,0,-41],129,77,188,12);
  billet(k,P.oil,[x,29,-177],96,55,464,8);
  for (const side of [-1,1]) {
    const u = x+side*39;
    billet(k,gunmetal,[u,58,-182],20,37,465,5);
    billet(k,nickel,[u,78,-187],12,5,455,1,undefined,surface.polished);
    for (const d of [-391,-17]) screw(k,[u,80,d],6,up);
  }
  for (const d of [-342,-316,-290]) k.box(P.pipe,x,58,d,49,4,12);
  const shoe = k.moving('harpoon-carriage',x,y,0);
  billet(shoe,P.oldOxide,[0,-8,19],54,55,42,7);
  screw(shoe,[0,-8,40],12);
  billet(k,P.oldOxide,[-153,0,-4],127,53,78,9);
  wire(k,brass,[[-97,-41,8],[-149,-51,29],[-211,-32,11],[-211,11,-23]],7,12);
  const tension = gauge(k,'tension-needle',[-196,9,62]);
  k.anchor('launch-tip',x,y,z);
  const p = k.moving('loaded-projectile',x,y,z);
  turned(p,[0,0,0],24,[
    [0,88],[26,88],[26,178,nickel],[28,182],[28,199],[20,207],[20,661,gunmetal],
    [22,664],[22,678,brass],[26,680],[26,756,nickel],[22,765],[0,765],
  ],P.rust);
  blade(p,P.rust,[[[0,0,173],35,27],[[0,0,143],95,44],[[0,0,82],52,32]], [0,0,0]);
  for (const side of [-1,1]) {
    // Separate backward teeth cut a deep notch out of each shoulder.
    plate(p,P.rust,[0,0,115],[[side*40,-4],[side*71,4],[side*127,-157],[side*42,-46]],
      25,3,[-1.1,0,0]);
    plate(p,P.wornEdge,[0,12,121],[[side*58,4],[side*74,4],[side*127,-157]],
      3,0,[-1.1,0,0],surface.polished);
    blade(p,gunmetal,[[[0,0,688],29,13],[[0,0,629],27,22]], [side*23,0,546]);
  }
  spring(p,brass,[0,0,209],20,67,5,4);
  for (const d of [287,569,587]) ferrule(p,P.pipe,[0,0,d],23,12,20);
  const animate = instrumentBatch(k,shoe,tension.needle);
  return { hooks: { update(w) {
    const t = recharge(w,'rusted_harpoon');
    // Let the empty trough read before feeding the new shaft from below.
    const feed = smoothstep(t,0.59,0.95);
    const latch = smoothstep(t,0.95,1);
    p.root.visible = t >= 0.53;
    if (p.root.visible) {
      p.root.position.y = y*0.001-0.21*(1-smoothstep(t,0.53,0.71));
      p.root.position.z = z*0.001+0.37*(1-feed)-0.012*(feed-latch);
    }
    shoe.root.position.z = -0.327*(1-smoothstep(t,0.08,0.57))+0.37*(smoothstep(t,0.53,0.71)-feed);
    tension.set(t);
    animate();
  } } };
}

// Fixed-step contacts shared by the moving steel, ratchet and sound cues.
const tow = PARTS.tow_hook.stats;
if (!('action' in tow) || tow.action !== 'pull') throw new Error('Expected the tow hook to pull');
export const winch = { tug: 60, rip: 78, dock: tow.resetTicks };

export class TowWinch implements PartAnimHooks {
  constructor(readonly update: NonNullable<PartAnimHooks['update']>,
    readonly kick: (strain: number, snap: number) => void, readonly wind: (length: number) => void) {}
}

export function towHook(k: ScrapKit): PartMounts {
  // Carry the reel outboard of the support hand. Keep the open throat in
  // view as a load drops under the bore, even on the last short pull.
  billet(k,P.steel,[-136,1,-56],276,70,120,11);
  for (const u of [-51,-145]) screw(k,[u,37,-54],12,up);
  billet(k,P.pipe,[-267,-4,-58],100,107,67,14);
  const reel = k.moving('cable-reel',-264,3,3);
  reel.pipe(P.darkSteel,0,0,0,69,94,24);
  spring(reel,gunmetal,[0,0,-39],69,78,6,6.5);
  for (const d of [-47,47]) {
    reel.pipe(P.oil,0,0,d,87,13,32);
    ferrule(reel,brass,[0,0,d],89,13,32);
  }
  for (let i=0;i<6;i++) {
    const a = i*Math.PI/3;
    const x = -Math.sin(a)*54, y = Math.cos(a)*54;
    billet(reel,i ? P.pipe : P.rail,[x,y,59],24,64,12,5,[0,0,a]);
    screw(reel,[-Math.sin(a)*70,Math.cos(a)*70,65],7);
  }
  reel.pipe(gunmetal,0,0,61,37,22,24);
  screw(reel,[0,0,72],19,undefined,brass);
  // Asymmetric index and drive dogs keep rotation readable at speed.
  for (let i=0;i<16;i++) {
    const a = i*Math.PI/8;
    billet(reel,i===0 ? P.ivory : gunmetal,[-Math.sin(a)*88,Math.cos(a)*88,47],14,11,15,3,[0,0,a]);
  }
  billet(reel,P.ivory,[0,54,66],9,21,4,2);
  billet(k,P.darkSteel,[-367,-17,-28],171,44,46,6);
  const tension = gauge(k,'tension-needle',[-440,17,23],71);
  // Fairlead and cable point at the swaged shank on the detachable hook.
  const x = -308, y = 123;
  wire(k,gunmetal,[[-335,12,-21],[-339,72,-47],[x,y,-93],[x,y,-199]],14,17,10);
  billet(k,gunmetal,[x,59,-226],56,116,52,10);
  billet(k,P.darkSteel,[x,0,-170],63,48,171,8);
  k.ring(P.pipe,x,y,-235,47,37,102,32);
  k.ring(nickel,x,y,-276,51,38,20,32);
  for (const side of [-1,1]) {
    billet(k,gunmetal,[x+side*44,y,-305],17,61,78,6);
    screw(k,[x+side*44,y+31,-316],8,up,brass);
  }
  k.anchor('cable-guide',x,y,-286);
  const tip = [x-107,y+14,-632] as const;
  k.anchor('launch-tip',...tip);
  const hook = k.moving('loaded-projectile',...tip);
  hook.anchor('tow-eye',107,-14,346);
  // A broad, forged crook curling back into a sharp inward-facing point.
  // The forward rake keeps the whole hook aft of its true contact tip.
  hook.pipe(P.darkSteel,107,-14,282,22,128,18);
  for (const d of [236,268,323]) ferrule(hook,d===268 ? P.pipe : nickel,[107,-14,d],29,18,24);
  wire(hook,gunmetal,[[107,-14,240],[107,26,161],[92,86,118],[52,123,111],
    [-11,128,107],[-64,98,94],[-81,44,90],[-65,-15,82],[-44,-30,69]],26,34,12,surface.polished);
  blade(hook,P.wornEdge,[[[-61,-17,94],24,24],[[-42,-31,65],27,24],[[-28,-21,43],25,21]], [0,0,0]);
  plate(hook,P.pipe,[107,1,206],[[-24,-21],[24,-21],[30,6],[19,22],[-19,22],[-30,6]],36,4);
  // Opposed ground flukes catch under the skin of the target.
  for (const side of [-1,1]) {
    blade(hook,P.oldOxide,[[[-17,-13,31],15,15],[[-14+side*23,-6,53],14,12]],
      [-9+side*52,8,89]);
  }
  const animate = instrumentBatch(k,reel,tension.needle);
  let strain = 0, snap = 0;
  function kick(tug: number, recoil: number) {
    strain = tug;
    snap = recoil;
    // Only the tool bucks on the side rail. Never kick the player's eye.
    k.root.rotation.z = 0.058*strain - 0.165*snap;
    k.root.position.z = -0.018*Math.abs(strain) + 0.067*snap;
    k.root.updateMatrixWorld();
  }
  function wind(length: number) {
    // The geared face turns with the actual measured payout, including
    // when a target or the shooter moves during the haul.
    const paidOut = length/(1.2+length);
    reel.root.rotation.z = length/0.165 + strain*0.21 - snap*0.75;
    reel.root.userData.paidOut = paidOut;
    reel.root.position.z = 0.003 + snap*0.028;
    tension.set(1-paidOut+paidOut*(Math.abs(strain)*0.23+Math.max(0,snap)*0.68));
    animate();
  }
  return { hooks: new TowWinch(w => {
    hook.root.visible = !w.toolCooldowns.tow_hook;
    if (hook.root.visible) {
      kick(0,0);
      wind(0);
    }
  },kick,wind) };
}
