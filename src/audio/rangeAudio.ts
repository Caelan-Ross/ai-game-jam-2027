import { FIXED_HZ } from '../sim/types';
import { BOLT_CYCLE } from '../sim/weapons/boltCycle';

// Bake each recipe on first use. One source carries all its sample-aligned
// parts, including the two canyon returns. Times are milliseconds.
const FRAMES_PER_MS = 48;
const RATE = FRAMES_PER_MS * 1000;
const RADIANS = 2 * Math.PI / RATE;
const RETURN_GAIN = 10 ** (-14 / 20);

interface Layer {
  at: number;
  duration: number;
  level: number;
  sample: (frame: number) => number;
  attack?: number;
  decayDb?: number;
}

function noise(seed: number) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 0x80000000 - 1;
  };
}

// Normalized biquad coefficients. Each instance keeps its own delay line.
function filter(type: 'band' | 'low' | 'high' | 'peak', hz: number, q = Math.SQRT1_2, db = 0) {
  const cos = Math.cos(hz * RADIANS);
  const alpha = Math.sin(hz * RADIANS) / (2 * q);
  const gain = 10 ** (db / 40);
  const a0 = 1 + alpha / gain;
  const a1 = -2 * cos / a0;
  const a2 = (1 - alpha / gain) / a0;
  // Compensate bandpass noise for the lower energy in narrower bands.
  const [b0, b1, b2] = (type === 'band' ? [Math.sqrt(alpha * a0), 0, -Math.sqrt(alpha * a0)]
    : type === 'high' ? [(1 + cos) / 2, -1 - cos, (1 + cos) / 2]
    : type === 'low' ? [(1 - cos) / 2, 1 - cos, (1 - cos) / 2]
    : [1 + alpha * gain, -2 * cos, 1 - alpha * gain]).map(b => b / a0);
  let z1 = 0, z2 = 0;
  return (x: number) => {
    const y = b0 * x + z1;
    z1 = b1 * x - a1 * y + z2;
    z2 = b2 * x - a2 * y;
    return y;
  };
}

function band(at: number, duration: number, hz: number, level: number, attack = 0.4, q = 0.8): Layer {
  const white = noise(hz * 101 + at);
  const bp = filter('band', hz, q);
  return { at, duration, level, attack, sample: () => bp(white()) };
}

function punch(at: number, duration: number, startHz: number, endHz: number, level: number): Layer {
  let phase = 0;
  const fall = Math.exp(-8 / (duration * FRAMES_PER_MS));
  let bend = startHz - endHz;
  return { at, duration, level, sample() {
    phase += (endHz + bend) * RADIANS;
    bend *= fall;
    return Math.sin(phase);
  } };
}

// A short strike excites a feedback comb. Sample delays let small parts ring
// above 1 kHz, even when the whole period fits inside a single Web Audio block.
function steel(at: number, duration: number, hz: number, level: number): Layer {
  const line = new Float32Array(Math.round(RATE / hz));
  const white = noise(hz + at);
  const feedback = Math.exp(-2 * line.length / (duration * FRAMES_PER_MS));
  let sum = 0;
  for (let i = 0; i < line.length; i++) {
    line[i] = white();
    sum += line[i];
  }
  for (let i = 0; i < line.length; i++) line[i] -= sum / line.length;
  let previous = line[line.length - 1];
  return { at, duration, level, sample(frame) {
    const index = frame % line.length;
    const ring = line[index];
    line[index] = feedback * (ring * 0.9 + previous * 0.1);
    previous = ring;
    return ring;
  } };
}

function latch(at: number, hz: number, level: number): Layer[] {
  return [
    band(at, 13, 3900, level),
    steel(at, 54, hz, level * 0.75),
    punch(at + 8, 32, hz * 1.8, hz * 0.72, level * 0.4),
  ];
}

function body(hz: number, duration: number, level: number, q: number): Layer {
  const layer = band(1, duration, hz, level, 0.7, q);
  return { ...layer, decayDb: 36, sample: i => Math.tanh(2.4 * layer.sample(i)) };
}

function heavy(subMs: number): Layer[] {
  const crack = band(0, 12, 2100, 1, 0.3, 1.2);
  let phase = 0;
  return [
    // Hard waveshaping belongs to the noise exciter, before its envelope.
    { ...crack, decayDb: 40, sample: i => Math.max(-1, Math.min(1, 3 * crack.sample(i))) },
    { at: 1, duration: subMs, level: 0.475, attack: 2, decayDb: 34, sample(i) {
      const bend = Math.max(0, 1 - i / (55 * FRAMES_PER_MS));
      phase += (58 + 77 * bend ** 3) * RADIANS;
      const sine = Math.sin(phase);
      return 0.8 * sine + 0.2 * Math.asin(sine) * 2 / Math.PI;
    } },
    body(260, 120, 0.38, 1.4),
  ];
}

function rapid(hz: number, duration: number, breechHz: number, breechMs: number): Layer[] {
  let phase = 0;
  return [
    { at: 0, duration: 40, level: 0.57, sample(i) {
      phase += (320 - 100 * i / (40 * FRAMES_PER_MS)) * RADIANS;
      return Math.sin(phase);
    } },
    // A short recoil resonance survives the high-pass without a sustained sub tail.
    { ...punch(0, 54, 83, 68, 0.675), attack: 6, decayDb: 23 },
    body(hz, duration, 0.61, 1.3),
    { ...band(0, breechMs, breechHz, 0.76, 0.25, 2.2), decayDb: 42 },
    steel(1, breechMs, breechHz, 0.35),
  ];
}

const shots = {
  boltShot: () => heavy(185),
  pileShot: () => [
    // The die strikes, both press rails ring, then the relief valve spits
    // and exhales until the return spring takes the load.
    ...heavy(244), band(0, 5, 5300, 0.74, 0.09, 1.4), steel(1, 99, 343, 0.36),
    steel(3, 187, 669, 0.26), steel(7, 72, 1920, 0.19), punch(5, 144, 86, 56, 0.093),
    band(49, 47, 5800, 0.2, 3), band(55, 372, 3250, 0.14, 27), band(83, 353, 775, 0.084, 61), band(274, 126, 4770, 0.077, 49),
    ...latch(362, 310, 0.21),
  ],
  slag_three: () => [
    // Broad, short iron fracture over a slower chamber bloom. The cylinder
    // locks back into its detent well after the recoil has peaked.
    ...heavy(190), band(0, 7, 3670, 0.65, 0.12, 1.7), steel(1, 69, 908, 0.405),
    body(243, 149, 0.275, 2.4), steel(7, 188, 460, 0.26), ...latch(262, 568, 0.25),
  ],
  gate_six: () => [
    band(0, 20, 4350, 0.61), body(490, 92, 0.33, 1.1), punch(1, 122, 310, 91, 0.43),
    steel(2, 134, 1170, 0.21), ...latch(96, 907, 0.21),
  ],
  ratchetShot: () => [
    ...rapid(360, 65, 2200, 18),
    // The pawl clears the tooth, then snaps back before the next 50 ms pulse.
    band(0, 6, 4600, 0.42, 0.13), steel(3, 22, 1620, 0.4),
    band(10, 32, 6300, 0.22, 3), steel(22, 18, 3420, 0.33),
    band(29, 8, 3540, 0.41), punch(30, 13, 1870, 743, 0.14),
  ],
  fan_wheel: () => [...rapid(510, 76, 2400, 22), ...latch(34, 1340, 0.23)],
  flash_drum: () => [
    ...rapid(415, 85, 2300, 25), ...latch(27, 1030, 0.23), ...latch(63, 810, 0.19), ...latch(106, 654, 0.15),
  ],
};
type ShotId = keyof typeof shots;

// Close contact: a short noise impulse and two independently damped,
// inharmonic modes. The smaller, higher mode dies first.
function contact(at: number, hz: number, level: number, duration = 18): Layer[] {
  return [
    { ...band(at, 5, 4250 + hz, level, 0.09, 1.4), decayDb: 34 },
    { ...punch(at, duration, hz, hz, level * 0.69), attack: 0.12, decayDb: 37 },
    { ...punch(at, duration / 2, hz * 2.63, hz * 2.63, level * 0.43), attack: 0.08, decayDb: 42 },
  ];
}

function slide(at: number, duration: number, hz: number, level: number): Layer[] {
  const grit = band(at, duration, hz * 3.7, level * 0.61, duration * 0.37, 1.6);
  return [
    band(at, duration, hz, level, duration * 0.48, 2.1),
    { ...grit, sample: i => grit.sample(i) * (0.72 + 0.28 * Math.sin(i * RADIANS * 87)) },
  ];
}

function boltAction(): Layer[] {
  const ms = (tick: number) => tick * 1000 / FIXED_HZ;
  const lift = ms(BOLT_CYCLE.liftStart), open = ms(BOLT_CYCLE.unlocked);
  const eject = ms(BOLT_CYCLE.ejected), forward = ms(BOLT_CYCLE.returnStart);
  const chamber = ms(BOLT_CYCLE.chambered), lock = ms(BOLT_CYCLE.locked);
  return [
    ...contact(0, 2860, 0.45, 11),
    ...contact(lift, 1450, 0.19), ...contact(open, 720, 0.34, 34),
    ...slide(open, eject - open, 1100, 0.062),
    ...contact(eject, 3210, 0.25, 96), steel(eject, 116, 4390, 0.12),
    ...contact(forward, 890, 0.16), ...slide(forward, chamber - forward, 761, 0.055),
    ...contact(chamber, 419, 0.37, 42), punch(chamber + 2, 50, 382, 174, 0.16),
    ...contact(lock, 1730, 0.35), steel(lock + 4, 36, 742, 0.21),
  ];
}

// Hammer face just before the report, then a lighter indexing tooth
// ahead of each cylinder's existing detent.
function cylinder(hz: number, tick: number, stop: number): Layer[] {
  return [
    ...contact(0, 2630, 0.31, 9), ...contact(3, 570, 0.34, 19),
    ...contact(tick, hz * 1.83, 0.21, 12), ...contact(stop, hz, 0.27, 21),
  ];
}

const mechanisms: Record<ShotId, () => Layer[]> = {
  boltShot: boltAction,
  ratchetShot: () => [
    { ...punch(4, 29, 1980, 3310, 0.09), attack: 2 },
    ...contact(6, 1600, 0.32, 9), ...contact(20, 2040, 0.29, 10), ...contact(35, 1180, 0.36, 11),
  ],
  pileShot: () => [
    ...slide(29, 151, 463, 0.08), ...contact(178, 357, 0.45, 58),
    steel(179, 128, 955, 0.16), band(192, 161, 6650, 0.063, 6, 1.7),
    ...contact(362, 547, 0.36, 40),
  ],
  gate_six: () => cylinder(907, 72, 100),
  fan_wheel: () => [
    ...cylinder(1340, 24, 38), ...contact(54, 2300, 0.17, 11),
    { ...punch(17, 68, 2010, 633, 0.095), attack: 12 }, ...slide(18, 66, 1390, 0.06),
  ],
  slag_three: () => [
    ...cylinder(568, 219, 266), ...contact(273, 329, 0.38, 43), punch(274, 60, 325, 143, 0.17),
  ],
  flash_drum: () => cylinder(810, 49, 67),
};

interface Gun {
  peak: number;
  drive: number;
  attackBoost: number;
  leadMs?: number;
  slapMs?: number;
  highpassHz?: number;
}

const guns: Record<ShotId, Gun> = {
  boltShot: { peak: 0.7, drive: 1.18, attackBoost: 0.37, leadMs: 2, slapMs: 375 },
  pileShot: { peak: 0.72, drive: 1.28, attackBoost: 0.59, slapMs: 400 },
  slag_three: { peak: 0.724, drive: 1.27, attackBoost: 0.18, leadMs: 4, slapMs: 412 },
  gate_six: { peak: 0.58, drive: 1.15, attackBoost: 0.22, leadMs: 4 },
  ratchetShot: { peak: 0.455, drive: 0.92, attackBoost: 0.39, highpassHz: 137 },
  fan_wheel: { peak: 0.58, drive: 1.02, attackBoost: 0.16, leadMs: 4, highpassHz: 120 },
  flash_drum: { peak: 0.55, drive: 0.95, attackBoost: 0.16, leadMs: 4, highpassHz: 130 },
};

function eject(): Layer[] {
  return [0, 54, 121, 170].flatMap((at, i) => {
    const hz = [2700, 4100, 5500, 2700][i];
    return [
      band(at, 7, hz, i === 0 ? 0.54 : 0.3, 0.15, 1.6),
      { at, duration: 38, level: 0.18, decayDb: 44,
        sample: (j: number) => Math.sin(j * hz * RADIANS) * Math.cos(j * 347 * RADIANS) },
    ];
  });
}

function seat(): Layer[] {
  return [band(0, 7, 3800, 0.58, 0.15, 2), steel(1, 26, 1900, 0.19),
    { ...punch(2, 58, 740, 680, 0.27), decayDb: 38 }];
}

function rack(): Layer[] {
  return [198, 245, 299, 350].flatMap((at, i) => [
    band(at, 8, 3100 + 240 * i, i === 3 ? 0.48 : 0.21, 0.15),
    { ...steel(at, i === 3 ? 68 : 23, 1130 + 321 * i, i === 3 ? 0.34 : 0.17), decayDb: 36 },
  ]);
}

function sweep(t: number, start: number, middle: number, end: number) {
  return t < 0.5 ? start + (middle - start) * 2 * t : middle + (end - middle) * (2 * t - 1);
}

function airCut(): Layer {
  const white = noise(957);
  let low = 0, bp = 0;
  return { at: 0, duration: 120, level: 0.7, attack: 56, sample(i) {
    // State-variable bandpass keeps its history as the center moves.
    const f = 2 * Math.sin(Math.PI * sweep(i / (120 * FRAMES_PER_MS), 400, 1800, 300) / RATE);
    low += f * bp;
    bp += f * (white() - low - 0.68 * bp);
    return bp;
  } };
}

function ricochet(peak: number): Layer {
  let phase = 0;
  return { at: 22, duration: 172, level: peak * RETURN_GAIN, attack: 1, sample(i) {
    const t = i / (172 * FRAMES_PER_MS);
    phase += sweep(t, 3800, 1400, 2600) * RADIANS;
    return Math.sin(phase + 1.45 * (1 - t) * Math.sin(i * 873 * RADIANS));
  } };
}

function leather(hz: number, level: number): Layer[] {
  return [band(0, 97, hz, level, 21, 1.6), band(16, 63, hz * 2.6, level * 0.46, 15, 2.3)];
}

function boot(at: number, level: number, roll: number): Layer[] {
  // Heel, weight through the tread, then separate grains as the toe loads.
  return [
    { ...punch(at, 114, 133, 69, level), attack: 3, decayDb: 32 },
    band(at, 84, 337, level * 0.52, 6, 1.3),
    band(at + roll, 94, 560, level * 0.39, 12, 1.5),
    ...[5, 13, 26, roll, roll + 12, roll + 27].map((offset, i) =>
      band(at + offset, 21, 730 + i * 116, level * 0.31, 2.5, 1.7)),
  ];
}

// The valve and ignition play once. Only the turbulent plume loops, with
// an equal-power crossfade into the 50 ms immediately before the loop start.
const FLAME_START = 320;
const FLAME_END = 1690;

function flamePulse(): Layer[] {
  const layers = [
    ...latch(0, 1220, 0.22), band(1, 148, 6500, 0.29, 4), band(3, 158, 3540, 0.17, 9),
    band(26, 41, 2260, 0.23, 0.4), band(28, 201, 370, 0.39, 8),
    { ...punch(29, 183, 182, 55, 0.31), attack: 9 },
    band(33, 220, 119, 0.31, 15),
  ];
  // Fuel droplets break up in uneven clusters, independent of damage ticks.
  const random = noise(9511);
  for (let at = 80; at < FLAME_END - 25; at += Math.round(48 + 39 * random())) {
    const level = 0.14 + 0.10 * random();
    layers.push(band(at, 17, 1600 + 850 * random(), level, 0.2, 1.3),
      band(at + 3, 8, 4980, level * 0.72, 0.12));
  }
  return layers;
}

function burn(data: Float32Array) {
  const gas = noise(811), fuel = noise(733), flutter = noise(397);
  const rumble = filter('band', 128, 1.2), roar = filter('band', 390, 0.82);
  const shear = filter('band', 2040, 0.75), hiss = filter('band', 6120, 1.1);
  const billow = filter('band', 7), sputter = filter('band', 36);
  for (let i = 26 * FRAMES_PER_MS; i < data.length; i++) {
    const pressure = 1 + 0.26 * billow(flutter()) + 0.15 * sputter(flutter());
    const air = gas(), fire = fuel();
    const body = 0.19 * rumble(fire) + 0.17 * roar(fire);
    const jet = 0.071 * shear(air) + 0.046 * hiss(air);
    const rise = Math.min(1, (i / FRAMES_PER_MS - 26) / 54);
    data[i] += rise * (pressure * body + jet);
  }
  const end = FLAME_END * FRAMES_PER_MS, fade = 50 * FRAMES_PER_MS;
  for (let i = 0; i < fade; i++) {
    const angle = i * Math.PI / (2 * fade);
    data[end - fade + i] = Math.cos(angle) * data[end - fade + i] +
      Math.sin(angle) * data[FLAME_START * FRAMES_PER_MS - fade + i];
  }
}

function hookRip(): Layer[] {
  // Tear at tick 78, recoil for five ticks, then wind into the cradle at 180.
  const layers = [
    punch(0, 148, 265, 63, 0.48), steel(0, 302, 438, 0.41), band(0, 48, 3610, 0.48),
    band(4, 143, 1350, 0.24, 19, 3), steel(12, 172, 1106, 0.38),
    ...[9, 21, 27, 49, 74].map((at, i) => steel(at, 97, 2223 - 285 * i, 0.29)),
    ...latch(1700, 372, 0.41), punch(1701, 127, 192, 67, 0.33), ...latch(1746, 847, 0.19),
  ];
  // The line comes in fastest just after breakaway. Spread out the
  // individual clanks as the winch brakes, then seat the hook at 1.70 s.
  let phase = 0;
  const grind = filter('band',820,1.6), grit = noise(487);
  layers.push({ at: 83, duration: 1617, attack: 58, decayDb: 3, level: 0.087, sample(i) {
    const t = i / (1617 * FRAMES_PER_MS);
    const speed = sweep(t, 278, 206, 98);
    phase += (speed + 16 * grit()) * RADIANS;
    return 0.38 * Math.sin(phase) + 0.19 * Math.sin(phase * 2.05)
      + (0.74 + 0.42 * Math.sin(phase * 0.147)) * grind(grit());
  } });
  const strike = noise(419);
  for (let at = 83; at < 1640; at += Math.round(27 + 62 * (at / 1640) ** 2 + strike() * 5)) {
    const hit = 1 + 0.32 * strike();
    layers.push(steel(at, 74, 855 + Math.round(302 * strike()), 0.17 * hit),
      band(at + 1, 23, 3450, 0.16 * hit), band(at + 7, 28, 439, 0.106 * hit));
  }
  return layers;
}

const rangeCues = {
  ...shots,
  flamePulse,
  flameOff: () => [...latch(0, 768, 0.29), band(2, 207, 5810, 0.32, 7),
    band(9, 246, 2890, 0.23, 23), band(3, 161, 177, 0.14, 6), ...latch(142, 1090, 0.12)],
  ratchetVent: () => [...latch(0, 720, 0.22), band(4, 264, 4700, 0.24, 12), band(17, 227, 1040, 0.13, 28)],
  ratchetJam: () => [
    band(0, 8, 4550, 1.08, 0.08), steel(0, 133, 427, 0.71),
    punch(0, 211, 194, 54, 0.7), steel(2, 90, 1325, 0.49),
    // A broken tooth chatters against its neighbours at falling speed.
    ...[4, 11, 21, 36, 56, 84, 122].map((at, i) => steel(at, 39, 1635 - i * 173, 0.53 - 0.044*i)),
    band(6, 137, 2180, 0.41, 11, 6), band(18, 301, 5310, 0.24, 13),
    ...latch(218, 263, 0.71), punch(218, 91, 142, 63, 0.41),
  ],
  brassClink: () => [steel(0, 113, 3180, 0.13), steel(2, 71, 4360, 0.083), band(0, 8, 5600, 0.099, 0.1)],
  brassSpill: () => [0, 19, 44, 82].flatMap((at, i) =>
    [steel(at, 101, 2570 + i*327, 0.14), band(at, 7, 4700, 0.087, 0.09)]),
  clampStrain: () => [band(0, 164, 937, 0.16, 26, 5), punch(4, 176, 640, 311, 0.09),
    steel(85, 92, 460, 0.19), ...latch(123, 975, 0.11)],
  spearSwing: () => [airCut(), band(0, 120, 390, 0.13, 54)],
  spearHit: () => [punch(0, 134, 247, 68, 0.4), ...latch(0, 596, 0.37), steel(4, 210, 1460, 0.27)],
  spearGuard: () => [band(0, 32, 2810, 0.34), steel(0, 386, 861, 0.46), steel(4, 292, 1421, 0.38)],
  dryClick: () => [...latch(0, 1510, 0.22), ...contact(11, 986, 0.21), ...leather(640, 0.032)],
  adsIn: () => [...leather(670, 0.046), ...contact(56, 1830, 0.12)],
  adsOut: () => [...contact(0, 1240, 0.1), ...leather(481, 0.045)],
  harpoonSeat: () => [...contact(0, 487, 0.38, 38), steel(3, 70, 825, 0.26), ...contact(36, 2320, 0.31)],
  uiDetent: () => [band(0, 8, 3650, 0.07), steel(1, 28, 1810, 0.06)],
  reloadStart: eject,
  roundSeat: seat,
  reloadSeat: () => [...seat(), ...rack()],
  ammoPickup: () => [steel(0, 73, 1710, 0.23), steel(37, 84, 2420, 0.18)],
  pistolPickup: () => [
    punch(0, 74, 401, 123, 0.23), ...latch(0, 988, 0.21),
    ...[13, 25, 47, 81, 92, 108].flatMap((at, i) => [
      steel(at, 105, 2470 + (i % 3) * 523, 0.22), band(at, 7, 5130, 0.14, 0.12),
    ]),
    ...latch(154, 1420, 0.27), steel(156, 144, 3970, 0.23),
  ],
  weaponSwitch: () => [...leather(480, 0.11), ...latch(38, 682, 0.18), ...contact(81, 1510, 0.15)],
  fieldFit: () => [...latch(0, 810, 0.18), ...latch(31, 1290, 0.25)],
  benchClamp: () => [
    ...latch(0, 485, 0.29), band(6, 129, 650, 0.19, 42),
    ...latch(102, 307, 0.43), punch(102, 229, 181, 54, 0.49), steel(106, 275, 618, 0.32),
  ],
  canHit: () => [body(780, 63, 0.24, 0.9), band(0, 22, 4400, 0.25),
    steel(0, 189, 1650, 0.27), steel(31, 157, 1190, 0.19), band(15, 26, 2610, 0.16)],
  metalHit: () => [band(0, 12, 4130, 0.12), steel(0, 97, 2240, 0.14)],
  cansReset: () => [steel(0, 91, 1030, 0.24), steel(49, 114, 1340, 0.21), steel(104, 126, 1840, 0.24)],
  jump: () => [band(0, 117, 393, 0.14, 14), band(5, 87, 1510, 0.08, 19)],
  footstep: () => boot(0, 0.155 * 0.55, 53),
  sprintStep: () => boot(0, 0.224, 32),
  land: () => [...boot(0, 0.33, 42), ...boot(62, 0.28, 35)],
  altHarpoon: () => [...latch(0, 449, 0.41), punch(0, 169, 201, 74, 0.39), band(7, 188, 3270, 0.23, 9)],
  altTowHook: () => [band(0, 210, 718, 0.17, 26), ...latch(0, 684, 0.26), ...latch(76, 823, 0.32)],
  hookTug: () => [punch(0, 202, 226, 66, 0.37), ...latch(2, 498, 0.32),
    band(8, 289, 850, 0.21, 209, 7), ...[42, 99, 148, 193, 228, 251].map(at => steel(at, 78, 405 + at, 0.2))],
  hookRip,
};

// Winches and bells, pressure hoses, heavy rail iron. Each mechanism
// finishes its own phrase before its attack can deal damage.
const annexCues = {
  pipeTell: () => [
    ...latch(0, 541, 0.23), band(8, 395, 2210, 0.13, 131, 3),
    { ...punch(7, 391, 280, 1240, 0.13), attack: 116 },
    ...[0,51,95,134,168,197,221,240].map(t => steel(t, 35, 1940 + t, 0.145)),
  ],
  bellTell: () => [...[0,64,112,148,174,192].map(t => steel(t,46,1184+t*4,0.24)),
    steel(188,235,2166,0.28),band(22,206,2940,0.12,39)],
  poleTell: () => [...latch(0,467,0.3),band(11,420,641,0.31,42,1.6),
    ...latch(240,688,0.3),band(286,271,1774,0.21,52,4),...latch(533,436,0.38)],
  barbTell: () => [band(0,137,1760,0.25,6),...latch(12,980,0.21),
    ...latch(119,464,0.35),steel(147,199,953,0.31)],
  flameTell: () => [band(0, 426, 440, 0.28, 139, 2), band(57, 309, 3460, 0.22, 96, 3),
    punch(204, 166, 238, 74, 0.27), ...latch(266, 819, 0.24)],
  fanTell: () => [band(0,266,1240,0.22,64),...[0,65,130,195,260].map(t=>steel(t,73,2251,0.2)),
    ...latch(313,401,0.25)],
  chokeTell: () => [band(0,502,640,0.26,133,2.5),punch(55,444,90,378,0.22),
    ...latch(356,773,0.37),steel(402,213,486,0.27)],
  punchTell: () => [...latch(0,927,0.36),band(68,116,1860,0.13,8),...latch(167,1216,0.34),
    steel(197,181,2394,0.25)],
  surveyTell: () => [punch(0,166,121,62,0.3),...latch(5,309,0.28),
    { ...punch(79,510,1179,2085,0.15),attack:168 },steel(268,302,3202,0.134)],
  railTell: () => [punch(0, 176, 121, 64, 0.29), ...latch(0, 441, 0.37),
    band(61, 193, 779, 0.22, 47, 4), ...latch(191, 655, 0.4), steel(201, 233, 1526, 0.27)],
  enemyShot: () => [body(421, 123, 0.29, 1.6), band(0, 22, 2100, 0.35),
    punch(1, 168, 240, 69, 0.32), steel(16, 140, 793, 0.2), ...latch(88, 480, 0.15)],
  enemyThrust: () => [band(0,162,524,0.34,34),band(27,105,2807,0.19,29),
    steel(93,186,568,0.36),punch(95,107,216,84,0.25)],
  enemyHook: () => [punch(0,116,387,80,0.34),...latch(0,875,0.28),band(6,236,1847,0.19,18),
    ...[20,48,80,118,161].map(t=>steel(t,24,2124-t,0.16))],
  enemyFlare: () => [band(0, 314, 256, 0.32, 12), band(9, 362, 1840, 0.19, 45), punch(1, 117, 205, 61, 0.27)],
  armorHit: () => [body(663, 87, 0.29, 1.4), ...latch(1, 742, 0.24), steel(0, 105, 1260, 0.15)],
  critPing: () => [punch(0, 104, 661, 109, 0.33), steel(1, 329, 1946, 0.52),
    steel(27, 229, 3058, 0.36), band(0, 14, 4130, 0.23), ...latch(21, 980, 0.23)],
  guardBlock: () => [band(0, 46, 910, 0.23), steel(0, 428, 363, 0.44),
    steel(0, 222, 583, 0.28), punch(4, 172, 288, 84, 0.38)],
  guardBreak: () => [body(387, 130, 0.38, 1.1), ...latch(0, 470, 0.41),
    ...[16,49,72,113,205].map((t,i) => steel(t, 153, 1400-i*245, 0.36-i*0.038))],
  rustTick: () => [band(1, 64, 1315, 0.13), ...[0,16,44].map(t => band(t, 18, 5310-31*t, 0.18))],
  scorchTick: () => [band(0, 169, 4720, 0.15, 12), band(9, 119, 601, 0.15, 16), punch(3, 66, 190, 73, 0.095)],
  shear: () => [steel(0, 267, 2791, 0.37), ...latch(69, 322, 0.31), steel(78, 207, 763, 0.28)],
  collapse: () => [band(4, 203, 1120, 0.18, 16), ...latch(47, 402, 0.18), ...latch(168, 594, 0.27),
    punch(219, 196, 151, 56, 0.43), body(260, 232, 0.19, 1.4), band(211, 316, 311, 0.27, 22),
    ...[208,236,303,378].map((t,i) => steel(t, 124-i*11, 626+i*246, 0.26-i*0.04))],
  salvageClatter: () => [...[0,39,94,146].map((t,i) => steel(t, 126-i*14, 449+i*334, 0.28-i*0.047)),
    ...latch(2, 578, 0.14), band(8, 111, 360, 0.13)],
  salvageTake: () => [...latch(0, 718, 0.24), steel(24, 123, 1211, 0.23), steel(69, 189, 1970, 0.26)],
  hurt: () => [punch(0, 241, 219, 57, 0.43), band(6, 127, 283, 0.27, 7), ...latch(5, 517, 0.13)],
  shutter: () => [band(0, 488, 199, 0.25, 62), band(11, 452, 788, 0.124, 144),
    ...[0,48,102,165,237,318,402].map((t,i) => steel(t, 69, 548-i*38, 0.21)),
    ...latch(461, 309, 0.38), punch(462, 189, 175, 61, 0.33)],
};
const cues = { ...rangeCues, ...annexCues };
export type RangeSoundId = keyof typeof rangeCues;
export type AnnexSoundId = keyof typeof annexCues;
type SoundId = keyof typeof cues;
export type SpatialCue = { pan: number; gain: number };

function add(data: Float32Array, { at, duration, level, sample, attack = 0.25, decayDb }: Layer) {
  const start = Math.round(at * FRAMES_PER_MS);
  const frames = Math.round(duration * FRAMES_PER_MS);
  const rise = attack * FRAMES_PER_MS;
  const fall = decayDb ? 10 ** (-decayDb / (20 * (frames - rise))) : 1;
  let envelope = 1;
  for (let i = 0; i < frames; i++) {
    const gain = i < rise ? i / rise : decayDb ? envelope * Math.min(1, (frames - i) / 48)
      : ((frames - i) / (frames - rise)) ** 2;
    data[start + i] += level * gain * sample(i);
    if (i >= rise) envelope *= fall;
  }
}

function normalize(data: Float32Array, target: number) {
  let peak = 0;
  for (let i = 0; i < data.length; i++) peak = Math.max(peak, Math.abs(data[i]));
  const gain = target / peak;
  for (let i = 0; i < data.length; i++) data[i] *= gain;
}

function render(context: BaseAudioContext, id: SoundId, zingPeak: number) {
  const layers = cues[id]();
  // Give the muzzle crack room before a same-tick trace reaches the target.
  if (id === 'canHit' || id === 'metalHit') {
    for (const layer of layers) layer.at += 12;
  }
  const gun = Object.hasOwn(guns, id) ? guns[id as ShotId] : undefined;
  const slap = gun?.slapMs;
  const action = gun ? mechanisms[id as ShotId]() : [];
  // Make room for the pin/hammer before ignition. Keep the action on
  // the trigger clock and out of both the muzzle drive and canyon returns.
  const lead = gun?.leadMs ?? 0;
  if (lead) for (const layer of layers) layer.at += lead;
  const length = id === 'flamePulse' ? FLAME_END + 1
    : Math.ceil(Math.max(...layers.concat(action).map(l => l.at + l.duration), slap ? slap + 27 : 0, zingPeak ? 194 : 0));
  const buffer = context.createBuffer(slap ? 2 : 1, length * FRAMES_PER_MS, RATE);
  const data = buffer.getChannelData(0);
  for (const layer of layers) add(data, layer);

  if (gun) {
    // Bake an independent asymmetric transfer curve per gun. Overlaps never
    // drive another gun's shaper. A final biquad also removes the small DC bias.
    const eq = filter('peak', 1200, 1, -4.5);
    const hp = filter('high', gun.highpassHz ?? 22);
    for (let i = 0; i < data.length; i++) {
      const x = data[i] * gun.drive;
      const shaped = x >= 0 ? Math.tanh(x) : Math.tanh(1.32 * x) / 1.32;
      const attack = Math.max(0, 1 - (i / FRAMES_PER_MS - lead) / 4);
      data[i] = hp(slap ? eq(shaped) : shaped) * (1 + attack * gun.attackBoost);
    }
    for (const layer of action) add(data, layer);
    normalize(data, gun.peak);
    if (slap) {
      buffer.getChannelData(1).set(data);
      for (const [channel, at] of [18, 27].entries()) {
        const tail = new Float32Array(data.length);
        const lp = filter('low', 2800);
        const diffuse = band(at, slap, 950, 1, 0.8);
        // The short cannon reflects off both walls past the last detent.
        // Let that stereo return survive the 380–412 ms window.
        add(tail, { ...diffuse, decayDb: id === 'slag_three' ? 29 : 42, sample: i => lp(diffuse.sample(i)) });
        normalize(tail, gun.peak * RETURN_GAIN);
        const out = buffer.getChannelData(channel);
        for (let i = 0; i < data.length; i++) out[i] += tail[i];
      }
    }
  } else if (id === 'footstep' || id === 'sprintStep' || id === 'land') {
    const sole = filter('low', 1350);
    for (let i = 0; i < data.length; i++) data[i] = sole(data[i]) * 0.57;
  } else if (id === 'flamePulse') {
    burn(data);
    normalize(data, 0.59);
  } else if (id === 'hookRip') {
    normalize(data, 0.59);
  } else if (id === 'ratchetJam') {
    normalize(data, 0.638);
  } else if (id === 'reloadStart' || id === 'reloadSeat' || id === 'roundSeat') {
    const hp = filter('high', 250);
    const presence = filter('peak', 3350, 1.67, 4);
    for (let i = 0; i < data.length; i++) data[i] = presence(hp(data[i]));
    normalize(data, 0.42);
  } else {
    // Maintain the authored relative levels, leaving room for simultaneous hits.
    for (let i = 0; i < data.length; i++) data[i] *= 0.57;
    if (zingPeak) add(data, ricochet(zingPeak));
  }
  // Release the last millisecond of filter memory to silence.
  for (let channel = 0; channel < buffer.numberOfChannels; channel++) {
    const out = buffer.getChannelData(channel);
    for (let i = 0; i < FRAMES_PER_MS; i++) out[out.length - 1 - i] *= i / FRAMES_PER_MS;
  }
  return buffer;
}

// The offline audition and live range schedule the same buffers, jitter and safety.
export class RangeMix {
  private readonly safety: WaveShaperNode;
  private readonly buffers = new Map<string, AudioBuffer>();
  private readonly voices = new Set<AudioBufferSourceNode>();
  private readonly ambient = new Set<AudioBufferSourceNode>();
  private readonly pitch = noise(104729);
  private readonly impacts = noise(9070);
  private flame?: { voice: AudioBufferSourceNode; gain: GainNode };
  private shotPeak = guns.boltShot.peak;
  private nextContact = 0;
  private stepSide = 1;

  constructor(private readonly context: BaseAudioContext) {
    const ceiling = 10 ** (-1 / 20);
    this.safety = context.createWaveShaper();
    this.safety.curve = Float32Array.from({ length: 8193 }, (_, i) =>
      Math.max(-ceiling, Math.min(ceiling, i / 4096 - 1)));
    this.safety.oversample = '4x';
    this.safety.connect(context.destination);
  }

  // The first stereo recipe can take a frame to bake. Warm one at a time
  // after a gesture if the browser has spare time. Never defer a real shot.
  warmShots() {
    if (!window.requestIdleCallback) return;
    for (const id of ['boltShot', 'pileShot', 'slag_three', 'flamePulse', 'hookRip'] as const) {
      // The first idle deadline often coincides with pointer lock and
      // audio unlock. Retry briefly without stealing time from a busy frame.
      let tries = 12;
      const prepare = (deadline: IdleDeadline) => {
        if (this.context.state === 'closed' || this.buffers.has(id)) return;
        if (this.context.state === 'running' && deadline.timeRemaining() >= 12) {
          this.buffers.set(id, render(this.context, id, 0));
        } else if (--tries) window.requestIdleCallback(prepare);
      };
      window.requestIdleCallback(prepare);
    }
  }

  get flameActive() { return !!this.flame; }

  start(id: SoundId, when = this.context.currentTime, spatial?: SpatialCue) {
    // Damage pulses can arrive together after a slow frame. Keep a single
    // voice until the simulation stops the stream or controls are cleared.
    if (id === 'flamePulse' && this.flame) return false;
    if (id === 'flameOff') {
      if (!this.flame) return false;
      const { voice, gain } = this.flame;
      gain.gain.setTargetAtTime(0, when, 0.009);
      voice.stop(when + 0.06);
      this.flame = undefined;
    }
    const gun = Object.hasOwn(guns, id) ? guns[id as ShotId] : undefined;
    const impact = id === 'canHit' || id === 'metalHit';
    const zingPeak = impact && this.impacts() < -0.6 ? this.shotPeak : 0;
    const key = zingPeak ? id + zingPeak : id;
    let buffer = this.buffers.get(key);
    if (!buffer) {
      buffer = render(this.context, id, zingPeak);
      this.buffers.set(key, buffer);
    }
    const voice = this.context.createBufferSource();
    voice.buffer = buffer;
    // Playback-rate variation moves both pitch and the baked filter centers.
    const step = id === 'footstep' || id === 'sprintStep';
    if (step) {
      // Alternate pitch and heel-to-toe time together without drifting
      // away from the contact tick or adding jitter to the rules clock.
      voice.playbackRate.value = 1 + this.stepSide * (0.07 + this.pitch() * 0.01);
    } else if (id !== 'hookRip' && id !== 'hookTug' && id !== 'boltShot') {
      voice.playbackRate.value = 1 + this.pitch() * (gun?.highpassHz ? 0.06 : 0.02);
    }
    const gain = id === 'flamePulse' ? this.context.createGain() : undefined;
    if (gain) {
      voice.loop = true;
      voice.loopStart = FLAME_START / 1000;
      voice.loopEnd = FLAME_END / 1000;
      voice.connect(gain);
      gain.connect(this.safety);
    } else if (spatial) {
      const balance = this.context.createStereoPanner(), level = this.context.createGain();
      level.gain.value = spatial.gain;
      balance.pan.value = spatial.pan;
      voice.connect(level).connect(balance).connect(this.safety);
    } else voice.connect(this.safety);
    // Reserve room for incoming attacks and the player's own handling noises.
    if (Object.hasOwn(annexCues,id) && !id.endsWith('Tell')) {
      if (this.ambient.size >= 10) {
        const oldest = this.ambient.values().next().value!;
        oldest.stop();
        this.ambient.delete(oldest);
      }
      this.ambient.add(voice);
    }
    voice.onended = () => {
      this.voices.delete(voice);
      this.ambient.delete(voice);
    };
    // A single spread or piercing attack can touch several targets on one tick.
    // Stagger the impacts so identical crunches never sum in phase.
    if (impact || id === 'spearHit') {
      when = Math.max(this.nextContact, when);
      this.nextContact = when + 0.016;
    }
    // The wheel hits its stop just after the last shot clears the chamber.
    // Leave that crack intact instead of summing both attacks on one sample.
    if (id === 'ratchetJam') when += 0.019;
    voice.start(when);
    if (step) this.stepSide *= -1;
    if (gain) this.flame = { voice, gain };
    this.voices.add(voice);
    if (gun) this.shotPeak = gun.peak;
    return true;
  }

  stop() {
    for (const voice of this.voices) voice.stop();
    this.voices.clear();
    this.flame = undefined;
    this.ambient.clear();
    this.nextContact = 0;
  }

  dispose() {
    this.stop();
    this.buffers.clear();
    this.safety.disconnect();
  }
}

export interface RangeAudioOptions {
  muted?: boolean;
}

export class RangeAudio {
  private muted: boolean;
  private context?: AudioContext;
  private mix?: RangeMix;
  private disposed = false;
  private playedCount = 0;
  private latest: SoundId | null = null;
  private latestShot: ShotId | null = null;

  constructor(options: RangeAudioOptions = {}) {
    this.muted = options.muted ?? false;
  }

  get isMuted(): boolean {
    return this.muted;
  }

  get totalPlayed(): number {
    return this.playedCount;
  }

  get lastPlayed(): SoundId | null {
    return this.latest;
  }

  get lastShot(): ShotId | null {
    return this.latestShot;
  }

  get flameActive(): boolean {
    return this.mix?.flameActive ?? false;
  }

  stopFlame(): void {
    if (!this.flameActive) return;
    if (this.context?.state !== 'running') this.mix?.stop();
    else this.play('flameOff');
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (muted) this.mix?.stop();
  }

  toggleMute(): boolean {
    this.setMuted(!this.muted);
    return this.muted;
  }

  async unlock(): Promise<void> {
    if (this.disposed || typeof window === 'undefined') return;
    try {
      const Audio = window.AudioContext ?? (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Audio) return;
      this.context ??= new Audio();
      if (!this.mix) {
        this.mix = new RangeMix(this.context);
        this.mix.warmShots();
      }
      if (this.context.state !== 'running') await this.context.resume();
    } catch {
      // A later gesture can retry if browser policy blocked the context.
    }
  }

  silence() { this.mix?.stop(); }

  play(id: SoundId, spatial?: SpatialCue): boolean {
    if (this.disposed || this.muted || this.context?.state !== 'running' || !this.mix) return false;
    try {
      if (!this.mix.start(id, undefined, spatial)) return false;
      this.playedCount++;
      this.latest = id;
      if (Object.hasOwn(shots, id)) this.latestShot = id as ShotId;
      return true;
    } catch {
      return false;
    }
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.mix?.dispose();
    void this.context?.close().catch(() => {});
  }
}
