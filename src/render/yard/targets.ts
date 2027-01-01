import * as T from 'three';
import { AMMO_POSITIONS, CAN_HEIGHT, CAN_RADIUS } from '../../sim';
import { PALETTE as P, createFacetedCylinder, createScrapMaterial, surface, weatheredMaterial } from '../lowPolyFactory';
import { COLOR_ONLY } from '../post/rangeComposer';
import { Steelwork } from './steelwork';

function lathe(profile: [number,number][], sides: number) {
  return new T.LatheGeometry(profile.map(([r,y]) => new T.Vector2(r,y)), sides);
}

export function makeCan(index: number) {
  const group = new T.Group(), shell = new Steelwork();
  const r = CAN_RADIUS, y = CAN_HEIGHT/2;
  // One draw covers both rolled lips, inset ends, lid tab, the ivory rings of
  // the can and the red enamel band. The collision dimensions are unchanged.
  shell.add(lathe([[0,-y+0.008],[r-0.02,-y+0.008],[r-0.01,-y],[r-0.004,-y],
    [r,-y+0.004],[r,-y+0.013],[r-0.006,-y+0.016],[r-0.006,y-0.016],
    [r,y-0.013],[r,y-0.004],[r-0.004,y],[r-0.01,y],[r-0.014,y-0.008],[0,y-0.008]],24),
    0xf0eade,surface.polished);
  for (const side of [-1,1]) {
    // Keep the outer edges at the rolled lips. Widen each 40 mm face
    // towards the centre so the rings still resolve at the rear of the lane.
    const h = side*0.095;
    shell.add(lathe([[r-0.007,h-0.028],[r-0.004,h-0.025],[r-0.004,h+0.025],[r-0.007,h+0.028]],24),
      0xfffbed,surface.plain);
  }
  const band = new T.CylinderGeometry(r-0.003,r-0.003,0.14,24,1,true);
  band.rotateY(Math.PI + (index-2)*Math.PI/6);
  // The weapon's chipped red cell replaces its vertex tint with white.
  // Use neutral paint so the signal colour survives atlas filtering.
  shell.add(band,P.canStripe,surface.plain);
  shell.add(new T.TorusGeometry(0.022,0.005,5,12).scale(1,1.43,1).rotateX(-Math.PI/2)
    .translate(0,y-0.004,0.021),0x63584c,surface.steel);
  shell.add(new T.CylinderGeometry(0.012,0.013,0.006,12).translate(0,y-0.005,-0.012),0x87796a,surface.steel);
  const body = shell.build(group,true,'enamel-can').material;
  // Tint the reflected fill with the same pigment as the diffuse layer.
  // Reuse the existing sample and leave the simulation's scorch/rust colours live.
  const bind = body.onBeforeCompile;
  body.onBeforeCompile = (shader, renderer) => {
    bind.call(body,shader,renderer);
    shader.fragmentShader = shader.fragmentShader.replace('#include <emissivemap_fragment>',
      'totalEmissiveRadiance = min(2.8 * totalEmissiveRadiance, vec3(1.6)) * diffuseColor.rgb;');
  };
  const barb = createFacetedCylinder(0,0.045,0.24,8,createScrapMaterial({ color: P.oldOxide }));
  barb.rotation.x = -1.16;
  barb.position.z = 0.15;
  const outline = new T.Mesh(new T.CylinderGeometry(0.127,0.127,0.31,8,1,true),
    new T.MeshBasicMaterial({ wireframe: true, color: 0x78ffff, depthTest: false, depthWrite: false }));
  outline.renderOrder = 10;
  outline.layers.set(COLOR_ONLY);
  const shield = new Steelwork();
  // Continue the signal stripe through a recessed panel. Even a head-on
  // guard should leave a red centre between the two bright rolled edges.
  shield.box(0,0,r,0.14,0.15,0.024,0x545e68,0,0,0,surface.girder);
  shield.box(0,0,r+0.013,0.096,0.085,0.003,P.canStripe,0,0,0,surface.plain);
  for (const side of [-1,1]) {
    shield.box(side*0.059,0,r+0.014,0.022,0.118,0.006,P.ivory,0,0,0,surface.plain);
    shield.box(0,side*0.067,r+0.014,0.14,0.016,0.006,P.ivory,0,0,0,surface.plain);
  }
  for (const x of [-0.032,0.032]) {
    shield.rivet(x,0.05,r+0.012,0.009,1);
    shield.rivet(x,-0.05,r+0.012,0.009,1);
  }
  const guard = new T.Mesh(shield.finishGeometry(),body);
  guard.name = 'guard';
  guard.castShadow = guard.receiveShadow = true;
  const flag = new T.Mesh(new T.BoxGeometry(0.04,0.09,0.04),
    createScrapMaterial({ color: P.pipe, emissive: P.pipe, emissiveIntensity: 0.27 }));
  flag.position.y = 0.18;
  group.add(barb,outline,flag,guard);
  return { group, body, barb, outline, shield: guard, flag };
}

const slots = Array.from({length:6},(_,i) => new T.Matrix4().makeTranslation(
  (i%3 - 1)*0.098,0,i < 3 ? -0.051 : 0.051));

// Leave room beside the rail crown. The first tray is aligned with the tie,
// within the same pickup volume as the simulation's marker.
export const racks = AMMO_POSITIONS.map(({x,z},i) => ({
  x: x - (i ? 0 : 0.157), z, yaw: i ? 0.18*Math.sin(3.7*i) : -0.37,
}));

export function makePickups(scene: T.Scene) {
  const kit = new Steelwork();
  kit.box(0,0.022,0,0.344,0.062,0.235,0x79553d,0,0,0,surface.girder);
  kit.box(0,0.057,0,0.335,0.014,0.224,0x605345,0,0,0,surface.leather);
  for (const dx of [-0.141,0.141]) {
    kit.box(dx,0.037,0,0.031,0.062,0.243,0x807966,0,0,0,surface.steel);
    kit.rivet(dx,0.039,0.121,0.01,1);
  }
  kit.box(0,0.041,0.119,0.125,0.031,0.005,P.pipe);
  for (const slot of slots) {
    kit.add(new T.CylinderGeometry(0.041,0.041,0.006,12).translate(0,0.064,0).applyMatrix4(slot),P.oil);
  }
  const material = weatheredMaterial();
  const trays = new T.InstancedMesh(kit.finishGeometry(),material,racks.length);
  kit.add(lathe([[0.041,0.063],[0.042,0.073],[0.038,0.077],[0.038,0.083],[0.041,0.086],
    [0.039,0.176],[0.029,0.193],[0.029,0.205],[0.027,0.208],[0,0.208]],12),0xfbc064,surface.polished);
  kit.add(lathe([[0.026,0.207],[0.025,0.222],[0.016,0.244],[0.006,0.255],[0,0.257]],12),
    0xd9c8b0,surface.steel);
  const rounds = new T.InstancedMesh(kit.finishGeometry(),material,racks.length*slots.length);
  trays.name = 'pickup-carriers';
  rounds.name = 'loose-cartridges';
  for (const mesh of [trays,rounds]) {
    mesh.castShadow = mesh.receiveShadow = true;
    scene.add(mesh);
  }
  const bases = racks.map(({x,z,yaw}) => new T.Matrix4().makeRotationY(yaw).setPosition(x,0,z));
  const matrix = new T.Matrix4();
  let last: number[] = [];
  return (remaining: readonly number[]) => {
    if (remaining.every((n,i) => n === last[i])) return false;
    last = [...remaining];
    trays.count = rounds.count = 0;
    for (const [i,n] of remaining.entries()) {
      if (!n) continue;
      trays.setMatrixAt(trays.count++,bases[i]);
      for (let j = 0; j < n; j++) rounds.setMatrixAt(rounds.count++,matrix.multiplyMatrices(bases[i],slots[j]));
    }
    for (const mesh of [trays,rounds]) {
      mesh.visible = mesh.count > 0;
      mesh.instanceMatrix.needsUpdate = true;
      mesh.computeBoundingSphere();
    }
    return true;
  };
}
