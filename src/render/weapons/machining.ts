import * as T from 'three';
import { PALETTE as P, surface } from '../lowPolyFactory';
import type { ScrapKit } from './frames';

export type Point = [number, number, number];
type Corner = [number, number];
type Cut = [radius: number, z: number, color?: number, slot?: number];
export const left: Point = [0, -Math.PI / 2, 0];
export const up: Point = [-Math.PI / 2, 0, 0];
export const { nickel, gunmetal, brass } = P;
const tau = Math.PI * 2;

/**
 * Walk a radial section from muzzle to eye on the outside and return along
 * the bore. A cut's optional finish applies to the strip leading to the next
 * cut. This keeps the rims, recesses and polished edges in one continuous
 * shell without stacking closed cylinders inside one another.
 */
export function turned(k: ScrapKit, at: Point, sides: number, profile: Cut[],
  color: number, rotation?: Point, slot?: number) {
  const radius = Math.max(...profile.map(p => p[0]));
  const ring = Array.from({ length: sides + 1 }, (_, i) => {
    const a = (i % sides) * tau / sides;
    return [Math.cos(a), Math.sin(a)];
  });
  let positions: number[] = [], uvs: number[] = [];
  for (let i = 0; i < profile.length - 1; i++) {
    const [r, z, tint = color, finish = slot] = profile[i];
    const [r1, z1, nextTint = color, nextFinish = slot] = profile[i + 1];
    const face = Math.abs(z1-z) <= Math.abs(r1-r);
    function vertex(j: number, rad: number, depth: number, v: number) {
      const x = rad * ring[j][0], y = rad * ring[j][1];
      positions.push(x, y, depth);
      if (face) uvs.push(0.5 + x / (2*radius), 0.5 + y / (2*radius));
      else uvs.push(j / sides, v);
    }
    for (let j = 0; j < sides; j++) {
      if (r) {
        vertex(j, r, z, 0);
        vertex(j+1, r, z, 0);
        vertex(j, r1, z1, 1);
      }
      if (r1) {
        vertex(j+1, r, z, 0);
        vertex(j+1, r1, z1, 1);
        vertex(j, r1, z1, 1);
      }
    }
    if (i < profile.length-2 && tint === nextTint && finish === nextFinish) continue;
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
    g.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2));
    g.computeVertexNormals();
    k.add(g, tint, ...at, rotation, finish);
    positions = [];
    uvs = [];
  }
}

// Outline is drawn facing the shooter. Rotating it left maps drawing X to
// weapon Z, so a side plate's artwork reads from the muzzle towards the grip.
export function plate(k: ScrapKit, color: number, at: Point, outline: Corner[],
  depth: number, bevel = 0, rotation?: Point, slot?: number) {
  const b = Math.min(depth * 0.4, bevel);
  const path = new T.Shape(outline.map(p => new T.Vector2(...p)));
  const g = new T.ExtrudeGeometry(path, {
    depth: depth - 2*b, bevelEnabled: b > 0, bevelSize: b, bevelThickness: b,
    bevelSegments: k.machined && b >= 2 ? 2 : 1,
  });
  k.add(g.translate(0, 0, b-depth/2), color, ...at, rotation, slot);
}

export function billet(k: ScrapKit, color: number, at: Point,
  w: number, h: number, d: number, clip: number, rotation?: Point, slot?: number) {
  const b = Math.min(clip*0.42, d*0.19, w*0.09, h*0.09, 5);
  const x = w/2-b, y = h/2-b, c = Math.min(x*0.85, y*0.85, clip-b*0.6);
  plate(k, color, at, [
    [-x+c, y], [x-c, y], [x, y-c], [x, -y+c],
    [x-c, -y], [-x+c, -y], [-x, -y+c], [-x, y-c],
  ], d, b, rotation, slot);
}

/** A turned ferrule with a bright, filed lip. Its buried side is open. */
export function ferrule(k: ScrapKit, color: number, at: Point, r: number, length: number,
  sides = k.facets, rotation?: Point, slot?: number) {
  const h = length/2, b = Math.min(0.24*length, 0.12*r);
  turned(k, at, sides, [
    [r-b*2, -h], [r-b, -h], [r, b-h], [r, h-b, nickel, surface.polished],
    [r-b, h], [r-b*2, h],
  ], color, rotation, slot);
}

/** The supplied point sits on the mounting face. The fastener grows along +Z. */
export function screw(k: ScrapKit, at: Point, r: number, rotation?: Point, color: number = gunmetal) {
  const h = r*0.57;
  if (k.detailed) {
    turned(k, at, k.machined ? 20 : 10, [
      [r*1.27, -1], [r*1.27, h*0.22, nickel, surface.polished],
      [r*1.16, h*0.37], [r*0.78, h*0.37],
    ], P.oil, rotation);
  }
  turned(k, at, 6, [
    [r, -0.5], [r, h*0.76, nickel, surface.polished], [r*0.84, h, color, surface.polished],
    [r*0.44, h, P.oil], [r*0.35, h*0.65, P.oil], [0, h*0.65],
  ], color, rotation, surface.steel);
}

export function wire(k: ScrapKit, color: number, points: Point[], radius: number,
  steps: number, sides = 6, slot?: number) {
  const curve = new T.CatmullRomCurve3(points.map(p => new T.Vector3(...p)));
  k.add(new T.TubeGeometry(curve, steps, radius, sides, false), color, 0, 0, 0, undefined, slot);
}

export function spring(k: ScrapKit, color: number, at: Point, radius: number, length: number,
  turns: number, gauge: number, rotation?: Point, stepsPerTurn = k.machined ? 22 : k.detailed ? 16 : 10) {
  const steps = Math.ceil(turns * stepsPerTurn);
  const curve = new T.CatmullRomCurve3(Array.from({ length: steps+1 }, (_, i) => {
    const angle = i * tau * turns / steps;
    return new T.Vector3(radius*Math.cos(angle), radius*Math.sin(angle), length*i/steps);
  }));
  k.add(new T.TubeGeometry(curve, steps, gauge, k.machined && gauge > 4 ? 8 : 5),
    color, ...at, rotation, color === P.pipe ? surface.yellow : surface.polished);
}

/** Staggered weld puddles following a plate seam. */
export function weld(k: ScrapKit, from: Point, to: Point, radius: number, count: number) {
  const delta = new T.Vector3(...to).sub(new T.Vector3(...from));
  const along = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 0, 1), delta.clone().normalize());
  for (let i = 0; i < count; i++) {
    const p = new T.Vector3(...from).addScaledVector(delta, (i+0.5) / count);
    const r = radius*(1 + 0.14*Math.sin(i*5));
    const g = new T.IcosahedronGeometry(r).scale(1, 0.86, delta.length()/(count*radius)*0.78);
    g.rotateX(0.41).rotateZ(i*0.3).applyQuaternion(along);
    k.add(g, i % 3 ? gunmetal : nickel, p.x, p.y, p.z, undefined, surface.polished);
  }
}

/** Closely spaced, skew-cut grip ribs around a spindle. */
export function knurl(k: ScrapKit, at: Point, radius: number, depth: number, n: number,
  rotation?: Point, color: number = gunmetal) {
  const pitch = tau*radius/n;
  for (let i = 0; i < n; i++) {
    const g = new T.BoxGeometry(pitch*0.52, pitch*0.4, depth)
      .rotateY(i % 2 ? 0.11 : -0.11).translate(0, radius, 0).rotateZ(i*tau/n);
    k.add(g, color, ...at, rotation, surface.polished);
  }
}

// Loose cloth, folded back and split at the free end.
export function rag(k: ScrapKit, at: Point, w: number, length: number, rotation: Point) {
  const a = w/2, h = length/2;
  plate(k, P.tape, at, [[-a, h], [a, h], [a*0.9, -h*0.81], [a*0.5, -h],
    [a*0.32, -h*0.51], [0, -h*0.89], [-a*0.38, -h*0.69], [-a*0.62, -h], [-a, -h*0.86]],
  5, 0.6, rotation, surface.cloth);
}

/** Hammered point with a ridge and two separate ground edges. Each station
 * gives its centre, half width and half thickness, ending at the exact tip. */
export function blade(k: ScrapKit, color: number, stations: [Point, number, number][], tip: Point) {
  const shape = [[1,0],[0.78,0.41],[0.13,1],[-0.13,1],[-0.78,0.41],
    [-1,0],[-0.78,-0.41],[-0.13,-1],[0.13,-1],[0.78,-0.41]];
  const faces: number[] = [], grind: number[] = [];
  const rows = stations.map(([[x,y,z],w,h]) => shape.map(([u,v]) => [x+w*u,y+h*v,z]));
  for (let i = 0; i < rows.length; i++) {
    const row = rows[i], next = rows[i+1];
    for (let j = 0; j < row.length; j++) {
      const b = (j + 1) % row.length;
      const dest = j % 5 === 0 || b % 5 === 0 ? grind : faces;
      dest.push(...row[j], ...(next ? next[j] : tip), ...row[b]);
      if (next) dest.push(...row[b], ...next[j], ...next[b]);
    }
  }
  for (const data of [faces, grind]) {
    const shape = new T.BufferGeometry();
    shape.setAttribute('position', new T.Float32BufferAttribute(data, 3));
    shape.computeVertexNormals();
    k.add(shape, data === grind ? nickel : color, 0, 0, 0, undefined,
      data === grind ? surface.polished : color === P.rust ? surface.rust : surface.steel);
  }
}
