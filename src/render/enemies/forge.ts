import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { PALETTE as P, surface } from '../lowPolyFactory';
import { Steelwork, type Point } from '../yard/steelwork';

export const joints = [
  'pelvis', 'chest', 'neck', 'head', 'glass', 'weak', 'pin', 'guard', 'link',
  'thighL', 'thighR', 'shinL', 'shinR', 'bootL', 'bootR',
  'armL', 'armR', 'cuffL', 'cuffR', 'handL', 'handR',
  'weapon', 'action', 'lever', 'spade', 'feed', 'hose', 'barb', 'seam', 'scale', 'char',
] as const;
export type Joint = typeof joints[number];
export type Bones = Record<Joint, T.Bone>;
export const sides = [-1, 1] as const;

// Like the gun drawings, these press patterns use mm. Each row is a horizontal
// octagon: height, full width, full depth, fore/aft and lateral eccentricity.
type Course = [number, number, number, number?, number?];
const zero: Point = [0, 0, 0];

export class Press extends Steelwork {
  constructor(readonly near: boolean) { super(); }

  override add(shape: T.BufferGeometry, color: number, slot?: number) {
    // Rolled hose stays smooth. Turned castings need real normal breaks for ink.
    if (shape instanceof T.CylinderGeometry) {
      const g = shape.toNonIndexed();
      shape.dispose();
      g.computeVertexNormals();
      shape = g;
    }
    super.add(shape, color, slot ?? (color === P.flame ? surface.steel : undefined));
  }

  shell(color: number, rows: Course[], cut = 0.24, at: Point = zero, turn: Point = zero, slot?: number) {
    const v: number[] = [], indices: number[] = [];
    for (const [y, w, d, z = 0, x = 0] of rows) {
      const a = w/2, b = d/2, u = w*cut, t = d*cut;
      const i = v.length / 3;
      v.push(x-a+u,y,z+b, x+a-u,y,z+b, x+a,y,z+b-t, x+a,y,z-b+t,
        x+a-u,y,z-b, x-a+u,y,z-b, x-a,y,z-b+t, x-a,y,z+b-t);
      if (i > 0) for (let j = 0; j < 8; j++) {
        const l = i+j, r = i+(j+1)%8;
        indices.push(l-8,r-8,r, l-8,r,l);
      }
    }
    const top = v.length/3-8;
    for (let i = 1; i < 7; i++) indices.push(0,i+1,i, top,top+i,top+i+1);
    const raw = new T.BufferGeometry().setIndex(indices);
    raw.setAttribute('position', new T.Float32BufferAttribute(v,3));
    const g = raw.toNonIndexed();
    raw.dispose();
    g.computeVertexNormals();
    this.add(g.applyQuaternion(new T.Quaternion().setFromEuler(new T.Euler(...turn))).translate(...at),color,slot);
  }

  // Stamped side plates, broken teeth and helmet profiles. Outline faces +Z.
  plate(color: number, outline: [number,number][], depth: number, at: Point, turn: Point = zero, slot?: number) {
    const path = new T.Shape(outline.map(([x,y]) => new T.Vector2(x,y)));
    const g = new T.ExtrudeGeometry(path, { depth, bevelEnabled: false });
    g.deleteAttribute('uv');
    this.add(g.translate(0,0,-depth/2).applyQuaternion(
      new T.Quaternion().setFromEuler(new T.Euler(...turn))).translate(...at), color, slot);
  }

  disc(color: number, x: number, y: number, z: number, radius: number, depth: number, facets = 10) {
    this.rod([x,y,z-depth/2], [x,y,z+depth/2], radius, color, facets);
  }

  bolt(x: number, y: number, z: number, size = 10) {
    if (!this.near) return;
    this.disc(P.oldOxide,x,y-1,z,size*1.48,5,7);
    this.disc(P.nickel,x,y,z+4,size,9,6);
  }

  // The same workshop scratched four counts through a tar patch, then closed
  // the split with a fresh diagonal run. Use geometry so the bead catches sun.
  tally(x: number, y: number, z: number) {
    if (!this.near) return;
    this.plate(P.oldOxide, [[-44,25],[-7,19],[10,30],[43,14],[35,-27],[-24,-33],[-46,-12]],3,[x,y,z]);
    for (let i = 0; i < 4; i++) {
      this.box(x-27+16*i,y,z+3,5,42-i%2*8,3,P.wornEdge,0,0,0.09*i);
    }
    this.box(x,y-3,z+5,85,9,6,P.darkSteel,0,0,0.32);
    for (let i = -3; i <= 3; i++) this.box(x+10*i,y-3+3.3*i,z+8,9,8,6,P.nickel,0,0,-0.45);
  }
}

/** One GPU skin per role and LOD. Rigid parts are built about their own pivots,
 * so the bind transforms are identity and the skeleton can be shared with the mark. */
export class Pattern {
  private readonly panels = new Map<Joint,Press>();
  private readonly castings: T.BufferGeometry[] = [];
  constructor(readonly near: boolean) {}

  on(joint: Joint) {
    let panel = this.panels.get(joint);
    if (!panel) this.panels.set(joint, panel = new Press(this.near));
    return panel;
  }

  attach(joint: Joint, g: T.BufferGeometry) {
    const n = g.attributes.position.count;
    const ids = new Uint8Array(n*4), weights = new Uint8Array(n*4);
    const index = joints.indexOf(joint);
    for (let i = 0; i < n*4; i += 4) {
      ids[i] = index;
      weights[i] = 255;
    }
    g.setAttribute('skinIndex',new T.BufferAttribute(ids,4));
    g.setAttribute('skinWeight',new T.BufferAttribute(weights,4,true));
    this.castings.push(g);
  }

  finish() {
    for (const [joint, panel] of this.panels) {
      this.attach(joint,panel.finishGeometry().scale(0.001,0.001,0.001));
    }
    const g = mergeGeometries(this.castings);
    for (const c of this.castings) c.dispose();
    return g;
  }
}
