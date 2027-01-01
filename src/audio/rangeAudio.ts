// Render each recipe once. One Web Audio source per play keeps the moving parts
// sample-aligned, even during the ratchet's 20 Hz burst. Times below are in ms.
const FRAMES_PER_MS = 32;
const RATE = FRAMES_PER_MS * 1000;
const RADIANS = 2 * Math.PI / RATE;

interface Layer {
  at: number;
  duration: number;
  level: number;
  sample: (frame: number) => number;
  attack?: number;
}

function noise(seed: number) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 0x80000000 - 1;
  };
}

// Band-pass white noise, compensating for the lower energy in narrower bands.
function band(at: number, duration: number, hz: number, level: number, attack = 0.4, q = 0.8): Layer {
  const white = noise(hz * 101 + at);
  const alpha = Math.sin(hz * RADIANS) / (2 * q);
  const gain = Math.sqrt(alpha / (1 + alpha));
  const a = 2 * Math.cos(hz * RADIANS) / (1 + alpha);
  const b = (1 - alpha) / (1 + alpha);
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  return { at, duration, level, attack, sample() {
    const x = white();
    const y = gain * (x - x2) + a * y1 - b * y2;
    x2 = x1;
    x1 = x;
    y2 = y1;
    y1 = y;
    return y;
  } };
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
  // Remove the mean of the strike so the short loop cannot sustain DC.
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
  // Pawl contact, housing ring, then the spring returning under tension.
  return [
    band(at, 13, 3900, level),
    steel(at, 54, hz, level * 0.75),
    punch(at + 8, 32, hz * 1.8, hz * 0.72, level * 0.4),
  ];
}

function blast(duration: number, boreHz: number, crackHz: number, level: number): Layer[] {
  return [
    band(0, 24, crackHz, level),
    band(1, duration * 0.48, boreHz * 9, level * 0.7),
    band(5, duration, boreHz * 2.4, level * 0.48, 4),
    punch(2, duration * 0.8, boreHz * 3.3, boreHz, level * 1.25),
  ];
}

const shots = {
  boltShot: () => [
    ...blast(310, 61, 3300, 0.56), steel(1, 170, 517, 0.35),
    band(194, 125, 1100, 0.15, 24), ...latch(225, 720, 0.32), ...latch(390, 419, 0.42),
  ],
  ratchetShot: () => [
    ...blast(47, 112, 1900, 0.34), steel(0, 29, 890, 0.22), band(12, 60, 5600, 0.21, 6),
  ],
  pileShot: () => [
    ...blast(385, 42, 1380, 0.57), steel(0, 340, 285, 0.52), steel(3, 210, 782, 0.32),
    punch(18, 240, 107, 36, 0.46), band(108, 365, 4250, 0.23, 42), ...latch(362, 310, 0.29),
  ],
  gate_six: () => [
    ...blast(197, 91, 4350, 0.46), steel(2, 163, 1170, 0.26), ...latch(96, 907, 0.19),
  ],
  fan_wheel: () => [
    ...blast(87, 126, 2750, 0.39), ...latch(0, 1340, 0.35), band(42, 29, 1600, 0.23),
  ],
  slag_three: () => [
    ...blast(477, 49, 2280, 0.59), band(34, 505, 170, 0.31, 21),
    steel(7, 221, 460, 0.29), ...latch(262, 568, 0.24),
  ],
  flash_drum: () => [
    ...blast(157, 102, 4980, 0.42), band(7, 183, 1880, 0.25),
    ...latch(27, 1030, 0.28), ...latch(63, 810, 0.23), ...latch(106, 654, 0.17),
  ],
};

const cues = {
  ...shots,
  flamePulse: () => [band(0, 178, 310, 0.21, 18), band(0, 153, 2160, 0.12, 26)],
  ratchetVent: () => [...latch(0, 720, 0.22), band(4, 264, 4700, 0.24, 12), band(17, 227, 1040, 0.13, 28)],
  ratchetJam: () => [
    // Teeth slow and bind, then the mechanism slams shut.
    band(0, 313, 825, 0.32, 38, 3),
    ...[0, 14, 32, 56, 88, 133, 198].map((at, i) => steel(at, 65, 920 - i * 95, 0.39)),
    punch(0, 287, 219, 51, 0.27), ...latch(218, 263, 0.56), punch(218, 91, 142, 63, 0.4),
  ],
  spearSwing: () => [
    band(0, 228, 226, 0.22, 83), band(29, 159, 1890, 0.14, 63),
    band(85, 149, 540, 0.21, 27), steel(94, 124, 384, 0.09),
  ],
  spearHit: () => [punch(0, 134, 247, 68, 0.4), ...latch(0, 596, 0.37), steel(4, 210, 1460, 0.27)],
  spearGuard: () => [band(0, 32, 2810, 0.34), steel(0, 386, 861, 0.46), steel(4, 292, 1421, 0.38)],
  dryClick: () => latch(0, 1510, 0.22),
  reloadStart: () => [...latch(0, 579, 0.24), band(14, 135, 1630, 0.12, 17)],
  reloadSeat: () => [...latch(0, 1017, 0.23), ...latch(41, 508, 0.3)],
  weaponSwitch: () => [band(0, 98, 480, 0.11, 19), ...latch(38, 682, 0.18)],
  fieldFit: () => [...latch(0, 810, 0.18), ...latch(31, 1290, 0.25)],
  benchClamp: () => [
    ...latch(0, 485, 0.29), band(6, 129, 650, 0.19, 42),
    ...latch(102, 307, 0.43), punch(102, 229, 181, 54, 0.49), steel(106, 275, 618, 0.32),
  ],
  canHit: () => [band(0, 26, 4400, 0.18), steel(0, 189, 1650, 0.31), steel(31, 157, 1190, 0.23)],
  cansReset: () => [steel(0, 91, 1030, 0.24), steel(49, 114, 1340, 0.21), steel(104, 126, 1840, 0.24)],
  jump: () => [band(0, 117, 393, 0.14, 14), band(5, 87, 1510, 0.08, 19)],
  land: () => [punch(0, 142, 137, 57, 0.23), band(0, 131, 389, 0.18), band(9, 71, 2780, 0.09)],
  altHarpoon: () => [...latch(0, 449, 0.41), punch(0, 169, 201, 74, 0.39), band(7, 188, 3270, 0.23, 9)],
  altTowHook: () => [band(0, 210, 718, 0.17, 26), ...latch(0, 684, 0.26), ...latch(76, 823, 0.32)],
};

export type RangeSoundId = keyof typeof cues;
type ShotId = keyof typeof shots;

function render(context: AudioContext, layers: Layer[]): AudioBuffer {
  const length = Math.max(...layers.map(layer => layer.at + layer.duration));
  const buffer = context.createBuffer(1, Math.ceil(length * FRAMES_PER_MS), RATE);
  const data = buffer.getChannelData(0);
  for (const { at, duration, level, sample, attack = 0.25 } of layers) {
    const start = at * FRAMES_PER_MS;
    const frames = Math.round(duration * FRAMES_PER_MS);
    const rise = attack * FRAMES_PER_MS;
    for (let i = 0; i < frames; i++) {
      const envelope = i < rise ? i / rise : ((frames - i) / (frames - rise)) ** 2;
      data[start + i] += level * envelope * sample(i);
    }
  }
  return buffer;
}

export interface RangeAudioOptions {
  muted?: boolean;
}

export class RangeAudio {
  private muted: boolean;
  private context?: AudioContext;
  private saturation?: WaveShaperNode;
  private readonly buffers = new Map<RangeSoundId, AudioBuffer>();
  private readonly voices = new Set<AudioBufferSourceNode>();
  private disposed = false;
  private playedCount = 0;
  private latest: RangeSoundId | null = null;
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

  get lastPlayed(): RangeSoundId | null {
    return this.latest;
  }

  get lastShot(): ShotId | null {
    return this.latestShot;
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (muted) this.stopVoices();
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
      if (!this.saturation) {
        // Soft-limit the summed transients and leave headroom for overshoot.
        const drive = this.context.createWaveShaper();
        drive.curve = Float32Array.from({ length: 2049 }, (_, i) => 0.675 * Math.tanh(2.1 * (i / 1024 - 1)));
        drive.oversample = '2x';
        drive.connect(this.context.destination);
        this.saturation = drive;
      }
      if (this.context.state !== 'running') await this.context.resume();
    } catch {
      // A later gesture can retry if browser policy blocked the context.
    }
  }

  play(id: RangeSoundId): boolean {
    const { context, saturation } = this;
    if (this.disposed || this.muted || context?.state !== 'running' || !saturation) return false;
    try {
      let buffer = this.buffers.get(id);
      if (!buffer) {
        buffer = render(context, cues[id]());
        this.buffers.set(id, buffer);
      }
      const voice = context.createBufferSource();
      voice.buffer = buffer;
      voice.playbackRate.value = 0.97 + Math.random() * 0.06;
      voice.connect(saturation);
      voice.onended = () => this.voices.delete(voice);
      voice.start();
      this.voices.add(voice);
      this.playedCount++;
      this.latest = id;
      if (Object.hasOwn(shots, id)) this.latestShot = id as ShotId;
      return true;
    } catch {
      return false;
    }
  }

  private stopVoices(): void {
    for (const voice of this.voices) voice.stop();
    this.voices.clear();
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.stopVoices();
    this.buffers.clear();
    this.saturation?.disconnect();
    void this.context?.close().catch(() => {});
  }
}
