import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { PALETTE as P, surface } from '../../lowPolyFactory';
import type { ScrapKit } from '../frames';
import { brass, nickel, plate, screw, turned, type Point } from '../machining';

/**
 * Keep each tool to two submissions including the detachable projectile.
 * Bake small rigid fittings into the body, keeping their named pivots. Only
 * upload the range of a fitting whose local transform actually changed.
 */
export function instrumentBatch(k: ScrapKit, ...fittings: ScrapKit[]) {
  k.finish();
  const meshOf = (kit: ScrapKit) => kit.root.children.find(c => c instanceof T.Mesh) as T.Mesh<T.BufferGeometry>;
  const body = meshOf(k);
  let first = body.geometry.attributes.position.count;
  const pieces = fittings.map(kit => {
    const mesh = meshOf(kit);
    mesh.removeFromParent();
    const { position, normal } = mesh.geometry.attributes;
    const piece = { node: kit.root, geometry: mesh.geometry, position, normal, first, last: new T.Matrix4().multiplyScalar(0) };
    first += position.count;
    return piece;
  });
  const geometry = body.geometry = mergeGeometries([body.geometry, ...pieces.map(p => p.geometry)]);
  const position = geometry.getAttribute('position') as T.BufferAttribute;
  const normal = geometry.getAttribute('normal') as T.BufferAttribute;
  position.setUsage(T.DynamicDrawUsage);
  normal.setUsage(T.DynamicDrawUsage);
  const v = new T.Vector3(), n = new T.Matrix3();
  function update() {
    for (const part of pieces) {
      const { node, last, first } = part;
      node.updateMatrix();
      if (last.equals(node.matrix)) continue;
      last.copy(node.matrix);
      n.getNormalMatrix(last);
      const count = part.position.count;
      for (let i = 0; i < count; i++) {
        v.fromBufferAttribute(part.position,i).applyMatrix4(last);
        position.setXYZ(first+i, v.x,v.y,v.z);
        v.fromBufferAttribute(part.normal,i).applyNormalMatrix(n);
        normal.setXYZ(first+i, v.x,v.y,v.z);
      }
      for (const attribute of [position, normal]) {
        attribute.addUpdateRange(3*first, 3*count);
        attribute.needsUpdate = true;
      }
      geometry.boundingSphere = geometry.boundingBox = null;
    }
  }
  update();
  return update;
}

// Gauge is read from the rear. A wide sweep and two solid end sectors
// let the needle silhouette carry the reading even in shade.
export function gauge(k: ScrapKit, name: string, at: Point, radius = 74) {
  const [x,y,z] = at;
  const r = radius;
  turned(k, at, 36, [
    [0,-42],[r-9,-42],[r,-34],[r,-9,brass],[r+2,-6,brass],[r+2,3,nickel],
    [r-1,6,brass],[r-7,6],[r-10,3],[r-10,-3],[0,-3],
  ], P.oil);
  for (let i=0; i<=20; i++) {
    const a = (i-10)*0.22;
    const mark = i%5 === 0, stop = i<4 || i>16;
    const tint = i<4 ? 0xff4b22 : i>16 ? 0x69eedb : P.ivory;
    const length = (mark ? 0.21 : stop ? 0.15 : 0.105)*r;
    const d = r-13-length/2;
    k.add(new T.BoxGeometry(stop ? 8 : mark ? 6 : 3,length,2), tint, x+Math.sin(a)*d,
      y+Math.cos(a)*d,z-1,[0,0,-a],surface.polished);
  }
  for (const s of [-1,1]) screw(k,[x+s*r*0.43,y-r*0.53,z-3],5,undefined,brass);
  const needle = k.moving(name, x,y,z+2);
  plate(needle, P.ivory, [0,0,0], [[-6,-r*0.25],[6,-r*0.25],[5,10],[1,r-16],[-2,r-16],[-5,11]],
    4,0.7,undefined,surface.polished);
  screw(k,[x,y,z+4],11,undefined,brass);
  const set = (level: number) => {
    needle.root.rotation.z = 2.2 - 4.4*level;
    needle.root.userData.level = level;
  };
  set(1);
  return { needle, set };
}
