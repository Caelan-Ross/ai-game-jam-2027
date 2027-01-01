import * as T from 'three';
import { PALETTE as P, surface } from '../../lowPolyFactory';
import type { ScrapKit } from '../frames';
import { billet, brass, ferrule, gunmetal, nickel, screw, spring, turned, up, wire } from '../machining';
import type { PartMounts } from '../types';
import { pawlMask } from './action';
import { gauge, instrumentBatch } from './instruments';

export function flameLance(k: ScrapKit): PartMounts {
  // Two steel pressure bottles, strapped together and plumbed up to the
  // regulator on the near end. The outboard sight glass reads against a
  // dark backing even if the silhouette crosses the sunlit yard.
  billet(k,P.flame,[-62,1,-108],128,186,54,14);
  for (const y of [-66,66]) {
    turned(k,[-66,y,0],32,[
      [0,-224],[47,-219],[58,-202],[58,53,gunmetal],[48,76],[27,82,brass],[22,93],[0,93],
    ],P.darkSteel);
    for (const d of [-160,24]) ferrule(k,P.flame,[-66,y,d],62,25,36);
    screw(k,[-66,y,94],14,undefined,brass);
    wire(k,P.copper,[[-67,y,91],[-107,y,106],[-142,y*0.8,81],[-158,y*0.6,14]],11,12,9);
    billet(k,P.darkSteel,[-179,y,2],180,26,51,6);
  }
  const fuel = gauge(k,'fuel-needle',[-166,4,109],74);
  const x = -275, z = 72;
  billet(k,gunmetal,[x,0,23],65,239,41,10);
  billet(k,P.oil,[x,0,47],55,210,16,6);
  for (const side of [-1,1]) {
    const y = side*108;
    k.rod(brass,[x,y-17,z],[x,y+17,z],32,32,12);
    ferrule(k,nickel,[x,side*92,z],30,8,24,up);
    k.rod(P.copper,[x,y,51],[-71,side*90,-27],10,10,10);
    k.rod(P.carryJaws,[x+side*21,-94,z+9],[x+side*21,94,z+9],3,3,6);
  }
  for (let i=-4;i<=4;i++) {
    k.add(new T.BoxGeometry(i%2 ? 12 : 20,3.5,3),P.ivory,x-20,i*18,z+24,undefined,surface.polished);
  }
  const level = k.moving('fuel-column',x,-90,z);
  level.rod(0xff8213,[0,0,0],[0,180,0],19,19,20);
  level.rod(0xffdc58,[0,175,0],[0,182,0],20,20,20);
  k.rod(P.wornEdge,[x+13,-92,z+18],[x+13,92,z+18],1.7,1.7,6);

  // The plain atlas cell is reserved for the incandescent pilot, the liquid
  // and the exposed throat between the dark fins. Never heat the whole rig.
  const nx = -130, ny = 104;
  wire(k,P.copper,[[-66,62,-184],[-93,82,-253],[nx,ny,-301],[nx,ny,-350]],27,12,12);
  k.pipe(gunmetal,nx,ny,-434,32,240,24);
  spring(k,P.copper,[nx,ny,-517],34,181,7,5);
  turned(k,[nx,ny,0],36,[
    [33,-653],[63,-653],[66,-649],[66,-625,nickel],[61,-619,P.copper],
    [38,-519],[30,-513],[30,-653],
  ], P.oil);
  for (let i=0;i<5;i++) {
    const r = 42+i*4, d = -539-i*17;
    ferrule(k,P.darkSteel,[nx,ny,d],r+6,9,32);
    k.add(new T.CylinderGeometry(r+4,r,8,32,1,true),0xe14208,nx,ny,d-8.5,up,surface.plain);
  }
  k.add(new T.CylinderGeometry(41,36,23,32,1,true),0xe14208,nx,ny,-515,up,surface.plain);
  k.anchor('launch-tip',nx,ny,-653);
  const heat = k.anchor('nozzle-heat',nx,ny,-609);
  wire(k,brass,[[nx-29,ny,-411],[nx-67,ny+20,-481],[nx-72,ny+31,-550],[nx-74,ny+46,-573]],8,14,8);
  k.pipe(P.oil,nx-74,ny+46,-580,16,46,16);
  ferrule(k,brass,[nx-74,ny+46,-598],19,10,18);
  const pilot = k.moving('pilot-light',nx-74,ny+46,-603);
  pilot.rod(0xff7810,[0,0,0],[-4,19,-28],14,17,10);
  pilot.rod(0xffb02d,[-4,19,-28],[1,58,-48],17,0,10);
  pilot.rod(0xffe993,[-2,8,-11],[-4,39,-21],10,0,10);
  pawlMask(k);
  k.material.emissive.setHex(0xff6208);
  k.material.emissiveIntensity = 0.35;
  const animate = instrumentBatch(k,level,fuel.needle,pilot);
  let clock = 0, temperature = 0;
  return { hooks: { update(w,dt) {
    const alt = w.plans.rifle.alt;
    if (alt.action !== 'flameCone') return;
    const fraction = w.fuel/alt.maxFuel;
    level.root.scale.y = Math.max(0.001,fraction);
    level.root.userData.level = fraction;
    fuel.set(fraction);
    const lit = (w.toolCooldowns.flame_lance ?? 0) > 0;
    clock += dt;
    temperature = T.MathUtils.damp(temperature,lit ? 1 : 0,lit ? 15 : 3.8,dt);
    heat.userData.heat = temperature;
    k.material.emissiveIntensity = 0.35+temperature*3;
    pilot.root.scale.y = 1+temperature*0.63+Math.sin(clock*23)*0.12;
    pilot.root.rotation.z = Math.sin(clock*17)*0.14;
    animate();
  } } };
}
