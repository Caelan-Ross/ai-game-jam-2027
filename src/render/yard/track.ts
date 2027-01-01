import { PALETTE as P, surface } from '../lowPolyFactory';
import { seeded, type Quality, type Steelwork } from './steelwork';
import type { YardDirt } from './ground';

// A shallow rail section: dark web, oxidised foot, a polished crown, joint
// bars every six sleepers. Break long runs so the grain stays in scale.
export function track(yard: Steelwork, dirt: YardDirt, q: Quality) {
  const yaw = -0.37, sin = Math.sin(yaw), cos = Math.cos(yaw);
  const X = (u: number, v: number) => -2.34 + u*cos + v*sin;
  const Z = (u: number, v: number) => -4 + v*cos - u*sin;
  const box = (u: number, y: number, v: number, w: number, h: number, d: number,
    color: number, slot?: number, angle = 0) =>
    yard.box(X(u,v), y, Z(u,v), w, h, d, color, 0, yaw + angle, 0, slot);
  const rand = seeded(76);
  for (let i = -15; i <= 15; i++) {
    const v = i*0.7;
    const height = 0.021 + rand() * 0.014;
    const shift = 0.15 * (rand() - 0.5);
    const twist = 0.055 * (rand() - 0.5);
    const width = 2.61 - rand()*0.23;
    box(shift, height-0.078, v, width, 0.156, 0.267, P.wood, surface.timber, twist);
    dirt.contact(X(shift,v), Z(shift,v), width*1.4, 0.62, 0.71, yaw + twist);
    for (const s of [-1, 1]) {
      const u = s * 0.84;
      box(u, height+0.01, v, 0.424, 0.024, 0.228, 0x946a4e, surface.girder);
      if (q > 0) {
        box(u, height+0.022, v, 0.275, 0.014, 0.201, P.darkSteel);
        // Split ends on sun-dried ties, a pared edge and long checking cracks.
        const end = shift + s*width/2;
        box(end - s*0.067, height+0.001, v+0.052, 0.177, 0.009, 0.011, 0x342216, surface.plain, twist);
        if (q > 1) {
          box(end - s*0.058, height-0.053, v-0.062, 0.186, 0.108, 0.062, P.wood, surface.timber, 0.06*s);
          box(s*0.39, height+0.001, v-0.053, 0.394, 0.003, 0.008, 0x42291d, surface.plain, twist);
        }
      }
      for (const j of [-1, 1]) {
        const px = u + j * 0.151, pz = v + j * 0.031;
        box(px, height+0.031, pz, 0.051, 0.025, 0.053, P.oldOxide);
        if (q > 0) {
          const x = X(px,pz), z = Z(px,pz);
          yard.rod([x,height+0.037,z], [x,height+0.062,z], 0.036, 0x685449, 6, surface.steel, 0.029);
          if (q === 3) {
            box(px - j*0.028, height+0.061, pz, 0.083, 0.017, 0.046, 0x988073, surface.girder);
            yard.rod([x,height+0.019,z], [x,height+0.029,z], 0.049, P.darkSteel, 10);
          }
        }
      }
      dirt.contact(X(u,v), Z(u,v), 0.45, 1.47, 0.69, yaw);
    }
  }
  for (const s of [-1, 1]) {
    const u = s * 0.84;
    for (let i = -3; i < 3; i++) {
      const v = (i + 0.5)*4.2;
      box(u, 0.059, v, 0.18, 0.027, 4.199, P.oldOxide, surface.girder);
      box(u, 0.099, v, 0.069, 0.071, 4.193, 0x66514a, surface.girder);
      box(u, 0.144, v, 0.124, 0.042, 4.194, 0x967762, surface.girder);
      box(u, 0.166, v, 0.103, 0.006, 4.191, 0xb8b3ae, surface.polished);
      if (q > 1) {
        for (const side of [-1, 1]) {
          box(u + 0.052*side, 0.162, v, 0.012, 0.009, 4.19, 0xb3a193, surface.polished);
          box(u + 0.04*side, 0.096, i*4.2, 0.024, 0.058, 0.624, P.steel, surface.girder);
          for (const off of [-0.22,-0.091,0.091,0.22]) {
            const w = i*4.2 + off;
            yard.rod([X(u,w),0.096,Z(u,w)], [X(u+side*0.072,w),0.096,Z(u+side*0.072,w)],
              0.023, 0x987460, 6);
          }
        }
      }
    }

    // Irregular low ballast banks that rise to bury the broken timber ends.
    const count = [105, 252, 335, 455][q];
    for (let i = 0; i < count; i++) {
      const v = rand()*20.8 - 10.4;
      const drift = Math.sin(v * 1.9 + 1.4*s);
      const offset = s * (1.19 + drift*0.12 + (rand()-0.29) * (0.71 + drift*0.38));
      const r = 0.024 + rand() ** 2 * (0.074 + drift*0.023);
      dirt.stone(X(offset,v), Z(offset,v), r, 0.4 + rand()*0.21);
    }
    const density = [3, 7, 12, 18][q];
    for (let i = 0; i < density; i++) {
      const v = -9.7 + 19.2 * rand(), edge = (1.45 + rand()*0.46)*s;
      dirt.grass(X(edge,v), Z(edge,v), 0.105 + rand()*0.19, 5 + (i%8));
    }
  }

  for (let i = 0; i < [70, 142, 218, 327][q]; i++) {
    const v = rand()*19 - 9.8, u = rand()*1.41 - 0.7;
    if (Math.abs(v - Math.round(v/0.7)*0.7) < 0.14) continue;
    dirt.stone(X(u,v), Z(u,v), 0.019 + rand() ** 2 * 0.065);
  }
}
