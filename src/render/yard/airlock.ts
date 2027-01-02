import * as T from 'three';
import { AIRLOCK_WALLS, INNER, OUTER, type Airlock } from '../../sim/range/airlock';
import { PALETTE as P, surface } from '../lowPolyFactory';
import { Steelwork } from './steelwork';
import { stencil } from './annexSigns';

const half = Math.PI/2;
const zinc = 0x8c8170, coal = 0x3a3732, ochre = 0xb98645;

function shutter(parent: T.Group, outer: boolean) {
  const { min, max } = outer ? OUTER : INNER;
  const x = (min.x+max.x)/2, z = (min.z+max.z)/2, w = max.z-min.z;
  const frame = new Steelwork(), slats = new Steelwork();
  for (const s of [-1,1]) {
    const v = z+s*(w/2+0.047);
    frame.box(x,2.00,v,0.47,3.76,0.202,coal,0,0,0,surface.girder);
    frame.box(x,0.28,v,0.64,0.56,0.32,zinc,0,0,0,surface.girder);
    frame.box(x,1.94,v-s*0.11,0.18,3.86,0.04,P.nickel);
    for (const f of [-1,1]) {
      frame.box(x+f*0.25,1.67,v,0.047,2.24,0.154,ochre,0,0,0,surface.girder);
      for (let i = 0; i < 8; i++) {
        frame.box(x+f*0.279,0.74+i*0.264,v,0.167,0.103,0.013,P.darkSteel,0,half,-0.44*s);
      }
      frame.rivet(x+f*0.324,0.24,v,0.04,3,half*f);
    }
    frame.rod([x,3.7,v],[x,3.7,v+s*0.16],0.19,P.steel,12);
  }
  frame.box(x,3.56,z,0.42,1.45,w+0.41,0x6e6154,0,0,0,surface.girder);
  frame.box(x,2.84,z,0.62,0.13,w+0.62,P.oldOxide);
  frame.box(x,3.43,z,0.62,0.079,w+0.47,zinc,0,0,0,surface.girder);
  frame.rod([x,3.79,z-w/2],[x,3.79,z+w/2],0.31,0x695340,12,surface.girder);
  for (const v of [-0.82,0,0.82]) {
    const p = z+v*w*0.5;
    frame.rod([x,3.79,p-0.076],[x,3.79,p+0.076],0.341,P.darkSteel,12);
  }
  for (const f of [-1,1]) {
    const side = f*half;
    const toPit = f === -1;
    frame.box(x+f*0.27,3.14,z,w+0.34,0.54,0.09,P.darkSteel,0,side);
    stencil(parent,toPit ? 'COMBAT ANNEX' : 'FIRING RANGE',x+f*0.317,3.14,z,w+0.27,0.46,side);
    frame.box(x+f*0.276,1.28,z+f*(w/2+0.27),0.168,0.55,0.274,P.darkSteel);
    frame.rod([x+f*0.357,1.32,z+f*(w/2+0.27)],[x+f*0.4,1.32,z+f*(w/2+0.27)],0.092,P.wornEdge,8);
    frame.rod([x+f*0.38,1.32,z+f*(w/2+0.27)],[x+f*0.425,1.32,z+f*(w/2+0.27)],0.065,ochre,8);
    for (const s of [-1,1]) {
      const v = z+s*(w/2-0.21);
      slats.box(x+f*0.073,1.41,v,0.035,2.78,0.105,0x645349,0,0,0,surface.girder);
      for (const y of [0.21,0.88,1.62,2.5]) slats.rivet(x+f*0.092,y,v,0.028,3,side);
      for (const y of [1.27,1.63]) {
        slats.box(x+f*0.089,y,z+f*0.208*s,0.571,0.121,0.029,0xf1d398,0,side,s*0.615);
      }
    }
  }
  for (let i=0; i<14; i++) {
    const y = 0.1 + i*0.2;
    slats.box(x,y,z,0.126,0.198,w,i%3 ? 0x898477 : 0x9c9180,0,0,0,surface.girder);
    slats.box(x,y-0.077,z,0.157,0.035,w-0.025,coal);
  }
  slats.box(x,0.075,z,0.191,0.15,w+0.022,0x514239,0,0,0,surface.girder);
  frame.build(parent,true,outer ? 'east-gate' : 'pit-gate');
  return slats.build(parent,false,outer ? 'outer-shutter' : 'inner-shutter');
}

export class AirlockYard {
  private readonly rangeEnd = new T.Group();
  private readonly pitEnd = new T.Group();
  private readonly tunnel = new T.Group();
  private readonly outer = shutter(this.rangeEnd,true);
  private readonly inner = shutter(this.pitEnd,false);

  constructor(parent: T.Object3D) {
    const skin = new Steelwork();
    parent.add(this.rangeEnd,this.pitEnd,this.tunnel);
    // The collision slabs overlap at both corners. Butt the skins there
    // and tuck the far ends inside the inner shutter's guide channel.
    const baffle = AIRLOCK_WALLS.find(b => b.id === 'lock-baffle')!;
    const elbow = AIRLOCK_WALLS.find(b => b.id === 'lock-elbow')!;
    for (const { id, min, max } of AIRLOCK_WALLS) {
      const end = Math.min(max.x,(INNER.min.x+INNER.max.x)/2);
      const front = id === 'lock-inside' ? baffle.max.z : min.z;
      const back = id === 'lock-outside' ? elbow.min.z : max.z;
      const x = (min.x+end)/2, z = (front+back)/2;
      const w = end-min.x, d = back-front;
      skin.box(x,1.65,z,w,3.3,d,0x79644e,0,0,0,surface.girder);
      for (const y of [0.18,1.04,2.77]) skin.box(x,y,z,w+0.041,w>d ? 0.096 : 0.112,d+0.041,coal);
    }
    for (const [x,z,w,d] of [[11.15,1,2.3,2], [13.65,2.8,2.7,5.6], [16.5,4.3,3,2.6]]) {
      skin.box(x,-0.05,z,w,0.1,d,0x776858,0,0,0,surface.girder);
      skin.box(x,3.18,z,w,0.15,d+0.25,0x413b37);
      for (let u = -w/2+0.2; u<w/2; u+=0.34) {
        skin.box(x+u,0.003,z,0.034,0.006,d-0.15,0xad916b);
        skin.box(x+u,3.02,z,0.12,0.15,d+0.18,P.darkSteel);
      }
      skin.box(x,2.94,z,0.8,0.083,0.27,P.darkSteel);
      skin.box(x,2.885,z,0.611,0.056,0.18,0xffecc7);
    }
    for (const y of [2.41,2.66]) {
      skin.rod([14.81,y,0.14],[14.81,y,2.76],0.09,P.oldOxide);
      skin.rod([12.49,y,2.27],[12.49,y,5.46],0.09,P.gunmetal);
      for (let i=0;i<3;i++) {
        skin.rod([14.81,y,0.3+i],[14.81,y,0.43+i],0.122,zinc);
        skin.rod([12.49,y,2.51+i],[12.49,y,2.64+i],0.122,zinc);
      }
    }
    skin.build(this.tunnel,true,'blind-elbow');
    stencil(this.tunnel,'ANNEX  >',14.966,1.67,1.4,1.84,0.45,-half);
    stencil(this.tunnel,'RANGE  >',12.335,1.67,4.17,1.91,0.45,half);
    stencil(this.tunnel,'<  ANNEX',13.71,1.67,5.565,1.97,0.45,Math.PI);
    stencil(this.tunnel,'<  RANGE',13.57,1.67,0.035,1.97,0.45);
    this.tunnel.visible = this.pitEnd.visible = false;
  }

  update(gate: ReturnType<Airlock['snapshot']>, pit: boolean) {
    this.rangeEnd.visible = !pit || gate.passage;
    this.pitEnd.visible = pit || gate.passage;
    this.tunnel.visible = gate.passage || gate.outer > 0 || gate.inner > 0;
    this.outer.position.y = 2.88 * T.MathUtils.smoothstep(gate.outer,0,1);
    this.inner.position.y = 2.88 * T.MathUtils.smoothstep(gate.inner,0,1);
    this.outer.scale.y = 1 - this.outer.position.y*0.29;
    this.inner.scale.y = 1 - this.inner.position.y*0.29;
  }
}
