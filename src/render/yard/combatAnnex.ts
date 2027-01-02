import * as T from 'three';
import type { Box } from '../../sim/movement/movementSim';
import { ANNEX_RAIL, ANNEX_VISE, CATWALK, CATWALK_RAMP, CONSOLE, COVER, PIT, PIT_WALLS } from '../../sim/range/annexGeometry';
import { PALETTE as P, createGroundMaterial, createTreadMaterial, surface } from '../lowPolyFactory';
import { stencil } from './annexSigns';
import { YardDirt } from './ground';
import { Steelwork, seeded, type Point } from './steelwork';

const girder = surface.girder, soot = 0x423c37, mud = 0x785647, zinc = 0xa79c89;
const mid = (b: Box, k: 'x' | 'z') => (b.min[k] + b.max[k])/2;
const span = (b: Box, k: 'x' | 'z') => b.max[k] - b.min[k];
const half = Math.PI/2;

function spur(yard: Steelwork, dirt: YardDirt) {
  const rand = seeded(1893);
  const yaw = -0.237, c = Math.cos(yaw), s = Math.sin(yaw);
  const x = (u: number, v: number) => 31.1 + u*c + v*s;
  const z = (u: number, v: number) => -6 + v*c - u*s;
  const box = (u: number,y: number,v: number,w: number,h: number,d: number,tint: number, twist = 0) =>
    yard.box(x(u,v),y,z(u,v),w,h,d,tint,0,yaw+twist,0,girder);
  for (let i = -17; i <= 17; i++) {
    const v = i*0.70, dx = (rand()-0.5)*0.17, twist = (rand()-0.5)*0.077;
    yard.box(x(dx,v),-0.031,z(dx,v),2.62-rand()*0.21,0.092,0.258,P.wood,0,yaw+twist);
    dirt.contact(x(0,v),z(0,v),3.58,0.75,0.81,yaw+twist);
    for (const side of [-1,1]) {
      const u = side*0.811;
      box(u,0.021,v,0.395,0.018,0.221,mud);
      for (const j of [-1,1]) {
        const px = x(u+j*0.139,v), pz = z(u+j*0.139,v);
        yard.rod([px,0.021,pz],[px,0.061,pz],0.033,soot,6);
        box(u+j*0.123,0.063,v,0.081,0.016,0.035,zinc);
      }
      if (!(i%6)) box(u+side*0.058,0.06,v,0.026,0.048,0.54,zinc);
      for (let j = 0; j < 22; j++) {
        const du = side*rand()*1.52, dv = v+0.155+rand()*0.368;
        if (Math.abs(du-u) > 0.074) dirt.stone(x(du,dv),z(du,dv),0.023+rand()**2*0.093);
      }
    }
  }
  // A mostly buried spur. Low crowns keep loose rounds and tags above the steel.
  for (const u of [-0.811,0.811]) {
    for (let i=-3; i<3; i++) {
      const v = (i+0.5)*4.12;
      box(u,0.042,v,0.157,0.018,4.118,mud);
      box(u,0.06,v,0.065,0.042,4.116,soot);
      box(u,0.088,v,0.117,0.027,4.115,0x87664f);
      yard.box(x(u,v),0.104,z(u,v),0.098,0.006,4.116,P.nickel,0,yaw);
    }
  }
}

function enclosure(yard: Steelwork, dirt: YardDirt) {
  const rand = seeded(515);
  for (const b of PIT_WALLS) {
    const end = b.id === 'north' || b.id === 'south';
    const yaw = end ? (b.id === 'north' ? 0 : Math.PI) : b.id === 'east' ? -half : half;
    const c = Math.cos(yaw), s = Math.sin(yaw);
    const length = span(b,end ? 'x' : 'z');
    const count = Math.ceil(length/2.18), step = length/count;
    const X = (u: number,d: number) => mid(b,'x') + c*u + s*d;
    const Z = (u: number,d: number) => mid(b,'z') - s*u + c*d;
    const panel = (u: number,v: number,d: number,w: number,h: number,t: number,tint: number,angle = 0) =>
      yard.box(X(u,d),v,Z(u,d),w,h,t,tint,0,yaw,angle,girder);
    for (let i=0; i<count; i++) {
      const u = (i+0.5)*step-length/2;
      const h = (b.id === 'north' && u > 6 ? 4.42 : 3.55) + 1.22*rand();
      const tint = [0x82705e,0x9a8872,0x88949b,0xae9375,0xb89779,0x766757][Math.floor(rand()*6)];
      panel(u,h*0.47,0,step+0.028,h*0.94,0.13,soot);
      yard.sheet(X(u,0.111),h*0.5,Z(u,0.111),step+0.038,h,tint,yaw,0,0,surface.sheet,0.29,0.258);
      panel(u,0.32,0.086,step,0.64,0.24,0x756558);
      panel(u,0.65,0.141,step+0.007,0.057,0.133,zinc);
      panel(u-step/2,h/2+0.06,0.166,0.131,h+0.12,0.147,0x614b40);
      for (const y of [0.21,2.78,h-0.114]) {
        if (y > 0.3) panel(u,y,0.153,step,0.097,0.058,0x726154);
        yard.rivet(X(u-step/2,0.235),y,Z(u-step/2,0.235),0.036,2,yaw);
      }
      if (step < 1) continue;
      if (i%3 === 1) {
        panel(u-0.21,1.61,0.195,1.15,1.51,0.061,0x765347,0.11);
        panel(u+0.14,1.76,0.241,1.61,0.23,0.06,0x473a35,-0.35);
      }
      if ((i === 2 || i === 8) && b.id !== 'north') {
        yard.sheet(X(u,0.303),1.87,Z(u,0.303),3.39,2.34,i===2 ? 0x948477 : 0xb7ac97,
          yaw,-0.016,0,i===2 ? surface.graffiti : surface.graffitiAlt,0.071);
      }
      dirt.contact(X(u,0.26),Z(u,0.26),4.66,1.82,0.65,yaw);
      dirt.grass(X(u,0.41),Z(u,0.41),0.19+rand()*0.31);
      for (let j=0;j<13;j++) {
        const du = u+rand()-0.5, d = 0.24 + rand()**2*1.26;
        dirt.stone(X(du,d),Z(du,d),0.019+rand()*0.106);
      }
    }
  }
}

export function buildFreightCover(yard: Steelwork, dirt: Pick<YardDirt,'contact'>, b: Box, index: number) {
  const x = mid(b,'x'), z = mid(b,'z'), h = b.max.y;
  const high = h > 2, yaw = high ? half : 0, c = Math.cos(yaw), s = Math.sin(yaw);
  const w = span(b,high ? 'z' : 'x'), d = span(b,high ? 'x' : 'z');
  const X = (u: number,v: number) => x + c*u + s*v;
  const Z = (u: number,v: number) => z - s*u + c*v;
  const box = (u: number,y: number,v: number,width: number,height: number,depth: number,
    color: number,roll = 0,slot: number = girder) =>
    yard.box(X(u,v),y,Z(u,v),width,height,depth,color,0,yaw,roll,slot);
  const hue = [0x735140,0x567079,0x81503d,0x58595c,0x9b7f5d,0x606d68][index];
  box(0,h*0.5,0,w-0.074,h-0.103,d-0.108,hue);
  box(0,0.077,0,w,0.124,d,soot);
  // Seat the lid on a recessed channel. Leave a 7 mm seam at either
  // end so the corner straps never share a top face with the zinc.
  box(0,h-0.078,0,w,0.092,d,soot);
  box(0,h-0.018,0,w-0.46,0.036,d-0.024,zinc);
  for (const side of [-1,1]) {
    const face = side*d/2, turn = yaw + (side === 1 ? 0 : Math.PI);
    const bays = Math.ceil(w / 1.67);
    if (high) {
      yard.sheet(X(0,face*0.936),h/2,Z(0,face*0.936),w-0.061,h-0.223,hue,turn,0,0,surface.sheet,0.05);
      box(0,h*0.47,face,w-0.065,0.126,0.023,0x665345);
      for (let i=0;i<bays;i++) {
        const u = w*((i+0.5)/bays-0.5);
        const len = Math.hypot(w/bays-0.08,h*0.52-0.08);
        box(u,h*0.73,face,len,0.1,0.056,0x513831,(i%2 ? -1:1)*Math.atan2(h*0.52-0.08,w/bays-0.08));
      }
    } else {
      for (let i=0;i<bays;i++) {
        const u = w*((i+0.5)/bays-0.5);
        for (let j=0;j<4;j++) {
          const wood = index === 0 || index === 4;
          box(u,0.138+(j+0.5)*(h-0.27)/4,face*0.924,w/bays-0.067,(h-0.29)/4,0.045,
            wood ? P.wood : hue,0,wood ? surface.timber : girder);
        }
        box(u,h-0.223,face,0.29,0.114,0.071,P.darkSteel);
        box(u,h-0.211,face+side*0.042,0.156,0.023,0.039,P.nickel);
      }
    }
    for (let i=0;i<=bays;i++) {
      const u = (w-0.109)*(i/bays-0.5);
      box(u,h/2,face,high ? 0.137 : 0.09,h-0.13,0.067,high ? 0x624234 : 0x83766b);
      for (const v of [0.18,h-0.168]) yard.rivet(X(u,face+side*0.034),v,Z(u,face+side*0.034),0.029,2,turn);
    }
    const u = side*(w/2-0.021);
    for (let i=0; i<4; i++) {
      const strip = (h-0.271)/4;
      box(u,0.135+(i+0.5)*strip,0,0.042,strip-0.016,d-0.135,hue);
    }
    box(u,h*0.54,0,0.064,h*0.72,0.121,soot);
    const end = side*(w/2-0.114);
    box(end,h-0.024,0,0.208,0.032,d-0.322,0x746359);
    for (const v of [-1,1]) {
      const edge = v*(d/2-0.081);
      box(end,h-0.064,edge,0.218,0.108,0.134,0x987052);
      const bx = X(end,edge), bz = Z(end,edge);
      yard.rod([bx,h-0.012,bz],[bx,h,bz],0.03,P.nickel,6);
    }
    if (high) {
      // The broken boxcar still sits on two half-visible bogies and axle ends.
      for (const du of [-1,1]) {
        const pu = du*(w/2-0.49);
        for (const [r,off,color] of [[0.31,0.04,soot],[0.23,0.065,0x65503d],[0.086,0.079,zinc]]) {
          const p = face+side*off;
          const hub = face+side*(off-0.04);
          yard.rod([X(pu,hub),0.29,Z(pu,hub)],[X(pu,p),0.29,Z(pu,p)],r,color,12);
        }
      }
    }
  }
  dirt.contact(x,z,w*1.62,d*2.21,0.85,yaw);
  for (const v of [-1,1]) dirt.contact(x+s*d*v*0.52,z+c*d*v*0.52,w*1.45,0.68,0.78,yaw);
}

function bridge(yard: Steelwork, root: T.Group) {
  const h = 5.37, z = -9.46;
  // A travelling crane across the fire lanes frames the masks against pale tin.
  for (let i = -6; i <= 6; i++) {
    const x = 32 + i*2.16;
    yard.box(x,h,z,2.155,0.704,0.203,i%2 ? 0x695c51 : 0x877968,0,0,0,girder);
    yard.box(x-1.07,h,z,0.093,0.75,0.41,0x6c635b,0,0,0,girder);
    for (const side of [-1,1]) {
      yard.box(x,h+side*0.369,z,2.16,0.077,0.58,0x66564c,0,0,0,girder);
      for (const dx of [-0.93,0.93]) yard.rivet(x+dx,h+side*0.22,z+0.11,0.045,2);
    }
  }
  for (const s of [-1,1]) {
    const x = 32+s*13.89;
    yard.box(x,h/2,z,0.312,h,0.64,soot,0,0,0,girder);
    yard.box(x-s*1.24,4.12,z,0.243,3.1,0.31,0x574637,0,0,-s*0.89,girder);
    yard.cable([[x,5.1,z+0.32],[x-s*2.2,4.15,z-0.42],[x-s*4.83,4.27,z-0.21],[x-s*6.32,5.07,z]],
      0.033,0x37291e);
    for (const y of [5.78,6.44]) yard.box(x-s*6.95,y,z-0.16,13.91,0.054,0.07,0x544237);
    for (let i=0;i<7;i++) yard.box(x-s*i*2.13,6.1,z-0.16,0.064,0.76,0.063,0x776956);
  }
  const crane = 25.75;
  yard.box(crane,4.94,z+0.07,1.37,0.71,0.79,0x764f3c,0,0,0,girder);
  yard.rod([crane-0.48,4.69,z],[crane+0.48,4.69,z],0.287,P.steel,12);
  for (const s of [-1,1]) yard.rod([crane+s*0.153,4.59,z],[crane+s*0.097,3.52,z],0.035,P.darkSteel);
  yard.rod([crane,3.54,z-0.126],[crane,3.54,z+0.125],0.181,0x997148,8);
  yard.cable([[crane,3.48,z],[crane,3.24,z],[crane-0.123,3.07,z],[crane+0.04,2.97,z],
    [crane+0.167,3.16,z]],0.061,0x634c3b,9,8);
  stencil(root,'SPUR   09',35.22,h,z+0.229,3.36,0.62);
  yard.box(35.22,h,z+0.163,3.49,0.669,0.124,P.darkSteel);
}

function perch(yard: Steelwork, root: T.Group) {
  const height = CATWALK.max.y;
  const rise = span(CATWALK_RAMP,'z');
  const slope = Math.atan2(height,rise);
  const rampLength = Math.hypot(height,rise);
  const deck = createTreadMaterial();
  for (const b of [CATWALK,CATWALK_RAMP]) {
    const x = mid(b,'x'), z = mid(b,'z'), w = span(b,'x'), isRamp = b === CATWALK_RAMP;
    const length = isRamp ? rampLength : span(b,'z'), y = isRamp ? height/2 : height;
    const mat = new T.PlaneGeometry(w,length);
    const uv = mat.attributes.uv;
    for (let i=0; i<uv.count; i++) uv.setXY(i,uv.getX(i)*w,uv.getY(i)*length);
    const grid = new T.Mesh(mat,deck);
    grid.position.set(x,y+0.005,z);
    grid.rotation.x = (isRamp ? slope : 0)-half;
    grid.receiveShadow = true;
    root.add(grid);
    if (isRamp) {
      const wedge = new T.Shape([new T.Vector2(0,0),new T.Vector2(0,height),new T.Vector2(rise,0)]);
      yard.add(new T.ExtrudeGeometry(wedge,{ depth:w, bevelEnabled:false }).rotateY(-half)
        .translate(b.max.x,0,b.min.z),0x6d5a47,girder);
      for (let i=1; i<15; i++) {
        const t = i/15;
        yard.box(x,height*(1-t)+0.011,b.min.z+rise*t,w-0.25,0.021,0.067,0x493e33,slope);
      }
    } else {
      yard.box(x,y/2-0.018,z,w,y-0.036,length,0x6c5541,0,0,0,girder);
      for (let i=0;i<5;i++) {
        const px = b.min.x+0.61+i*1.09;
        yard.box(px,1.07,b.max.z+0.016,0.936,1.68,0.069,soot);
        yard.sheet(px,1.07,b.max.z+0.078,0.871,1.61,0x8f877b);
        yard.box(px+0.525,1.15,b.max.z+0.116,0.116,2.24,0.17,0x675749);
        yard.rivet(px+0.525,1.97,b.max.z+0.203,0.059,3);
      }
      yard.box(x,y-0.087,z,w+0.1,0.172,length+0.09,0x4f443b,0,0,0,girder);
      yard.box(x,y+0.41,b.min.z,5.53,0.081,0.083,P.steel);
      yard.box(x,y+0.91,b.min.z,5.59,0.089,0.082,0xad8863);
      for (let i=0; i<=5; i++) yard.box(b.min.x+i*w/5,y+0.45,b.min.z,0.092,0.96,0.095,P.darkSteel);
    }
    for (const s of [-1,1]) {
      yard.box(x+s*(w/2-0.051),y+0.008,z,0.103,0.02,length,0xb38b4f,isRamp ? slope : 0,0,0,girder);
    }
  }
  // Mount the enamel sign on the outside of the catwalk posts.
  const signZ = CATWALK.max.z+0.225;
  yard.box(41.1,1.18,signZ,2.326,0.592,0.064,P.darkSteel,0,0,0,girder);
  stencil(root,'HIGH LINE',41.1,1.18,signZ+0.036,2.25,0.53);
}

function stations(yard: Steelwork, root: T.Group, dirt: YardDirt) {
  const vx = mid(ANNEX_VISE,'x'), vz = mid(ANNEX_VISE,'z');
  const cx = mid(CONSOLE,'x'), cz = mid(CONSOLE,'z');
  const jaw = P.carryJaws;
  // Racked screw, brass spindle, opposed pads. The same cut-out hangs above it.
  for (const side of [-1,1]) {
    for (const foot of [-1,1]) {
      const x = vx + side*0.629, z = vz + foot*0.296;
      yard.box(x,0.454,z,0.113,0.872,0.154,P.darkSteel);
      yard.box(x,0.054,z,0.272,0.108,0.26,zinc,0,0,0,girder);
      yard.rivet(x,0.78,z+foot*0.085,0.028,3,foot === 1 ? 0 : Math.PI);
    }
    yard.box(vx+side*0.24,1.19,vz,0.184,0.364,0.292,0x6695a0,0,0,0,girder);
    yard.box(vx+side*0.198,1.38,vz,0.246,0.092,0.371,0x718b93,0,0,0,girder);
    yard.box(vx+side*0.09,1.384,vz,0.048,0.085,0.39,P.wornEdge);
    yard.rivet(vx+side*0.23,1.19,vz-0.15,0.047,3,Math.PI);
    yard.box(vx+side*0.652,1.96,vz+0.303,0.076,2.2,0.077,P.steel);
    for (let i=0;i<7;i++) {
      const loop = new T.TorusGeometry(0.039,0.009,4,8).rotateY(i%2 ? half : 0);
      yard.add(loop.translate(vx+side*0.432,2.974-i*0.053,vz+0.146),P.nickel);
    }
    yard.box(vx+side*0.348,2.313,vz+0.139,0.174,0.492,0.127,jaw);
    yard.box(vx+side*0.293,2.561,vz+0.139,0.293,0.128,0.149,jaw);
    yard.rivet(vx+side*0.348,2.159,vz+0.054,0.056,3,Math.PI);
  }
  yard.box(vx,3.062,vz+0.222,1.49,0.117,0.263,soot);
  yard.box(vx,2.156,vz+0.138,0.855,0.162,0.144,jaw);
  yard.box(vx,0.842,vz,1.588,0.13,0.89,0x573f32,0,0,0,girder);
  yard.box(vx,0.934,vz,1.6,0.051,0.9,P.wood);
  yard.box(vx,1.01,vz,0.852,0.123,0.482,P.steel);
  yard.rod([vx-0.403,1.13,vz],[vx+0.498,1.13,vz],0.063,P.nickel,12);
  yard.rod([vx+0.48,0.991,vz-0.16],[vx+0.48,1.339,vz+0.243],0.021,P.wornEdge);
  for (let i=0; i<9; i++) yard.rod([vx-0.124+i*0.028,1.13,vz],[vx-0.109+i*0.028,1.13,vz],0.076,soot);
  stencil(root,'VISE',vx,0.794,vz-0.458,0.74,0.21,Math.PI,'#b8ebe6');
  for (const yaw of [0,Math.PI]) {
    const facing = Math.cos(yaw);
    yard.box(cx,0.596,cz+facing*0.427,1.152,0.857,0.065,P.darkSteel);
    for (let i=0; i<6; i++) yard.box(cx,0.29+i*0.086,cz+facing*0.485,0.901,0.043,0.084,0x715444,0,0,0,girder);
    stencil(root,'DEPLOY',cx,1.72,cz+facing*0.157,1.23,0.382,yaw,'#fff0c6');
    for (const dx of [-0.51,0.51]) {
      yard.rivet(cx+dx,0.937,cz+facing*0.461,0.043,3,yaw);
      yard.rod([cx+dx,1.331,cz+facing*0.284],[cx+dx,1.423,cz+facing*0.284],0.068,P.nickel,8);
    }
  }
  yard.box(cx,0.6,cz,1.358,1.17,0.774,0x546261,0,0,0,girder);
  yard.box(cx,0.073,cz,1.405,0.148,0.904,P.oldOxide);
  yard.box(cx,1.231,cz,1.407,0.151,0.905,P.darkSteel);
  yard.box(cx,1.728,cz,1.346,0.517,0.302,0x4d4842,0,0,0,girder);
  for (const dx of [-0.469,0.469]) yard.box(cx+dx,1.38,cz,0.12,0.533,0.131,P.steel);
  for (let i=0;i<9;i++) {
    const x = cx+(i-4)*0.101;
    yard.rod([x,1.308,cz-0.274],[x,1.355,cz-0.274],0.043,0xa6916a,8);
    yard.rod([x,1.355,cz-0.274],[x,1.38,cz-0.274],0.034,i%3 ? 0x483728 : P.wornEdge,8);
  }
  for (const b of [ANNEX_VISE,CONSOLE]) dirt.contact(mid(b,'x'),mid(b,'z'),2.88,1.93,0.92);

  const x = mid(ANNEX_RAIL,'x'), z = mid(ANNEX_RAIL,'z'), w = span(ANNEX_RAIL,'x');
  yard.box(x,0.522,z,w,1.044,0.191,P.darkSteel);
  for (const s of [-1,1]) for (let i=-4;i<=4;i++) {
    yard.box(x+i*0.215,0.86,z+s*0.1,0.113,0.221,0.01,0xc79e59,0,0,-0.47,girder);
  }
  yard.box(x,1.03,z,w+0.024,0.04,0.222,P.wornEdge);
  dirt.contact(x,z,w*1.37,1.08,0.8);
}

function switchHouse(yard: Steelwork, root: T.Group) {
  // The far siding is shuttered. A pale, unbroken band behind the centre
  // keeps sightlines and dark helmet crowns readable through the crossfire.
  const x = 33.4;
  yard.box(x,2.28,-17.98,7.88,4.56,0.22,0x483831,0,0,0,girder);
  yard.sheet(x,2.27,-17.801,7.39,4.45,0xab9275,0,0,0,surface.sheet,0.084,0.359);
  for (const s of [-1,1]) {
    yard.box(x+s*3.837,2.42,-17.79,0.297,4.84,0.31,soot,0,0,0,girder);
    for (const h of [0.257,3.41,4.36]) {
      yard.box(x+s*1.869,h,-17.737,3.71,0.161,0.121,0x53453b,0,0,0,girder);
      for (let j=0; j<5; j++) yard.rivet(x+s*(0.29+j*0.81),h,-17.667,0.045,2);
    }
    yard.box(x+s*0.075,1.76,-17.735,0.106,3.31,0.133,0x564536);
  }
  yard.box(x,4.63,-17.719,8.35,0.16,1.236,0x544239,-0.079,0,0,girder);
  yard.box(x,3.896,-17.617,4.98,0.83,0.091,P.darkSteel);
  stencil(root,'PROVING PIT',x,3.896,-17.562,4.873,0.754);
  const pipe = (a: Point,b: Point,r: number) => yard.rod(a,b,r,0x735343,12,girder);
  for (const s of [-1,1]) {
    const px = s === 1 ? 44.17 : 20.9;
    pipe([px,0,-19.5],[px,6.9,-19.5],0.76);
    pipe([px,6.88,-19.5],[px,7.69,-19.5],0.46);
    for (const y of [4.83,6.76]) yard.rod([px,y,-19.5],[px,y+0.19,-19.5],0.839,P.darkSteel,12);
    pipe([px,7.61,-19.5],[px-s*3.19,7.61,-19.5],0.194);
    pipe([px-s*3.19,7.61,-19.5],[px-s*3.19,4.16,-19.5],0.194);
    yard.cable([[px,6.65,-19.49],[px-s*3.14,5.19,-17.2],[px-s*4.53,5.16,-12.4],[px-s*4.4,5.89,-9.53]],0.034);
  }
}

export function buildCombatAnnex() {
  const root = new T.Group();
  root.name = 'combat-annex';
  const ground = new T.Mesh(new T.PlaneGeometry(PIT.right-PIT.left,PIT.back-PIT.front),createGroundMaterial());
  ground.rotation.x = -half;
  ground.position.set((PIT.left+PIT.right)/2,0,(PIT.front+PIT.back)/2);
  ground.receiveShadow = true;
  ground.renderOrder = 1;
  root.add(ground);
  const yard = new Steelwork(), dirt = new YardDirt(PIT);
  const rand = seeded(64);
  for (let i=0;i<511;i++) {
    const x = PIT.left+rand()*28, z = PIT.front+rand()*24;
    dirt.contact(x,z,0.36+rand()*2.4,0.17+rand()*0.51,0.067+rand()*0.137,rand()*0.87-0.43);
    if (i%4 === 1) dirt.stone(x,z,0.036+0.022*rand());
  }
  for (const track of [21.04,37.43]) {
    for (let i=0; i<110; i++) {
      const z = i*0.16-13.8, x = track - 0.23*z + 0.4*Math.sin(0.42*z);
      for (const side of [-1,1]) dirt.contact(x+side*0.76,z,0.58,0.37,0.139,-0.27);
    }
  }
  enclosure(yard,dirt);
  switchHouse(yard,root);
  bridge(yard,root);
  yard.build(root,true,'annex-enclosure');
  spur(yard,dirt);
  yard.build(root,true,'spur-track');
  COVER.forEach((b,i) => buildFreightCover(yard,dirt,b,i));
  perch(yard,root);
  stations(yard,root,dirt);
  yard.build(root,true,'annex-hardware');
  dirt.finish(root,3);
  return root;
}
