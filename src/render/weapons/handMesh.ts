import { BufferGeometry, Float32BufferAttribute, Vector3 } from 'three';
import type { ScrapKit } from './frames';

// Hand coordinates are in the kit's millimetres. Author either grip right-handed,
// then reflect positions AND winding together for the support hand.
export type Finish = readonly [tint: number, slot: number];
type Panel = [row: number, left: number, right: number, lift: number, finish: Finish];
export type Span = [center: Vector3, outside: Vector3, across: Vector3, finish: Finish];
export const v = (x: number, y: number, z: number) => new Vector3(x, y, z);
export const unit = (a: Vector3, b: Vector3) => new Vector3().crossVectors(a, b).normalize();
const turn = 2 * Math.PI;
const bevel = (n: number, power: number) => Math.sign(n) * Math.abs(n) ** power;

// A skin of adjacent rings, also used as a surface for fitted overlays. Sample
// the actual facets so small seams stay on the surface at every tessellation.
export class Skin {
  constructor(private rows: Vector3[][], private centers: Vector3[]) {}

  at(index: number, radians: number, lift = 0) {
    const count = this.rows[0].length;
    const u = ((radians / turn) % 1 + 1) % 1 * count;
    const j = Math.floor(u), i = Math.min(Math.floor(index), this.rows.length - 2);
    const sample = (r: number) => this.rows[r][j].clone().lerp(this.rows[r][(j+1) % count], u-j);
    const p = sample(i).lerp(sample(i+1), index-i);
    const center = this.centers[i].clone().lerp(this.centers[i+1], index-i);
    return p.addScaledVector(p.clone().sub(center).normalize(), lift);
  }
}

export class HandMesh {
  private readonly batches = new Map<Finish, { xyz: number[]; uv: number[] }>();
  readonly fine: boolean;
  readonly rich: boolean;

  constructor(private kit: ScrapKit, private side: number, private scale = 1) {
    this.fine = kit.tier === '10x';
    this.rich = kit.detailed;
  }

  level(low: number, mid: number, high: number) {
    return this.fine ? high : this.rich ? mid : this.kit.enhanced ? low : Math.max(4, low - 2);
  }

  private triangle(finish: Finish, a: Vector3, b: Vector3, c: Vector3,
    u: number, w: number, s: number, t: number, x: number, y: number) {
    let batch = this.batches.get(finish);
    if (!batch) this.batches.set(finish, batch = { xyz: [], uv: [] });
    if (this.side < 0) {
      batch.xyz.push(-a.x,a.y,a.z, -c.x,c.y,c.z, -b.x,b.y,b.z);
      batch.uv.push(u,w, x,y, s,t);
    } else {
      batch.xyz.push(a.x,a.y,a.z, b.x,b.y,b.z, c.x,c.y,c.z);
      batch.uv.push(u,w, s,t, x,y);
    }
  }

  private strip(a: Vector3[], b: Vector3[], finish: Finish, count: number, row: number, last: number) {
    const y = (row-1)/last, t = row/last;
    for (let j = 0; j < count; j++) {
      const k = (j+1) % a.length, u = j/count, s = (j+1)/count;
      this.triangle(finish, a[j], a[k], b[j], u,y, s,y, u,t);
      this.triangle(finish, b[j], a[k], b[k], u,t, s,y, s,t);
    }
  }

  // Each span colors the strip that leads into it. Recesses, glove hems and
  // fingers consequently share edges without overlapping shells or end discs.
  loft(spans: Span[], count: number, power = 1,
    tailor?: (p: Vector3, angle: number, row: number) => void) {
    const rows = spans.map(([center, outside, across], row) =>
      Array.from({ length: count }, (_, j) => {
        const a = turn * j / count;
        const p = center.clone().addScaledVector(outside, bevel(Math.cos(a), power))
          .addScaledVector(across, bevel(Math.sin(a), power));
        tailor?.(p, a, row);
        return p;
      }));
    const end = rows.length - 1;
    for (let i = 1; i <= end; i++) {
      this.strip(rows[i-1], rows[i], spans[i][3], count, i, end);
    }
    for (const i of [0, end]) {
      const [center,,,finish] = spans[i];
      for (let j = 0; j < count; j++) {
        const k = (j+1) % count, a = i ? j : k, b = i ? k : j;
        this.triangle(finish, center, rows[i][a], rows[i][b], 0.5,0.5,
          0.5+0.5*Math.cos(turn*a/count), 0.5+0.5*Math.sin(turn*a/count),
          0.5+0.5*Math.cos(turn*b/count), 0.5+0.5*Math.sin(turn*b/count));
      }
    }
    return new Skin(rows, spans.map(s => s[0]));
  }

  // A cut edge laid directly on another loft. Rows specify longitudinal
  // position, angle interval and height above the underlying facets.
  patch(skin: Skin, rows: Panel[], count: number) {
    const strips = rows.map(([row, left, right, lift]) =>
      Array.from({ length: count+1 }, (_, j) => skin.at(row, left+(right-left)*j/count, lift)));
    for (let i = 1; i < strips.length; i++) {
      this.strip(strips[i-1], strips[i], rows[i][4], count, i, strips.length-1);
    }
  }

  // Domed patch / stamped plate with a contrasting lip. One axis follows the
  // local direction of the bone or strap, the other crosses it.
  pad(center: Vector3, normal: Vector3, along: Vector3, length: number, width: number,
    height: number, rim: Finish, face: Finish, sides: number, power = 0.55) {
    const n = normal.clone().normalize(), w = unit(n, along), l = unit(w, n);
    const ring = (z: number, scale: number, color: Finish): Span =>
      [center.clone().addScaledVector(n, z), l.clone().multiplyScalar(length*scale),
        w.clone().multiplyScalar(width*scale), color];
    this.loft([ring(-height, 1, rim), ring(height*0.48, 1, rim), ring(height, 0.77, face)], sides, power);
  }

  // Raised, tapered strokes for tension folds, nicks, thread and hardware.
  stroke(color: Finish, a: Vector3, b: Vector3, radius: number, end = radius, sides = 4) {
    const axis = b.clone().sub(a).normalize();
    const x = unit(axis, Math.abs(axis.y) > 0.9 ? v(1,0,0) : v(0,1,0));
    const y = unit(axis, x);
    this.loft([[a, x.clone().multiplyScalar(radius), y.clone().multiplyScalar(radius), color],
      [b, x.multiplyScalar(end), y.multiplyScalar(end), color]], sides);
  }

  finish() {
    for (const [[tint, slot], { xyz, uv }] of this.batches) {
      const g = new BufferGeometry();
      g.setAttribute('position', new Float32BufferAttribute(xyz, 3));
      g.setAttribute('uv', new Float32BufferAttribute(uv, 2));
      g.computeVertexNormals();
      if (this.scale !== 1) g.scale(this.scale, this.scale, this.scale);
      this.kit.add(g, tint, 0, 0, 0, undefined, slot);
    }
    return this.kit.root;
  }
}
