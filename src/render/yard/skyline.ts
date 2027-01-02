import * as T from 'three';
import { PALETTE as P } from '../lowPolyFactory';
import { SUN } from '../post/environment';
import { COLOR_ONLY } from '../post/rangeComposer';
import { Steelwork, seeded } from './steelwork';

function tower(far: Steelwork, x: number, z: number, w: number, h: number, color: number) {
  const bays = Math.ceil(h / (w * 0.95));
  for (const sign of [-1,1]) {
    for (const face of [-1,1]) far.box(x+sign*w/2,h/2,z+face*w/2,0.174,h,0.174,color);
    for (let i = 0; i < bays; i++) {
      const y = (i+0.5)*h/bays;
      const a = Math.atan2(w,h/bays);
      const length = Math.hypot(w,h/bays);
      far.box(x,y,z+sign*w/2,0.093,length,0.107,color,0,0,i%2 ? a : -a);
      far.box(x+sign*w/2,y,z,0.115,length,0.105,color,i%2 ? -a : a);
      far.box(x,(i+1)*h/bays,z+sign*w/2,w+0.17,0.103,0.147,color);
    }
  }
  far.box(x,h,z,w+0.68,0.31,w+0.67,color);
}

// A low pump house and two settling tanks between the ragged fence and
// the raised conveyor. All their faces join the existing skyline batch.
function pumpWorks(far: Steelwork) {
  const z = -16.2;
  far.box(-3.64,2.33,z,4.9,4.66,2.62,0x7b6552);
  // Sloping fascia closes the space below the overhanging sheet.
  far.box(-3.64,4.58,z,4.92,0.49,2.634,0x645444,0,0,0.08);
  far.box(-3.64,4.88,z,5.33,0.18,3.04,0x3f3935,0,0,0.08);
  for (let i = 0; i < 6; i++) {
    const x = -5.6+i*0.77;
    far.box(x,4.15,z+1.32,0.64,0.46,0.08,0x322e2a);
    far.box(x,4.15,z+1.37,0.035,0.46,0.04,0x958574);
  }
  for (const [x,h] of [[1.45,5.46],[3.08,4.58]]) {
    far.rod([x,0,z],[x,h,z],0.77,0x7b8182,12);
    far.rod([x,h,z],[x,h+0.27,z],0.8,0x87725b,12,undefined,0.23);
    for (const y of [h-0.86,h-0.05]) far.rod([x,y,z],[x,y+0.09,z],0.81,0x413936,12);
    far.rod([x,h+0.24,z],[x,6.06,z],0.115,0x554339);
  }
  far.rod([1.34,6.06,z],[3.19,6.06,z],0.12,0x554339);

  // A low transfer shed and service walk in front of the pale east works.
  // Keep the roof below the high conveyor and step down towards the tanks.
  far.box(8.74,2.72,z,5.6,5.44,2.38,0x75442e);
  far.box(8.74,5.34,z,5.61,0.54,2.39,0x573e32,0,0,-0.07);
  far.box(8.74,5.68,z,6.02,0.18,2.92,0x393231,0,0,-0.07);
  for (let i = 0; i < 7; i++) {
    const x = 6.19 + i*0.8;
    far.box(x,4.61,z+1.21,0.65,0.61,0.08,0x362c26);
    far.box(x-0.35,4.46,z+1.28,0.083,1.48,0.13,0x986343);
  }
  far.box(5.48,3.98,z+1.04,5.64,0.18,1.48,0x543729);
  far.box(5.48,4.88,z+1.72,5.64,0.06,0.07,0x543729);
  for (let i = 0; i <= 5; i++) {
    far.box(2.7+i*1.11,4.44,z+1.72,0.073,0.9,0.075,0x5e4536);
  }
}

export function skyline(scene: T.Object3D) {
  const sky = new T.SphereGeometry(55, 40, 24);
  const vertices = sky.attributes.position;
  const colors = new Float32Array(vertices.count * 3);
  const horizon = new T.Color(0xffe0b2).multiplyScalar(1.45), zenith = new T.Color(0x83bace);
  for (let i = 0; i < vertices.count; i++) {
    const altitude = T.MathUtils.smoothstep(vertices.getY(i), 3, 48);
    horizon.clone().lerp(zenith, altitude).toArray(colors, i * 3);
  }
  sky.setAttribute('color', new T.BufferAttribute(colors, 3));
  const dome = new T.Mesh(sky, new T.MeshBasicMaterial({ side: T.BackSide, vertexColors: true, fog: false }));
  dome.renderOrder = 3;
  dome.layers.set(COLOR_ONLY);
  scene.add(dome);

  const far = new Steelwork();
  const rand = seeded(299);
  // Staggered ranks of factories, roof lanterns and stacks. Warm fog separates
  // them from the cut scrap silhouettes and the dark, low target backstop.
  for (let i = 0; i < 37; i++) {
    const a = i * Math.PI * 2 / 37;
    const r = 23 + 9*rand();
    const h = 3 + 8.2 * rand();
    const x = r*Math.cos(a), z = -4+r*Math.sin(a);
    const width = 5+rand()*3.5, depth = 4+rand()*1.6;
    const front = z + Math.sign(-4-z)*depth/2;
    far.box(x,h/2,z,width,h,depth,i%2 ? 0x906856 : 0x835b44);
    far.box(x,h,z,width+0.34,0.31,depth+0.47,0x493931);
    if (i%2) {
      far.box(x+0.34,h+0.47,z,2.71,0.86,3.55,0x62564b);
      far.box(x+0.34,h+0.98,z,3.03,0.18,3.89,0x4a4340);
    }
    for (let j = -2; j <= 2; j++) {
      far.box(x+j*width*0.182,h-1.12,front,width*0.14,0.82,0.11,P.oil);
      if (h > 6) far.box(x+(j-0.46)*width*0.182,(h-2)/2,front,0.162,h-2,0.33,0x493c31);
    }
    if (h > 6) {
      far.box(x,h-1.95,front,width+0.13,0.16,0.56,0x574539);
      far.box(x+width*0.29,h-4.4,front,2.63,4.68,0.83,0x624836);
      far.box(x+width*0.29,h-3.02,front,2.81,0.32,1.62,0x302825);
      for (const dx of [-0.85,0.84]) {
        const sx = x+width*0.29+dx;
        far.rod([sx,h-2.12,front+0.29], [sx,h-3,front+0.75],0.045,P.oil,6);
      }
    }
    if (i%3 === 1) {
      const high = h+4.8+rand()*3.92;
      far.rod([x,h-0.1,z],[x,high,z],0.77,0x784939,12,undefined,0.47);
      for (const [off, radius, size] of [[0,0.594,0.35],[-0.58,0.54,0.122],[-2.46,0.71,0.2]]) {
        far.rod([x,high+off,z],[x,high+off+size,z],radius,P.darkSteel,12);
      }
    }
  }
  tower(far,-12.6,-17.4,2.8,13.6,0x57453e);
  tower(far,6.01,-18.9,2.98,14.4,0x60453c);
  tower(far,14.6,-10.1,1.86,9.74,0x886759);
  tower(far,-18.2,8.51,3.12,15.1,0x503e37);
  for (let i = 0; i < 2; i++) {
    const x = i ? -3.41 : -5.82;
    const z = i ? -22.7 : -22;
    const h = i ? 9.6 : 12.41;
    far.rod([x,0,z],[x,h,z],0.89,0x7a4b39,16,undefined,0.58);
    for (let j = 0; j < 2; j++) {
      const y = h-1.14-j*1.64;
      far.rod([x,y,z],[x,y+0.64,z],0.62+j*0.044,0xc4ab8c,16);
    }
    far.rod([x,h-0.42,z],[x,h,z],0.662,0x433c36,16);
  }
  // The conveyor terminates inside the two lattice towers, reaching their
  // corner posts even when the player looks along it from the ramp.
  const landing = (i: number, h: number, side = 0): [number,number,number] =>
    [-12.6+18.61*i/20,h,-17.4-1.5*i/20+side];
  for (const h of [6.65,7.49]) {
    const [x, ,z] = landing(10,h);
    far.box(x,h,z,18.78,0.132,0.724,0x675247,0,Math.atan2(1.5,18.61));
    for (const i of [0,20]) {
      const [cx, ,cz] = landing(i,h);
      far.box(cx,h,cz,3.52,0.19,3.49,0x453831);
    }
  }
  for (let i = 0; i < 20; i++) {
    far.rod(landing(i,i%2 ? 7.49 : 6.65,0.29), landing(i+1,i%2 ? 6.65 : 7.49,0.29),
      0.083,0x82614d,5);
    if (i%3 === 0) far.rod(landing(i,6.65,0.29),landing(i,7.49,0.29),0.071,0x554132,5);
  }
  for (const h of [0,0.48,1.22]) {
    far.cable([[-12.61,12.5-h,-17.38],[-7,9.84-h,-17.94],[2.42,9.21-h,-18.61],[6,12.94-h,-18.89]],
      h===0 ? 0.053 : 0.024, 0x3a302d, 24);
    far.cable([[6.01,11.3-h,-18.92],[8.7,8.96-h,-15.82],[14.61,9.68-h,-10.04]],0.037);
  }
  pumpWorks(far);
  const backdrop = new T.Mesh(far.finishGeometry(),new T.MeshBasicMaterial({ vertexColors: true }));
  backdrop.name = 'industrial-skyline';
  // The distant industrial district sits in its own dust bank. Its haze
  // starts earlier than the yard's, so the playable backstop stays dark.
  backdrop.material.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <fog_fragment>',
      T.ShaderChunk.fog_fragment.replace('fogNear,', '10.6,'));
  };
  // No close-up material sampling past the perimeter. Bake direct light and
  // soft sky fill into the facets, retaining the same directional shadows.
  const { normal, color } = backdrop.geometry.attributes;
  const n = new T.Vector3();
  for (let i = 0; i < normal.count; i++) {
    n.fromBufferAttribute(normal,i);
    const key = Math.max(0,n.dot(SUN));
    const fill = 0.37 + 0.106*n.y;
    color.setXYZ(i, color.getX(i)*(fill+key*1.21),color.getY(i)*(fill+key),color.getZ(i)*(fill+key*0.81));
  }
  backdrop.renderOrder = 2;
  backdrop.layers.set(COLOR_ONLY);
  scene.add(backdrop);
  return backdrop;
}
