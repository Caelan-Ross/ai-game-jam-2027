import * as T from 'three';
import { BITE_RAIL, type SimSnapshot } from '../../../sim';
import { ANNEX_RAIL } from '../../../sim/range/annexGeometry';
import { PALETTE as P, surface } from '../../lowPolyFactory';
import type { ScrapKit } from '../frames';
import { billet, brass, ferrule, gunmetal, nickel, plate, screw, spring, turned, up } from '../machining';
import type { PartAnimHooks } from '../types';
import { pawlMask } from './action';
import { gauge, instrumentBatch } from './instruments';

const { smoothstep } = T.MathUtils;
const forward = new T.Vector3(0,0,-1);
const rest = new T.Vector3(-0.52,-0.031,-0.285);
const jawBearing = new T.Vector3(0,0.097,0.078);
const back = new T.Quaternion().setFromAxisAngle(new T.Vector3(0,1,0),Math.PI);

// Peak force, pawl slip and recovery share the simulation's release deadline.
function wrench(t: number) {
  return 0.64*(smoothstep(t,0,0.2)-smoothstep(t,0.2,0.31)) +
    0.8*(smoothstep(t,0.32,0.55)-smoothstep(t,0.55,0.66)) +
    smoothstep(t,0.65,0.93)-smoothstep(t,0.94,1);
}

// The cheeks are two real half shells, open on the fore and aft faces.
// Pinch studs bridge the saw cuts, with hexagonal heads on the upper ears.
function ballMount(k: ScrapKit, skinned: boolean) {
  const x = -282, y = 150, z = 0;
  const socket = k.moving('clamp-socket',x,y,z);
  const ball = k.moving('clamp-ball',x,y,z);
  const r = 57;
  // The captain's skinned gun uses fewer segments on the same round
  // fittings. The player and loose salvage keep the full machining detail.
  ball.add(new T.SphereGeometry(r,skinned ? 12 : 36,skinned ? 8 : 24),0xd3d9d8,0,0,0,undefined,surface.polished);
  // A recessed oil plug and two machined witness grooves make even pure
  // pitch visible on the otherwise rotationally symmetric ball.
  for (const u of [-23,23]) {
    ball.add(new T.TorusGeometry(Math.sqrt(r*r-u*u),1.65,skinned ? 3 : 6,skinned ? 12 : 40),P.darkSteel,u,0,0,[0,Math.PI/2,0]);
  }
  screw(ball,[0,0,r-1],11,undefined,brass);
  turned(ball,[0,0,0],24,[[19,-116],[24,-101],[24,-94,brass],[27,-85],
    [21,-80],[17,-72,nickel],[16,-51]],gunmetal);
  ball.anchor('clamp-knuckle',0,0,-129);
  ball.add(new T.SphereGeometry(31,skinned ? 10 : 20,skinned ? 6 : 14),nickel,0,0,-129,undefined,surface.polished);
  for (const side of [-1,1]) {
    const seam = side < 0 ? Math.PI : 0;
    const cheek = new T.Shape();
    cheek.absarc(0,0,75,seam+0.05,seam+Math.PI-0.05,false);
    cheek.absarc(0,0,58,seam+Math.PI-0.05,seam+0.05,true);
    cheek.closePath();
    socket.add(new T.ExtrudeGeometry(cheek,{depth:28,bevelSize:1.8,bevelThickness:2,bevelSegments:1,
      curveSegments:skinned ? 6 : 20}).translate(0,0,-14),P.steel,0,0,0);
    socket.add(new T.TorusGeometry(59,3,skinned ? 3 : 6,skinned ? 8 : 24,Math.PI-0.17),brass,0,0,14,[0,0,seam+0.085]);
    for (const half of [-1,1]) {
      billet(socket,gunmetal,[side*78,half*14,0],32,20,38,5);
      screw(socket,[side*76,half*14,19],7,undefined,nickel);
    }
    socket.rod(P.darkSteel,[side*81,-27,0],[side*81,24,0],6);
    screw(socket,[side*81,24,0],12,up,brass);
  }

  // Forked, boxed yoke outboard of the lever and above the gauge.
  for (const offset of [-24,24]) {
    plate(k,P.rail,[-177,0,z+offset],[[-24,166],[15,154],[39,13],[28,-23],[-34,-24],[-16,38]],20,4);
    plate(k,gunmetal,[-177,0,z+offset],[[-8,119],[3,117],[18,23],[0,25]],23,2);
  }
  billet(k,P.darkSteel,[-169,y,z],42,57,76,10);
  screw(k,[-169,y,z+39],15,undefined,brass);
  screw(k,[-170,36,36],10);
  k.rod(nickel,[-214,y,z],[-159,y,z],16,16,20);
  return { socket, ball };
}

export class BarrierClamp implements PartAnimHooks {
  private readonly lever: T.Group;
  private readonly jaws: T.Group;
  private readonly lower: T.Group;
  private readonly link: T.Group;
  private readonly ball: T.Group;
  private readonly socket: T.Group;
  private readonly bearing: T.Group;
  private readonly sparks: T.Group;
  private readonly tension: ReturnType<typeof gauge>;
  private readonly drawBase: () => void;
  private readonly drawJaws: () => void;
  private readonly contact = new T.Vector3();
  private readonly swivel = new T.Quaternion();
  private readonly direction = new T.Vector3();
  private readonly inverseMount = new T.Quaternion();
  private pry = 0;
  private force = 0;
  // Driven by the same fixed-step envelope as the eye, including frames
  // skipped during a lock and an immediate second press to start the pry.
  engagement = 1;

  constructor(private readonly k: ScrapKit, skinned = false) {
    billet(k,P.steel,[-88,-11,-8],178,91,98,13);
    billet(k,P.rail,[-133,-28,-16],129,127,95,14);
    billet(k,P.oil,[-202,-55,-15],134,68,91,10);
    for (const x of [-27,-138]) screw(k,[x,-4,43],13);
    this.tension = gauge(k,'jaw-tension',[-230,-60,72]);
    const lever = k.moving('clamp-lever',-92,4,64);
    this.lever = lever.root;
    plate(lever,P.rail,[0,0,0],[[-25,-7],[-30,87],[-17,146],[17,146],[19,83],[26,-9]],34,4);
    billet(lever,P.oil,[-4,161,1],50,91,47,9);
    for (const y of [131,148,165,182]) billet(lever,gunmetal,[-4,y,0],54,9,49,3);
    billet(lever,P.pipe,[-4,203,0],57,17,52,6);
    lever.pipe(gunmetal,0,-9,-7,45,34,24);
    ferrule(lever,brass,[0,-9,12],47,10,32);
    lever.box(P.pipe,0,66,18,8,73,3);
    screw(k,[-92,4,85],19,undefined,nickel);
    const {socket, ball} = ballMount(k,skinned);
    this.ball = ball.root;
    this.socket = socket.root;
    const link = k.moving('clamp-link',0,0,0);
    this.link = link.root;
    // Only straight, parallel sections telescope. Both spherical ends and
    // the retaining hardware keep their true dimensions at every reach.
    link.pipe(nickel,0,0,-150,15,300,20);
    link.pipe(P.darkSteel,0,0,-73,23,146,20);
    ferrule(link,brass,[0,0,-141],25,12,24);
    for (let i=0;i<4;i++) ferrule(link,gunmetal,[0,0,-26-i*28],25,7,20);
    link.anchor('clamp-link-end',0,0,-300);

    // Upper teeth meet the rail top at local zero. The sliding lower pad
    // catches the underside of its 48 mm overhanging lip.
    const jaws = k.moving('clamp-jaws',...rest.clone().multiplyScalar(1000).toArray());
    this.jaws = jaws.root;
    jaws.anchor('jaw-contact',0,0,0);
    billet(jaws,P.rail,[0,35,-16],128,47,154,10);
    billet(jaws,gunmetal,[0,19,46],120,83,51,9);
    billet(jaws,P.oil,[0,13,-49],113,18,83,5);
    for (const x of [-42,42]) {
      screw(jaws,[x,22,72],11);
      screw(jaws,[x,59,-55],10,up);
      jaws.rod(nickel,[x,-165,37],[x,5,37],11,11,14);
    }
    const bearing = jaws.moving('jaw-bearing',...jawBearing.clone().multiplyScalar(1000).toArray());
    this.bearing = bearing.root;
    bearing.add(new T.SphereGeometry(33,skinned ? 10 : 24,skinned ? 6 : 16),nickel,0,0,0,undefined,surface.polished);
    ferrule(bearing,gunmetal,[0,0,37],21,26,24);
    billet(jaws,P.darkSteel,[0,56,68],89,38,51,9);
    for (const side of [-1,1]) {
      billet(jaws,P.rail,[side*39,81,78],18,65,50,7);
      screw(jaws,[side*39,96,103],9,undefined,brass);
    }
    const lower = jaws.moving('moving-jaw',0,-128,0);
    this.lower = lower.root;
    billet(lower,P.darkSteel,[0,-31,12],125,39,124,9);
    billet(lower,P.rail,[0,-29,68],116,41,23,7);
    for (const x of [-42,42]) screw(lower,[x,-29,80],9);
    for (let x=-45;x<=45;x+=18) {
      jaws.rod(P.wornEdge,[x,12,-27],[x,0,-27],10,3);
      lower.rod(P.wornEdge,[x,-14,0],[x,0,0],10,3);
    }
    jaws.rod(P.steel,[0,-172,47],[0,-9,47],17,17,14);
    spring(jaws,brass,[0,-157,47],17,138,8,5,up,skinned ? 8 : undefined);
    const sparks = jaws.moving('clamp-sparks',0,0,0);
    this.sparks = sparks.root;
    for (let i=0;i<19;i++) {
      const angle = -1.6+i*0.181, reach = 111+((i*73)%213);
      const shard = new T.CylinderGeometry(2,6.5,22+(i*19)%62,5).translate(0,reach,12*i).rotateZ(angle);
      sparks.add(shard,0xffad33,0,0,0,undefined,surface.plain);
    }
    pawlMask(k);
    k.material.emissive.setHex(0xff8d09);
    k.material.emissiveIntensity = 3.6;
    this.sparks.scale.setScalar(0);
    this.tension.set(0);
    this.drawBase = instrumentBatch(k,lever,this.tension.needle,socket,ball,link);
    this.drawJaws = instrumentBatch(jaws,lower,sparks,bearing);
    this.sparks.visible = false;
    this.connect();
  }

  update(w: SimSnapshot['weapon']) {
    const alt = w.plans.rifle.alt;
    this.pry = w.ripTicks && alt.action === 'barrierClamp' ? 1-w.ripTicks/alt.ripTicks : 0;
    this.force = wrench(this.pry);
    const latch = w.clamped ? this.engagement : 0;
    const tension = smoothstep(latch,0.32,1)*(1-this.pry*0.82-0.18*smoothstep(this.pry,0.93,1));
    this.tension.set(tension);
    this.lever.rotation.z = 0.18+1.18*tension-0.35*this.force;
    this.lower.position.y = -0.128+0.08*smoothstep(latch,0.5,1)*(1-smoothstep(this.pry,0.93,1));
    this.drawBase();
    this.drawJaws();
  }

  brace(root: T.Object3D, s: SimSnapshot) {
    const brace = s.player.brace;
    if (!brace) return;
    const tremor = s.reducedShake ? 0 : Math.sin(s.tick*2.03)*this.force*0.012;
    const pull = this.force*(s.reducedShake ? 0.5 : 1);
    root.position.y += brace*(0.052-pull*0.047);
    root.position.z += brace*(0.061+pull*0.123);
    root.position.x -= brace*(0.026-pull*0.057);
    root.rotation.z -= brace*(0.045+pull*0.33+tremor);
    root.rotation.y += brace*(pull*0.19+tremor);
    root.rotation.x += brace*(pull*0.072+tremor);
  }

  // The yard and hands have separate lenses. Map the fixed world contact
  // through both so the pad stays planted during aim, recoil and the pry.
  seat(s: SimSnapshot, world: T.Camera, gun: T.Camera) {
    const { player: p, weapon: w } = s;
    const { jaws, contact, swivel } = this;
    if (p.railContact) {
      const lens = world.projectionMatrix.elements[5]/gun.projectionMatrix.elements[5];
      swivel.copy(world.quaternion).invert();
      contact.copy(p.railContact).sub(world.position).applyQuaternion(swivel);
      contact.x *= lens;
      contact.y *= lens;
      // Extend along the same projection ray to keep the jaw end beyond
      // the forearm during a cross-body pan. Bound the scale off screen.
      contact.multiplyScalar(Math.max(2,1.93/Math.max(0.52,-contact.z)));
      this.k.root.worldToLocal(contact);
      if (p.railContact.z === (s.annex ? ANNEX_RAIL : BITE_RAIL).min.z) swivel.multiply(back);
      this.k.root.getWorldQuaternion(this.inverseMount).invert();
      swivel.premultiply(this.inverseMount);
    }
    const seated = p.brace;
    jaws.position.copy(rest).lerp(contact,seated);
    jaws.quaternion.identity().slerp(swivel,seated);
    const alt = w.plans.rifle.alt;
    const elapsed = w.ripTicks && alt.action === 'barrierClamp' ? alt.ripTicks-w.ripTicks : 0;
    const spark = elapsed >= 111 ? elapsed-111 : elapsed>=66 ? elapsed-66 : elapsed-24;
    const fly = spark>=0 && spark<10 && !s.reducedShake ? (spark+2)/11 : 0;
    this.sparks.position.set(-0.026, -0.144*fly*fly,0.042);
    this.sparks.scale.setScalar(fly);
    this.sparks.visible = fly>0;
    this.connect();
  }

  private connect() {
    const { direction, jaws, link, ball, bearing, socket } = this;
    direction.copy(jawBearing).applyQuaternion(jaws.quaternion).add(jaws.position).sub(ball.position);
    // Keep the shank inside the flared throat. The outer knuckle takes
    // the extra bend when the fixed pad passes out of the field of view.
    const reach = direction.length();
    const neck = link.position.copy(direction);
    neck.z = -0.83*reach+0.29*direction.z;
    neck.normalize();
    ball.quaternion.setFromUnitVectors(forward,neck);
    socket.rotation.x = Math.atan2(neck.y,-neck.z);
    neck.multiplyScalar(0.129);
    direction.sub(neck);
    link.position.add(ball.position);
    link.scale.z = direction.length()/0.3;
    link.quaternion.setFromUnitVectors(forward,direction.normalize());
    bearing.quaternion.copy(jaws.quaternion).invert().multiply(link.quaternion);
    this.drawJaws();
    this.drawBase();
  }
}
