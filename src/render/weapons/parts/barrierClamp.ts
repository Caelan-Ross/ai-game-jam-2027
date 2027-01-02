import * as T from 'three';
import { BITE_RAIL, type SimSnapshot } from '../../../sim';
import { ANNEX_RAIL } from '../../../sim/range/annexGeometry';
import { PALETTE as P, surface } from '../../lowPolyFactory';
import type { ScrapKit } from '../frames';
import { billet, brass, ferrule, gunmetal, nickel, plate, screw, spring, up } from '../machining';
import type { PartAnimHooks } from '../types';
import { pawlMask } from './action';
import { gauge, instrumentBatch } from './instruments';

const { smoothstep } = T.MathUtils;
const forward = new T.Vector3(0,0,-1);
const rest = new T.Vector3(-0.36,-0.031,-0.26);
const back = new T.Quaternion().setFromAxisAngle(new T.Vector3(0,1,0),Math.PI);

// Peak force, pawl slip and recovery share the simulation's release deadline.
function wrench(t: number) {
  return 0.64*(smoothstep(t,0,0.2)-smoothstep(t,0.2,0.31)) +
    0.8*(smoothstep(t,0.32,0.55)-smoothstep(t,0.55,0.66)) +
    smoothstep(t,0.65,0.93)-smoothstep(t,0.94,1);
}

export class BarrierClamp implements PartAnimHooks {
  private readonly lever: T.Group;
  private readonly jaws: T.Group;
  private readonly lower: T.Group;
  private readonly link: T.Group;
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

  constructor(private readonly k: ScrapKit) {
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
    const link = k.moving('clamp-link',-171,-5,-35);
    this.link = link.root;
    link.pipe(P.darkSteel,0,0,-115,26,230,16);
    link.pipe(nickel,0,0,-247,17,162,16);
    ferrule(link,brass,[0,0,-221],31,24,20);
    spring(link,gunmetal,[0,0,-186],26,152,7,5);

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
    jaws.pipe(P.darkSteel,0,25,73,29,22,20);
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
    spring(jaws,brass,[0,-157,47],17,138,8,5,up);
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
    this.drawBase = instrumentBatch(k,lever,this.tension.needle,link);
    this.drawJaws = instrumentBatch(jaws,lower,sparks);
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
      // At the fixture the rail is about 0.8 m from the eye. Hold the
      // pad at hand depth (1.6 m) while preserving its projected position.
      contact.multiplyScalar(2);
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
    this.drawJaws();
    this.connect();
  }

  private connect() {
    const { direction, jaws, link } = this;
    direction.set(0,0.025,0.073).applyQuaternion(jaws.quaternion).add(jaws.position).sub(link.position);
    link.scale.z = direction.length()/0.328;
    link.quaternion.setFromUnitVectors(forward,direction.normalize());
    this.drawBase();
  }
}
