import * as T from 'three';
import { AMMO_TRAYS, CAN_HEIGHT, CAN_RADIUS, PISTOL_BOXES, type SimSnapshot } from '../../sim';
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

export const racks = AMMO_TRAYS;

/** Open enamel tins. A raised cylinder on the lid and short, round-nosed
 * cartridges distinguish the sidearm supply from the tall rifle trays. */
export function makePistolPickups(scene: T.Object3D) {
  const kit = new Steelwork();
  const blue = 0x268eb1, trim = 0x6ecfdf, gold = 0xffc45b;
  kit.box(0,0.037,0,0.44,0.074,0.244,blue,0,0,0,surface.steel);
  kit.box(0,0.074,0,0.446,0.016,0.25,trim,0,0,0,surface.steel);
  kit.box(0,0.082,0,0.416,0.012,0.224,P.oil,0,0,0,surface.leather);
  kit.box(0,0.043,0.128,0.142,0.041,0.01,P.darkSteel);
  kit.box(0,0.048,0.135,0.092,0.02,0.008,gold,0,0,0,surface.polished);
  for (const side of [-1,1]) {
    kit.box(side*0.19,0.042,0,0.027,0.08,0.252,P.gunmetal);
    kit.rivet(side*0.19,0.04,0.126,0.009,2);
    kit.rod([side*0.175,0.081,-0.123],[side*0.08,0.081,-0.123],0.014,P.nickel,10);
  }
  // Tilt the lid back on the hinge. Its ivory emblem is a six-chamber
  // cylinder with a brass axle, readable from above or from the line.
  const lean = 0.57, c = Math.cos(lean), s = Math.sin(lean);
  const lid = (h: number, d: number) => [0.081 + c*h + s*d,-0.123 - s*h + c*d] as const;
  kit.box(0,...lid(0.107,0),0.44,0.214,0.019,blue,-lean,0,0,surface.steel);
  kit.box(0,...lid(0.107,0.01),0.398,0.177,0.005,0x163746,-lean,0,0,surface.steel);
  const disc = (x: number,h: number,d: number,r: number,tint: number,n: number) =>
    kit.add(new T.CylinderGeometry(r,r,0.004,n).rotateX(Math.PI/2-lean).translate(x,...lid(h,d)),
      tint,surface.plain);
  disc(0,0.107,0.014,0.073,P.ivory,24);
  disc(0,0.107,0.018,0.012,gold,8);
  for (let i=0; i<6; i++) {
    const a = i*Math.PI/3;
    disc(0.045*Math.sin(a),0.107+0.045*Math.cos(a),0.018,0.017,P.oil,10);
  }
  for (const side of [-1,1]) {
    for (const h of [0.084,0.128]) {
      kit.box(side*0.143,...lid(h,0.014),0.079,0.018,0.005,gold,-lean,0,0,surface.plain);
    }
  }

  // Six columns of three with the two front corner rounds spilled beside
  // the box. The rims, extractor grooves, primers and copper caps are real.
  function round(x: number,y: number,z: number,yaw?: number) {
    const cut = (profile: [number,number][], tint: number) => {
      const g = lathe(profile,12);
      if (yaw !== undefined) g.rotateX(-Math.PI/2).rotateY(yaw);
      kit.add(g.translate(x,y,z),tint,surface.polished);
    };
    cut([[0.009,0],[0.03,0],[0.031,0.006],[0.024,0.009],[0.024,0.014],
      [0.027,0.016],[0.027,0.082],[0.025,0.085],[0.023,0.085]],gold);
    cut([[0.023,0.084],[0.023,0.094],[0.021,0.103],[0.015,0.111],[0.008,0.115],[0,0.116]],0xc57244);
    if (yaw !== undefined) cut([[0,0.001],[0.009,0]],P.nickel);
  }
  for (let i = 0; i < 18; i++) {
    const x = (i%6-2.5)*0.066, z = (Math.floor(i/6)-1)*0.068;
    kit.add(new T.CylinderGeometry(0.032,0.032,0.004,12).translate(x,0.088,z),P.steel);
    if (i !== 12 && i !== 17) round(x,0.068,z);
  }
  round(0.268,0.031,0.132,-0.28);
  round(0.388,0.031,-0.104,2.57);

  const tins = new T.InstancedMesh(kit.finishGeometry(),weatheredMaterial(),PISTOL_BOXES.length);
  tins.name = 'six-shooter-boxes';
  tins.castShadow = tins.receiveShadow = true;
  scene.add(tins);
  const bases = PISTOL_BOXES.map(({ x,z,yaw }) => new T.Matrix4().makeRotationY(yaw).setPosition(x,0,z));
  let last: boolean[] = [];
  return (boxes: SimSnapshot['range']['pistolBoxes']) => {
    if (boxes.every((box,i) => last[i] === !box.respawnTicks)) return false;
    last = boxes.map(box => !box.respawnTicks);
    tins.count = 0;
    for (const [i,full] of last.entries()) if (full) tins.setMatrixAt(tins.count++,bases[i]);
    tins.visible = tins.count > 0;
    tins.instanceMatrix.needsUpdate = true;
    tins.computeBoundingSphere();
    return true;
  };
}

export function makePickups(scene: T.Object3D) {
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
  return (remaining: readonly number[], positions = racks) => {
    if (remaining.every((n,i) => n === last[i] && positions[i].x === bases[i].elements[12] &&
      positions[i].z === bases[i].elements[14])) return false;
    last = [...remaining];
    trays.count = rounds.count = 0;
    for (const [i,n] of remaining.entries()) {
      bases[i].setPosition(positions[i].x,0,positions[i].z);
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
