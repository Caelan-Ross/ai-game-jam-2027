import { Euler, Matrix4, Vector3 } from 'three';
import { PALETTE as P, surface } from '../../lowPolyFactory';
import type { ScrapKit } from '../frames';
import { billet, brass, gunmetal, left, nickel, plate, screw, spring, type Point } from '../machining';

/** A sprung arm joins the heel pin to an open saddle under the wrist.
 * The elliptical section follows the glove's strap. Leave the buckle and
 * thumb web clear at the top so the hand can come out of the yoke. */
export function palmBrake(k: ScrapKit) {
  // Wrist of the scaled six-shooter hand, measured from the grip socket.
  const axis = new Vector3(264,-193,286).normalize();
  const across = new Vector3().crossVectors(axis, new Vector3(-0.23,1,0.64)).normalize();
  const up = new Vector3().crossVectors(across,axis);
  const center = new Vector3(76,-24,66).multiplyScalar(1.34)
    .add(new Vector3(0,-76,-2)).addScaledVector(axis,0.7*76*1.34);
  const basis = new Matrix4().makeBasis(up,across,axis);
  const e = new Euler().setFromRotationMatrix(basis);
  const steps = k.machined ? 42 : k.detailed ? 26 : 18;
  const angle = (t: number) => 1.18 + t*(2*Math.PI-2.36);
  const arc = (x: number, y: number, t: number): [number,number] =>
    [x*Math.cos(angle(t)), y*Math.sin(angle(t))];
  const edge = (t: number, height: number, offset: number): Point => {
    const [x,y] = arc(119+height,137+height,t);
    return new Vector3(x,y,offset).applyMatrix4(basis).add(center).toArray();
  };
  const outline: [number,number][] = [];
  for (let i=0; i<=steps; i++) outline.push(arc(119,137,i/steps));
  for (let i=steps; i>=0; i--) outline.push(arc(106,123,i/steps));
  plate(k,0xb46c40,center.toArray(),outline,35,2.4,[e.x,e.y,e.z],surface.leather);

  // The dogleg drops below the little finger, then rises into the yoke.
  billet(k,P.darkSteel,[0,-193,18],103,18,72,5);
  k.rod(gunmetal,[-69,-207,22],[67,-207,22],19,19,k.facets);
  screw(k,[-69,-207,22],13,left);
  plate(k,gunmetal,[31,-222,78],[
    [-68,21],[-45,24],[-29,13],[44,-8],[67,-19],[68,-39],[45,-41],[-58,-4],
  ],48,3,left);
  k.rod(nickel,[-2,-252,136],[69,-252,136],12,12,k.detailed ? 16 : 10);
  screw(k,[-2,-252,136],10,left,brass);
  if (!k.detailed) return;
  for (const t of [0.018,0.097,0.903,0.982]) {
    k.rod(brass,edge(t,-2,0),edge(t,4,0),6,5,10);
  }
  billet(k, P.oil, [6,-233,89], 60,8,3,3,[0.32,-Math.PI/2,0]);
  if (!k.machined) return;
  spring(k,nickel,[-17,-207,22],20,40,5,2.5,left);
  for (let i=0;i<32;i++) {
    const t = i/32+0.005;
    for (const side of [-1,1]) {
      k.rod(P.tape,edge(t,2.4,side*12),edge(t+0.017,2.4,side*12),1.4,1.4,5);
    }
  }
}
