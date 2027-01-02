import { CatmullRomCurve3, type Vector3 } from 'three';
import { surface } from '../lowPolyFactory';
import type { ScrapKit } from './frames';
import { FOREARM_MM, UPPER_ARM_MM } from './spearArms';
import { HandMesh, unit, v, type Finish, type Skin, type Span } from './handMesh';

// Charcoal goatskin, sun-faded seams, russet welts and salvaged brass. Keep the
// bright metal and canvas to narrow accents on the camera side of the glove.
const cut: Finish = [0x19151b, surface.plain], suede: Finish = [0x383034, surface.leather];
const hide: Finish = [0x4a3835, surface.leather], welt: Finish = [0x745142, surface.leather];
const saddle: Finish = [0x975e38, surface.leather], scuff: Finish = [0xae8159, surface.leather];
const skin: Finish = [0xa17c5d, surface.skin], blush: Finish = [0xa98162, surface.skin];
const tan: Finish = [0x936e53, surface.skin], crease: Finish = [0x805d48, surface.skin];
const nail: Finish = [0xc4a17e, surface.skin], thread: Finish = [0xdfbd83, surface.cloth];
const canvas: Finish = [0xbda689, surface.cloth], tape: Finish = [0xc4af90, surface.cloth];
const fray: Finish = [0x81685b, surface.cloth], coat: Finish = [0x32353c, surface.cloth];
const cuff: Finish = [0x55514f, surface.cloth], steel: Finish = [0x736760, surface.polished];
const brass: Finish = [0xd49b51, surface.polished], oxide: Finish = [0x995635, surface.rust];

// Travel from the metacarpal head to the fingertip. The bend plane is shared
// by the four fingers, but the opposed thumb has its own oblique plane.
function digit(m: HandMesh, path: Vector3[], axis: Vector3, r: number, thumb = false) {
  const curve = new CatmullRomCurve3(path);
  const outside = (t: number) => unit(axis, curve.getTangent(t));
  const spans: Span[] = [];
  function ring(t: number, width: number, depth: number, color: Finish) {
    const n = outside(t), w = unit(curve.getTangent(t), n);
    spans.push([curve.getPoint(t), n.multiplyScalar(depth*r), w.multiplyScalar(width*r), color]);
    return spans.length-1;
  }
  ring(0, 1.04, thumb ? 1.53 : 1.03, cut);
  if (m.rich) ring(0.09, 1.07, thumb ? 1.41 : 1.07, suede);
  const root = ring(0.2, 1.03, thumb ? 1.18 : 1.09, hide);
  if (m.fine) ring(0.29, 0.99, 1.01, hide);
  const seam = ring(0.36, 0.96, 0.94, suede);
  if (m.rich) ring(0.39, 0.92, 0.89, cut);
  if (m.fine) ring(0.432, 0.99, 0.98, welt);
  const joint = ring(0.485, 1.02, 1.02, hide);
  if (m.rich) ring(0.535, 0.98, 0.95, hide);
  ring(0.56, 0.97, 0.94, cut);
  const hem = ring(0.585, 1, 0.98, welt);
  if (m.fine) ring(0.604, 1.01, 0.97, scuff);
  ring(0.618, 0.85, 0.83, cut);
  ring(0.655, 0.86, 0.85, tan);
  if (m.fine) ring(0.695, 0.84, 0.81, skin);
  const knuckle = ring(0.744, 0.85, 0.84, blush);
  if (m.rich) ring(0.79, 0.8, 0.78, skin);
  if (m.fine) ring(0.835, 0.79, 0.74, skin);
  const bed = ring(0.89, 0.77, 0.73, skin);
  if (m.rich) ring(0.948, 0.69, 0.66, skin);
  ring(0.982, 0.52, 0.47, blush);
  ring(1, 0.23, 0.18, blush);
  const shell = m.loft(spans, m.level(8, 10, 18), 0.87);
  const mark = (i: number, angle: number, lift = 0) => shell.at(i, angle, lift);

  // Thumb leaves the glove at a slant. The four finger guards arch over
  // their individual heads, leaving a deep cut between adjacent knuckles.
  if (!thumb) {
    const n = outside(0.2), d = curve.getTangent(0.2);
    const at = mark(root, 0, -1);
    m.pad(at, n, d, r*1.19, r*0.84, 7, cut, m.rich ? steel : welt, m.rich ? 8 : 6);
    if (m.fine) {
      m.pad(at.addScaledVector(n, 7), n, d, r*0.91, r*0.63, 3, oxide, saddle, 8);
      m.stroke(scuff, mark(root, -0.54, 12), mark(root+0.55, 0.34, 10), 1.2, 0.2);
    }
  }
  // Flexible knuckle flap, inset along the sides where the fingers meet.
  if (m.fine || thumb) {
    m.patch(shell, [
      [seam+0.1, -0.47, 0.45, 0.55, cut],
      [joint-0.43, -0.78, 0.77, 1.9, cut],
      [joint, -0.73, 0.69, 2.55, welt],
      [joint+0.46, -0.6, 0.58, 1.84, hide],
      [joint+0.73, -0.46, 0.39, 0.31, cut],
    ], m.fine ? 6 : 4);
    if (m.fine) {
      for (let i = 0; i < 3; i++) {
        const angle = -0.54+i*0.22;
        m.stroke(cut, mark(joint-0.23,angle,2.51), mark(joint+0.39,angle+0.26,2.32), 1.27-i*0.21, 0.19);
      }
    }
  }
  // Follow the flattened nail bed over the last joint. Leave a rim of skin
  // around the entire nail, including on fingers with the tightest curl.
  const base = bed - (bed-knuckle)*0.42;
  const edge = bed + (m.rich ? 1.32 : 0.6);
  m.patch(shell, [
    [base, -0.3, 0.3, 0.3, tan],
    [base+0.23,-0.52,0.52,1.15, tan],
    [bed,-0.58,0.58,1.33, nail],
    [edge,-0.45,0.47,1.04, nail],
    [edge+0.15,-0.28,0.27,0.36, nail],
  ], m.level(4, 5, 8));
  m.stroke(crease, mark(knuckle, -0.46, 1.4), mark(knuckle, 0.46, 1.4), 0.52, 1.08);
  if (!m.rich) return;
  for (const side of [-1, 1]) {
    m.stroke(cut, mark(seam, side*0.49, 1.5), mark(joint, side*1.21, 1.4), 1.65, 0.26);
    m.stroke(crease, mark(knuckle-0.27, 0, 0.38), mark(knuckle-0.38, side*0.67, 1.65), 0.95, 0.18);
    if (!m.fine) continue;
    for (let i = 0; i < 4; i++) {
      const a = side*(i*0.39+0.03);
      m.stroke(thread, mark(hem,a,0.35), mark(hem,a+side*0.24,0.6), 0.86);
      m.stroke(cut, mark(seam-0.41*i, side*0.82, 0.5), mark(seam-0.41*i-0.19, side*1.14, 0.63), 1, 0.22);
    }
    m.stroke(tan, mark(bed-0.6, side*0.57), mark(bed+0.33, side*0.71, 1.2), 1.1, 0.25);
  }
}

function forearm(m: HandMesh, start: Vector3, elbow: Vector3, r: number, rolled = false) {
  const arm = elbow.clone().sub(start);
  const axis = arm.clone().normalize();
  const across = unit(axis, v(-0.23, 1, 0.64)), up = unit(across, axis);
  const length = arm.length()/r;
  const sections: Span[] = [];
  function fold(distance: number, depth: number, width: number, color: Finish, shift = 0) {
    const center = start.clone().addScaledVector(axis, distance*r).addScaledVector(up, shift*r);
    sections.push([center, up.clone().multiplyScalar(depth*r), across.clone().multiplyScalar(width*r), color]);
    return sections.length-1;
  }
  if (rolled) {
    // Round the rotating cuff inside the carpal arch, including the edge
    // facing the player when the guide hand turns into a guard.
    fold(-0.49, 0.12, 0.17, suede);
    fold(-0.39, 0.45, 0.55, hide);
    fold(-0.23, 0.68, 0.82, hide);
  } else fold(-0.48, 0.62, 0.8, suede);
  fold(0, 0.81, 1.03, hide);
  if (m.rich) fold(0.16, 0.88, 1.02, suede);
  fold(0.31, 0.78, 0.97, suede);
  fold(0.34, 0.91, 1.11, cut);
  const strap = fold(0.41, 0.95, 1.13, welt);
  if (m.fine) fold(0.49, 0.96, 1.13, saddle);
  fold(0.93, 0.92, 1.13, hide);
  if (m.rich) fold(1.01, 0.91, 1.12, saddle);
  fold(1.05, 0.82, 1.01, cut);
  const wrap = fold(1.09, 0.85, 1.01, fray);
  if (m.fine) fold(1.28, 0.89, 1.02, canvas);
  if (m.rich) fold(1.38, 0.91, 1.04, tape);
  fold(1.43, 0.86, 1.01, canvas);
  fold(1.47, 0.91, 1.05, fray);
  const tab = fold(1.79, 0.94, 1.08, tape);
  fold(1.81, 0.83, 0.97, fray);
  // The radius and ulna diverge, with the flexor belly rising on one side.
  fold(1.89, 0.84, 0.98, tan);
  const belly = (1.89 + (length > 8 ? length*0.415 : length*0.61)) / 2;
  const muscle = (t: number, d: number, w: number, offset: number) =>
    fold(1.89 + (belly-1.89)*t, d, w, skin, offset);
  muscle(0.18, 0.87, 1.01, -0.024);
  if (m.rich) muscle(0.32, 0.94, 1.07, 0.02);
  muscle(0.5, 1.01, 1.14, 0.038);
  if (m.fine) muscle(0.63, 1.13, 1.21, 0.07);
  muscle(0.83, 1.21, 1.31, 0.095);
  muscle(1, 1.22, 1.34, 0.1);
  const hem = fold(belly+0.03, 1.45, 1.53, cut, 0.08);
  fold(belly+0.16, 1.53, 1.6, cuff, 0.07);
  if (m.rich) fold(belly+0.34, 1.56, 1.63, coat);
  fold(belly+0.56, 1.4, 1.5, cuff);
  if (m.fine) fold(belly+0.63, 1.39, 1.48, cut);
  fold(belly+0.8, 1.5, 1.59, coat);
  if (rolled) {
    // Loose fabric gathers under the rolled lip and bunches at the elbow.
    fold(length*0.54,1.54,1.59,coat);
    fold(length*0.58,1.45,1.53,coat);
    fold(length*0.605,1.43,1.51,suede);
    fold(length*0.63,1.53,1.62,cuff);
    fold(length*0.71,1.56,1.63,coat);
    fold(length*0.78,1.5,1.57,coat);
    fold(length*0.815,1.54,1.62,coat);
  }
  if (m.rich) fold(length*0.87, 1.55, 1.66, coat);
  fold(length, 1.64, 1.72, coat);
  const body = m.loft(sections, m.level(10, 14, 22), 0.95, (p, a, i) => {
    if (i >= wrap && i <= tab+1) {
      const tilt = i === wrap ? 2 : i < tab ? 13 : -6;
      p.addScaledVector(axis, tilt*Math.sin(a+0.7));
    } else if (i >= hem-1) {
      const jag = 7*Math.sin(5*a) + 4*Math.cos(9*a);
      const falloff = i === sections.length-1 ? 0 : 1;
      p.addScaledVector(axis, falloff*(jag + 10*Math.cos(a+0.85*i)));
      if (i > hem+2 && falloff) {
        p.addScaledVector(across, 9*Math.sin(4*a-0.6*i));
        p.addScaledVector(up, 11*Math.cos(5*a+0.7*i));
      }
    } else if (i > tab+1) {
      const t = (i-tab-1)/(hem-tab-2);
      p.addScaledVector(across, r*Math.sin(t*Math.PI)*0.062);
      p.addScaledVector(up, 3*Math.sin(t*Math.PI)*Math.cos(3*a+t));
    }
  });

  // Angle the fastening toward the player. The left wrist turns farther
  // outward in a brace than the trigger wrist.
  const angle = length > 8 ? -0.47 : 0;
  const center = body.at(strap, angle).lerp(body.at(wrap-2, angle), 0.5);
  const normal = up.clone().applyAxisAngle(axis, angle), cross = unit(axis, normal);
  m.pad(center, normal, axis, 24, 33, 7, cut, welt, 8);
  m.pad(center.clone().addScaledVector(normal, 7), normal, axis, 12, 16, 4, oxide, brass, 6);
  // Loose end of the bandage. Turn up one corner and split it into frays.
  m.patch(body, [
    [wrap+0.2,-0.51,-0.19,1, fray],
    [wrap+1,-0.49,-0.07,2.8, canvas],
    [tab-1,-0.32,0.14,3.4, canvas],
    [tab,-0.14,0.2,5, tape],
    [tab+0.57,-0.08,0.12,12, fray],
  ], 4);
  for (let i = 0; i < 3; i++) {
    const a = angle+0.53+i*0.13;
    m.stroke(cut, body.at(strap, a, 1), body.at(strap+0.75, a+0.21, 0.7), 2.3-i*0.6, 0.34);
  }
  if (m.fine) {
    hardware(m, body, center, normal, cross, axis, angle, strap, wrap);
    tailoring(m, body, tab, hem);
  }
}

// Old clamp with rolled edges, a separate tongue and two strap keepers.
function hardware(m: HandMesh, body: Skin, center: Vector3, normal: Vector3,
  cross: Vector3, axis: Vector3, angle: number, strap: number, wrap: number) {
  const buckle = (d: number, w: number, z = 8) => center.clone().addScaledVector(normal, z)
    .addScaledVector(axis, d).addScaledVector(cross, w);
  for (const sign of [-1,1]) {
    m.stroke(steel, buckle(23*sign, -32), buckle(23*sign, 32), 4.3, 4.3, 8);
    m.stroke(brass, buckle(-23, 32*sign), buckle(23, 32*sign), 4.3, 4.3, 8);
    for (let j = 0; j < 10; j++) {
      const a = angle+sign*(0.53 + j*0.16);
      for (const row of [strap,wrap-3]) {
        m.stroke(thread, body.at(row, a, 0.65), body.at(row+0.14, a+sign*0.09, 0.83), 1.18);
      }
    }
    const a = angle+sign*0.91;
    m.patch(body, [
      [strap-0.5,a-0.07,a+0.07,1, cut],
      [strap,a-0.095,a+0.095,4, steel],
      [wrap-2,a-0.095,a+0.095,5, welt],
      [wrap-1.5,a-0.07,a+0.07,1.5, cut],
    ], 3);
    m.pad(body.at(strap+1.5, a, 4), normal.clone().applyAxisAngle(axis, sign*0.91),
      axis, 6, 6, 2.8, oxide, brass, 8, 1);
  }
  m.stroke(brass, buckle(0,0,11), buckle(0,35,12), 2.9, 2.9, 6);
  m.stroke(steel, buckle(-9,33,9), buckle(9,33,9), 6, 6, 8);
}

function tailoring(m: HandMesh, body: Skin, tab: number, hem: number) {
  const at = (row: number, angle: number, lift = 1.2) => body.at(row, angle, lift);
  // Repair thread crosses the lifted end of the wrap.
  for (let i = 0; i < 3; i++) {
    const a = -0.32+i*0.12;
    m.stroke(fray, at(tab-2,a,3.5), at(tab-1,a+0.1,4), 1.58, 1.3);
    m.stroke(cuff, at(tab-2,a+0.1,3.5), at(tab-1,a,4), 1.28, 1.42);
  }
  for (let i = 0; i < 5; i++) {
    const a = -0.06+i*0.04;
    m.stroke(tape, at(tab+0.52, a, 11), at(tab+0.85+i%3*0.13, a+0.07, 14), 1.75, 0.31);
  }
  // Shadow under the extensor ridge and a few old scuffs on the exposed side.
  const wrist = tab+2;
  for (const side of [-1,1]) {
    m.patch(body, [
      [wrist+0.25,side*0.41,side*0.41+0.04,0.3, tan],
      [wrist+1,side*0.48,side*0.48+0.18,1, tan],
      [wrist+2,side*0.55,side*0.55+0.21,1, tan],
      [wrist+3,side*0.61,side*0.61+0.1,0.85, tan],
      [wrist+3.7,side*0.74,side*0.74+0.02,0.3, tan],
    ], 3);
    for (let j = 0; j < 4; j++) {
      const row = wrist+(side < 0 ? 1.95 : 0.8)+j*0.16, a = (side < 0 ? -1.08 : -0.13)+j*0.085;
      m.stroke(crease, at(row,a), at(row+0.35,a-0.12), 1.05-j*0.2, 0.18);
      m.stroke(blush, at(row+0.06,a), at(row+0.48,a-0.15), 0.95-j*0.18, 0.17);
    }
  }

  // Rolled canvas with a ragged lip and a line of widely spaced repairs.
  for (let i = 0; i < 9; i++) {
    const a = -1.35+i*0.34;
    m.stroke(cut, at(hem+1,a), at(hem+1.85,a+0.16), 3.2, 0.34);
    m.stroke(fray, at(hem+1,a+0.06), at(hem+1.6,a+0.19), 2.4, 0.41);
    const tip = at(hem-1.11-i%3*0.098,a+0.14,15);
    m.stroke(cuff, at(hem,a+0.05), tip, 6.4, 1.7);
    m.stroke(thread, at(hem+2,a), at(hem+2.15,a+0.11), 1.85);
  }
}

// The palm is a fan, widest over the four metacarpal heads. Its broad outside
// plane rolls onto the heel and narrows again at the finger roots.
function palm(m: HandMesh, rows: Span[]) {
  const body = m.loft(rows, m.level(10, 14, 20), 0.75);
  // Wear pad on the heel below the little finger.
  m.patch(body, [
    [1,0.45,0.91,0.5, cut],
    [2,0.29,1.23,5, cut],
    [3,0.41,1.27,7, hide],
    [4,0.66,1.04,5, suede],
    [4.3,0.79,0.95,0.48, cut],
  ], m.fine ? 9 : 5);
  const at = (i: number, a: number, z = 1) => body.at(i, a, z);
  for (let j = 0; j < 3; j++) {
    const a = -0.48 + j*0.44;
    m.stroke(cut, at(2, a), at(3, a+0.2), 2.5, 0.3);
    if (!m.rich) continue;
    m.stroke(welt, at(2, a-0.08), at(3, a+0.1), 2.4, 1);
    m.stroke(cut, at(3, a+0.2), at(4, a+0.04), 1.6, 0.2);
  }
  if (m.fine) {
    // Reinforce the outside edge where the glove rubs against the fore-end.
    m.patch(body, [
      [1.35,-1.02,-0.94,0.09, cut],
      [2,-1.24,-0.62,4, cut],
      [3,-1.34,-0.55,5, welt],
      [4,-1.31,-0.69,4, hide],
      [4.55,-1.12,-0.98,0.1, cut],
    ], 6);
    for (const sign of [-1,1]) {
      for (let j = 0; j < 10; j++) {
        const i = 1.1+j*0.34, a = 0.9*sign;
        const lift = i > 1.68 && i < 4.3 ? (sign < 0 ? 5.2 : 6.4) : 1.05;
        m.stroke(thread, at(i,a,lift), at(i+0.17,a+0.03,lift), 1.05);
      }
    }
  }
  return body;
}

// Fill the thenar mound between the wrist and the opposed thumb. The grain,
// stitched dart and narrow row of hatching follow the diagonal pull of the hide.
function web(m: HandMesh, spans: Span[]) {
  const flap = m.loft(spans, m.level(8, 10, 16), 0.91);
  const at = (t: number, a: number, h = 0.85) => flap.at(t, a, h);
  for (let j = 0; j < 3; j++) {
    const start = 0.93+j*0.14;
    m.stroke(cut, at(start, -0.64+j*0.22), at(start+0.57, -0.26+j*0.17), 2.35-j*0.39, 0.3);
  }
  if (m.rich) {
    m.patch(flap, [
      [1.24, 0.24, 0.32, 0.5, cut],
      [2.06, 0.04, 0.21, 1.72, cut],
      [2.96, -0.15, 0.01, 1.5, welt],
      [3.78, -0.08, 0.04, 0.34, scuff],
    ], 2);
  }
  if (!m.fine) return;
  for (let j = 0; j < 4; j++) {
    const a = -0.85-j*0.106;
    m.stroke(cut, at(2.21,a), at(2.72-j*0.048,a+0.32), 1.8, 0.22);
    m.stroke(welt, at(2.15,a), at(2.51-j*0.049,a+0.29), 1.16, 0.2);
  }
  for (let j = 0; j < 7; j++) {
    const start = 1.68+j*0.28, angle = 0.35-j*0.049;
    m.stroke(thread, at(start, angle), at(start+0.14, angle-0.045), 1.06);
  }
}

export function sculptTriggerHand(k: ScrapKit, revolver: boolean) {
  const m = new HandMesh(k, 1, revolver ? 1.34 : 1);
  forearm(m, v(76,-24,66), v(340,-217,352), 76);
  // From palm heel toward the muzzle, with the thumb web behind the grip.
  palm(m, [
    [v(69,-20,103), v(31,1,0), v(0,-43,0), cut],
    [v(63,-15,81), v(50,3,0), v(3,-63,0), suede],
    [v(73,-10,56), v(47,4,0), v(5,-73,0), hide],
    [v(81,-6,27), v(42,5,0), v(8,-78,0), hide],
    [v(79,-5,0), v(37,6,0), v(9,-79,0), suede],
    [v(76,-3,-22), v(31,4,0), v(6,-73,0), hide],
    [v(73,-2,-36), v(19,1,0), v(2,-59,0), cut],
  ]);
  web(m, [
    [v(94,-13,70), v(0,0,21), v(0,34,0), cut],
    [v(72,0,72), v(0,0,39), v(0,50,0), hide],
    [v(46,9,67), v(0,0,44), v(0,45,0), suede],
    [v(17,18,65), v(0,0,38), v(0,39,0), hide],
    [v(-12,32,68), v(0,0,24), v(0,25,0), suede],
  ]);
  const curl = v(0,-1,0);
  // Reach through the guard above the middle finger, with the last pad
  // resting back against the trigger. The other tips climb around the stock.
  digit(m, [v(84,44,-6),v(79,46,-48),v(55,44,-89),v(21,39,-105),v(-8,39,-90)], curl, 20);
  for (let i = 0; i < 3; i++) {
    const y = 6-35*i;
    const z = (revolver ? -59 : -76) + (revolver ? 0 : i*8);
    const end = m.rich ? [12,6,-8][i] : [7,3,-5][i];
    digit(m, [v(76-i*3,y,-8+i*6), v(65-i*2,y+1,z+20), v(39-i*2,y+1,z),
      v(-37,y+2,z+8), v(-56+i,y+9-i,-8+end)], curl, [20.5,19,17.5][i]);
  }
  digit(m, [v(72,13,65), v(29,24,75), v(-16,30,69), v(revolver ? -48 : -54,35,52),
    v(revolver ? -47 : -61,42,revolver ? -4 : -5)], v(0,1,0), 26, true);
  return m.finish();
}

export function sculptSupportHand(k: ScrapKit, side: -1 | 1) {
  const m = new HandMesh(k, side);
  forearm(m, v(104,-104,45), v(side < 0 ? 643 : 475,-770,720), 84);
  const r = 59;
  // Fan out from the wrist into the hollow under the handguard. Here the
  // width axis is +Z, so the index sits furthest from the player.
  palm(m, [
    [v(r+20,6,6), v(16,0,0), v(0,0,44), suede],
    [v(r+24,-18,4), v(35,-3,0), v(0,0,71), hide],
    [v(r+21,-43,1), v(40,-11,0), v(0,4,86), suede],
    [v(r+6,-68,1), v(38,-27,0), v(0,5,97), hide],
    [v(r-14,-r-6,-1), v(23,-36,0), v(0,7,97), hide],
    [v(r-37,-r-17,-3), v(10,-36,0), v(0,7,90), suede],
    [v(r-57,-r-20,-4), v(0,-23,0), v(0,7,77), cut],
  ]);
  web(m, [
    [v(r+30,-96,52), v(27,0,22), v(36,0,-44), cut],
    [v(r+31,-68,44), v(39,0,34), v(45,0,-52), suede],
    [v(r+28,-37,37), v(37,0,33), v(40,0,-47), hide],
    [v(r+26,-6,26), v(30,0,24), v(29,0,-36), hide],
    [v(r+21,20,14), v(22,0,18), v(20,0,-26), suede],
  ]);
  for (let i = 0; i < 4; i++) {
    // A slight fan leaves room for the middle finger on the near grip,
    // especially when it slides forward for a one-handed guard.
    const z = -68 + i*45 - (side > 0 ? [0,5,1,0][i] : 0);
    const height = m.rich ? [52,64,53,32][i] : [50,59,51,36][i];
    const depth = 77;
    const tip = 60;
    digit(m, [v(r-25,-depth,z), v(-19,-depth-4,z-2), v(-r-6,-depth*0.65,z-4),
      v(-r-22,3-i*3,z-6+i*2), v(-tip-10,height,z-3-i*2)], v(0,0,1), [23.5,24.5,23,20.5][i]);
  }
  digit(m, [v(90,-59,50), v(99,-9,38), v(96,24,6), v(86,47,-37), v(73,50,-87)],
    v(0,-0.84,-0.54), 30, true);
  return m.finish();
}

// Resting rotation is shared with the one-handed grip transition. The
// lighter rigs retain their original mirrored sculpt and sleeve morphs.
export const rearRoll = -55 * Math.PI/180;
export function sculptSpearHand(k: ScrapKit, side: -1 | 1) {
  if (k.machined) return spearCradle(k,side);
  const m = new HandMesh(k, side);
  const rear = side > 0;
  const radius = rear ? 65 : k.enhanced ? 56 : 54;
  const radial = (angle: number, r: number, z = 0) => {
    const a = (rear ? angle : -angle-125)*Math.PI/180;
    return v(r*Math.cos(a), r*Math.sin(a), side*z);
  };
  const at = (angle: number, lift: number, z: number) => radial(angle, radius+lift, z);
  const strap = rear ? v(103,-51,47) : v(94,-90,44);
  // Keep the elbow in frame space. The fist rolls around the shaft, while
  // the arm goes down and out towards its own bottom corner of the screen.
  const elbow = rear ? v(455,-650,544).applyAxisAngle(v(0,0,1),-rearRoll) : v(700,-615,440);
  forearm(m, strap, elbow, 81);
  k.anchor('wrist', side*strap.x, strap.y, strap.z);
  k.anchor('elbow', side*elbow.x, elbow.y, elbow.z);

  const band = (angle: number, lift: number, z: number, depth: number, width: number, finish: Finish): Span =>
    [at(angle,lift,z), radial(angle,depth), v(0,0,side*width), finish];
  palm(m, [
    band(-24,48,29,19,43,cut), band(-43,44,21,39,68,suede),
    band(-65,39,11,42,86,hide), band(-89,33,5,38,95,hide),
    band(-110,31,2,34,94,suede), band(-128,28,0,29,85,hide),
    band(-141,24,0,19,72,cut),
  ]);
  // The thumb crosses the first finger obliquely and bears on a separate
  // patch of the grip. Its web fills the hollow above the heel of the palm.
  web(m, [
    band(-59,41,27,22,32,cut), band(-45,38,14,37,49,suede),
    band(-28,33,2,35,50,hide), band(-9,31,-16,30,40,hide),
    band(6,27,-33,20,25,suede),
  ]);
  const axis = v(0,0,side);
  for (let i = 0; i < 4; i++) {
    const z = [-65,-20,25,66][i];
    const curl = [0,8,4,-8][i], width = [23,24,22.5,21][i];
    const pad = [15,17.5,16,16][i];
    digit(m, [at(-118+i*3,29,z), at(-151+i*2,26,z-3), at(-185,23,z-4),
      at(-222-curl,pad,z-2), at(-252-curl,pad-7,z+2+i)], axis, width);
  }
  digit(m, [at(-36,39,24), at(-6,34,-5), at(20,30,-37),
    at(49,23,-57), at(69,10,-77)], v(-0.43,0.22,side), 28, true);
  return m.finish();
}

// The rolled shirt continues across the elbow. Round off the overlap so the
// forearm can swing past the sleeve without exposing a flat cut at the joint.
function spearSleeve(k: ScrapKit, wrist: Vector3) {
  const arm = k.moving('forearm',wrist.x,wrist.y,wrist.z);
  const lower = new HandMesh(arm,1);
  forearm(lower,v(0,0,0),v(0,0,FOREARM_MM),81,true);
  lower.finish();
  arm.anchor('elbow',0,0,FOREARM_MM);
  const sleeve = arm.moving('upper-arm',0,0,FOREARM_MM);
  const m = new HandMesh(sleeve,1);
  const band = (z: number, r: number, finish: Finish): Span =>
    [v(0,0,z),v(r,0,0),v(0,r*0.95,0),finish];
  const cloth = m.loft([
    band(-129,33,coat), band(-104,88,coat), band(-66,122,cuff), band(-21,140,coat),
    band(43,142,coat), band(68,134,cut), band(87,147,cuff), band(116,153,coat),
    band(185,142,coat), band(225,151,cuff), band(259,155,coat), band(389,163,coat),
    band(537,164,coat), band(587,169,cuff), band(672,162,coat), band(UPPER_ARM_MM,155,coat),
  ],22,0.96,(p,a,i) => {
    if (i < 4 || p.z === UPPER_ARM_MM) return;
    p.z += Math.sin(a*3+i*0.67)*7 + Math.cos(a+0.45*i)*19;
    p.y += 5*Math.sin(a*5+i*0.34);
  });
  for (let i=4; i<14; i++) {
    m.stroke(cuff,cloth.at(i,0.64,2),cloth.at(i+1,0.64,2),3.4);
    m.stroke(fray,cloth.at(i,0.68,3),cloth.at(i+0.31,0.68,3),1.3);
  }
  m.finish();
  sleeve.anchor('shoulder',0,0,UPPER_ARM_MM);
}

// Let the back of the glove turn out of the palm and round over the
// wrist before it disappears beneath the moving cuff. The little-finger
// edge travels farther around this bend than the thumb-side crease.
function spearWrist(m: HandMesh, rear: boolean, orient: (p: Vector3) => Vector3) {
  const wrist = rear ? v(199,-26,88) : v(131,-99,79);
  const curve = new CatmullRomCurve3(rear ? [
    v(64,-76,12),v(102,-53,19),v(145,-30,33),v(176,-21,56),wrist,v(217,-43,114),
  ] : [
    v(32,-86,6),v(70,-84,14),v(95,-84,27),v(116,-89,52),wrist,v(151,-115,100),
  ]);
  const section = (t: number, depth: number, breadth: number, finish: Finish): Span => {
    const along = curve.getTangent(t);
    const across = unit(along,v(0.3+t*0.5,-1,0));
    const back = unit(across,along);
    return [orient(curve.getPoint(t)),orient(back.multiplyScalar(depth)),
      orient(across.multiplyScalar(breadth)),finish];
  };
  const shell = m.loft([
    section(0,26,54,suede), section(0.13,37,79,hide),
    section(0.27,44,84,hide), section(0.42,48,83,hide),
    section(0.53,51,79,hide), section(0.64,56,74,suede),
    section(0.73,58,71,hide), section(0.8,55,68,hide),
    section(0.91,46,56,suede), section(1,32,42,suede),
  ],20,0.87);
  // A shaped gusset over the prominent outer edge. Run the welt and
  // stitching down the bend, fading into the leather under the strap.
  m.patch(shell,[
    [1.3,-1.68,-1.46,0.5,cut], [2.2,-2.08,-1.04,2.4,cut],
    [3.5,-2.17,-0.86,4.7,welt], [5,-2.08,-0.74,5.3,hide],
    [6.4,-1.93,-0.88,3.2,hide], [7.1,-1.63,-1.27,0.6,suede],
  ],8);
  for (let i=0; i<10; i++) {
    const row = 2.36+i*0.38;
    m.stroke(thread,shell.at(row,-1.85,5),shell.at(row+0.21,-1.82,5.4),1.14);
  }
  for (let i=0; i<3; i++) {
    const a = -0.53+i*0.36;
    m.stroke(welt,shell.at(2,a,1),shell.at(3.6,a+0.06,2),2.8,1.8);
    m.stroke(cut,shell.at(3.6,a+0.11,1.6),shell.at(5.3,a+0.14,1),1.48,0.23);
  }
  return orient(wrist);
}

// Draw both palms from the thumb side towards the little-finger edge, in
// section around the actual tube. A left hand mirrors X only: the index and
// thumb of either hand lead along -Z. Undo the frame's resting roll here so
// the five-degree change of grip for the solo stance is still relative to it.
function spearCradle(k: ScrapKit, side: -1 | 1) {
  const m = new HandMesh(k,side), rear = side > 0;
  const r = rear ? 65 : 56;
  const axis = v(0,0,1);
  const orient = (p: Vector3) => rear ? p.applyAxisAngle(axis,-rearRoll) : p;
  const radial = (angle: number, radius: number, z = 0) => {
    const a = angle*Math.PI/180;
    return orient(v(radius*Math.cos(a),radius*Math.sin(a),z));
  };
  const at = (angle: number, lift: number, z: number) => radial(angle,r+lift,z);
  const band = (angle: number, lift: number, z: number, depth: number, width: number, finish: Finish): Span =>
    [at(angle,lift,z), radial(angle,depth), v(0,0,width), finish];
  const mark = (name: string, p: Vector3) => k.anchor(name,side*p.x,p.y,p.z);
  const wrist = spearWrist(m,rear,orient);
  mark('wrist',wrist);
  spearSleeve(k,v(side*wrist.x,wrist.y,wrist.z));

  const body = palm(m, rear ? [
    band(2,42,35,24,50,cut), band(-15,45,27,41,73,suede),
    band(-32,43,18,44,90,hide), band(-52,36,9,39,96,hide),
    band(-70,33,4,36,94,suede), band(-88,30,0,31,87,hide),
    band(-101,27,0,22,76,cut),
  ] : [
    band(-18,42,17,24,50,cut), band(-36,44,14,41,73,suede),
    band(-54,42,9,44,90,hide), band(-73,36,4,39,96,hide),
    band(-91,33,2,36,94,suede), band(-109,30,0,31,87,hide),
    band(-124,27,0,22,76,cut),
  ]);
  mark('palm',body.at(4,0));
  web(m, [
    band(-55,43,20,24,-39,cut), band(-36,40,12,42,-65,suede),
    band(-14,40,5,42,-65,hide), band(5,38,rear ? 8 : -14,38,-54,hide),
    band(22,32,rear ? -2 : -29,29,-36,suede),
  ]);
  // The lead glove cups the tube from below. The back hand closes on the
  // near side, leaving a channel above the first knuckle for the thumb.
  const names = ['index','middle','ring','little'];
  for (let i=0; i<4; i++) {
    const z = [-65,-20,25,66][i], width = [23,24,22.5,20.5][i];
    const end = rear ? [-205,-211,-206,-201][i] : [-262,-274,-269,-248][i];
    const finger = rear
      ? [at(-83+3*i,31,z),at(-111+2*i,width-1,z-2),at(-146,width,z-4),
        at((end-146)*0.5,width*0.74,z-1),at(end,width*0.43,z)]
      : [at(-100+3*i,31,z),at(-133+2*i,27,z-2),at(-169,23,z-4),
        at((end-169)*0.5,width*0.86,z-3),at(end,width*0.62,z)];
    if (!i) mark('indexBase',finger[0]);
    mark(names[i]+'Tip',finger[4]);
    digit(m,finger,axis,width);
  }
  const thumb = rear
    ? [at(-4,30,21),at(32,34,-2),at(63,27,-31),at(87,20.5,-60),at(99,16,-104)]
    : [v(87,-47,14),v(88,-7,-6),v(76,27,-29),v(59,53,-54),v(46,93,-77)];
  mark('thumbBase',thumb[0]);
  mark('thumbTip',thumb[4]);
  digit(m,thumb,orient(rear ? v(0.67,0.06,-1) : v(0.38,-0.44,-0.78)),29,true);
  return m.finish();
}
