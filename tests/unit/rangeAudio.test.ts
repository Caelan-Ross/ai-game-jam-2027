import { describe, expect, expectTypeOf, it, vi } from 'vitest';
import { RangeAudio, type RangeSoundId } from '../../src/audio/rangeAudio';
import { FIXED_HZ } from '../../src/sim/types';
import { BOLT_CYCLE } from '../../src/sim/weapons/boltCycle';

const SHOTS = ['boltShot', 'ratchetShot', 'pileShot', 'gate_six', 'fan_wheel', 'slag_three', 'flash_drum'] as const;
const OTHER = [
  'flamePulse', 'flameOff', 'hookTug', 'hookRip', 'pistolPickup',
  'ratchetVent', 'ratchetJam', 'spearSwing', 'spearHit', 'spearGuard',
  'adsIn', 'adsOut', 'harpoonSeat', 'sprintStep',
  'dryClick', 'reloadStart', 'reloadSeat', 'weaponSwitch', 'fieldFit', 'benchClamp',
  'canHit', 'metalHit', 'cansReset', 'jump', 'land', 'footstep', 'roundSeat', 'ammoPickup',
  'uiDetent', 'brassClink', 'brassSpill', 'clampStrain', 'altHarpoon', 'altTowHook',
] as const;
const ALL: RangeSoundId[] = [...SHOTS, ...OTHER];
type MissingCue = Exclude<RangeSoundId, typeof SHOTS[number] | typeof OTHER[number]>;

class TestVoice {
  buffer!: { data: Float32Array; channels: Float32Array[]; sampleRate: number };
  playbackRate = { value: 1 };
  loop = false;
  loopStart = 0;
  loopEnd = 0;
  start = vi.fn();
  stop = vi.fn();
  connect = vi.fn();
  onended = vi.fn();
}

function installAudio() {
  const drive = { curve: new Float32Array(), oversample: '', connect: vi.fn(), disconnect: vi.fn() };
  const voices: TestVoice[] = [];
  const context = {
    state: 'running',
    currentTime: 0,
    destination: {},
    createWaveShaper: vi.fn(() => drive),
    createGain: vi.fn(() => ({ gain: { setTargetAtTime: vi.fn() }, connect: vi.fn() })),
    createBuffer: vi.fn((count: number, frames: number, sampleRate: number) => {
      const channels = Array.from({ length: count }, () => new Float32Array(frames));
      return { numberOfChannels: count, data: channels[0], channels, sampleRate, getChannelData: (i: number) => channels[i] };
    }),
    createBufferSource: vi.fn(() => {
      const voice = new TestVoice();
      voices.push(voice);
      return voice;
    }),
    resume: vi.fn(async () => { context.state = 'running'; }),
    close: vi.fn(async () => { context.state = 'closed'; }),
  };
  const AudioContext = vi.fn(function () { return context; });
  vi.stubGlobal('window', { AudioContext });
  return { AudioContext, context, drive, voices };
}

function rms(voice: TestVoice, fromMs: number, toMs: number) {
  const { data, sampleRate } = voice.buffer;
  const start = Math.round(sampleRate * fromMs / 1000);
  const end = Math.round(sampleRate * toMs / 1000);
  return Math.sqrt(data.subarray(start, end).reduce((sum, x) => sum + x * x, 0) / (end - start));
}

function crestDb(voice: TestVoice, ms: number) {
  const { data, sampleRate } = voice.buffer;
  const peak = data.subarray(0, sampleRate * ms / 1000).reduce((p, x) => Math.max(p, Math.abs(x)), 0);
  return 20 * Math.log10(peak / rms(voice, 0, ms));
}

// First differences isolate the sharp mechanical edges over low recoil.
function edge(voice: TestVoice, ms: number) {
  const { data, sampleRate } = voice.buffer;
  const start = Math.round(ms * sampleRate / 1000);
  const frames = sampleRate * 0.002;
  let power = 0;
  for (let i = start; i < start + frames; i++) power += (data[i] - (data[i - 1] ?? 0)) ** 2;
  return Math.sqrt(power / frames);
}

// Goertzel bins for an equal 500 ms window, including silence after each shot.
function subShare({ buffer }: TestVoice) {
  const { sampleRate } = buffer;
  const data = buffer.data.subarray(0, sampleRate / 2);
  let energy = 0;
  for (let hz = 60; hz <= 82; hz += 2) {
    const a = 2 * Math.cos(2 * Math.PI * hz / sampleRate);
    let x = 0, y = 0;
    for (const sample of data) {
      const z = sample + a * x - y;
      y = x;
      x = z;
    }
    energy += x * x + y * y - a * x * y;
  }
  return 2 * energy / (sampleRate / 2 * data.reduce((sum, x) => sum + x * x, 0));
}

describe('RangeAudio', () => {
  it('stays silent without Web Audio and never reports a spurious play', async () => {
    const audio = new RangeAudio();
    await audio.unlock();
    for (const id of ALL) expect(audio.play(id)).toBe(false);
    expect(audio.totalPlayed).toBe(0);
    expect(audio.lastPlayed).toBeNull();
    expect(audio.lastShot).toBeNull();
    audio.dispose();
  });

  it('creates a single graph on gesture and can recover from blocked autoplay', async () => {
    const { AudioContext, context } = installAudio();
    const audio = new RangeAudio();
    expect(audio.play('boltShot')).toBe(false);
    expect(AudioContext).not.toHaveBeenCalled();
    context.state = 'suspended';
    context.resume.mockRejectedValueOnce(new Error('blocked'));
    await audio.unlock();
    expect(audio.play('boltShot')).toBe(false);
    await audio.unlock();
    expect(audio.play('boltShot')).toBe(true);
    expect(context.resume).toHaveBeenCalledTimes(2);
    expect(context.createWaveShaper).toHaveBeenCalledOnce();
    expect(AudioContext).toHaveBeenCalledOnce();
  });

  it('prepares stereo shots only when idle and never spends a play or jitter step to do so', async () => {
    const { context, voices } = installAudio();
    const idle: IdleRequestCallback[] = [];
    window.requestIdleCallback = callback => idle.push(callback);
    const audio = new RangeAudio();
    await audio.unlock();
    idle[0]({ didTimeout: false, timeRemaining: () => 30 });
    idle[1]({ didTimeout: false, timeRemaining: () => 2 });
    expect(context.createBuffer).toHaveBeenCalledOnce();
    expect(audio.totalPlayed).toBe(0);
    expect(voices).toHaveLength(0);
    expect(audio.play('boltShot')).toBe(true);
    expect(context.createBuffer).toHaveBeenCalledOnce();
    // An initially busy deadline left the Pile Driver for a later frame.
    idle.at(-1)!({ didTimeout: false, timeRemaining: () => 20 });
    expect(context.createBuffer).toHaveBeenCalledTimes(2);
    expect(audio.play('pileShot')).toBe(true);
    expect(context.createBuffer).toHaveBeenCalledTimes(2);
    audio.dispose();
    idle[2]({ didTimeout: false, timeRemaining: () => 30 });
    expect(context.createBuffer).toHaveBeenCalledTimes(2);
  });

  it('renders every cue through a unity master below the oversampled safety ceiling', async () => {
    expectTypeOf<MissingCue>().toBeNever();
    const { voices, drive, context } = installAudio();
    const audio = new RangeAudio();
    await audio.unlock();
    expect(drive.connect).toHaveBeenCalledWith(context.destination);
    expect(drive.oversample).toBe('4x');
    expect(drive.curve[0]).toBeCloseTo(-(10 ** (-1 / 20)), 6);
    expect(drive.curve.at(-1)).toBeCloseTo(10 ** (-1 / 20), 6);
    expect(drive.curve[1024]).toBe(-0.75);
    expect(drive.curve[6144]).toBe(0.5);
    expect(drive.curve[Math.floor(drive.curve.length / 2)]).toBe(0);
    expect(drive.curve.every(x => Math.abs(x) < 1)).toBe(true);
    for (const id of ALL) {
      expect(audio.play(id), id).toBe(true);
      const voice = voices.at(-1)!;
      expect(voice.start).toHaveBeenCalledOnce();
      if (id === 'flamePulse') {
        const gain = context.createGain.mock.results[0].value;
        expect(voice.connect).toHaveBeenCalledWith(gain);
        expect(gain.connect).toHaveBeenCalledWith(drive);
      } else expect(voice.connect).toHaveBeenCalledWith(drive);
      const { data } = voice.buffer;
      expect(data.every(Number.isFinite), id).toBe(true);
      expect(data[0]).toBe(0);
      expect(Math.abs(data.at(-1)!), id).toBeLessThan(0.001);
      expect(rms(voice, 0, 100), id).toBeGreaterThan(id === 'uiDetent' ? 0.003 : 0.007);
      expect(audio.lastPlayed).toBe(id);
    }
    expect(audio.totalPlayed).toBe(ALL.length);
    expect(voices).toHaveLength(ALL.length);
  });

  it('ignites once per hold, keeps an uninterrupted plume and hisses off exactly once', async () => {
    const { voices, context } = installAudio();
    const audio = new RangeAudio();
    await audio.unlock();
    expect(audio.flameActive).toBe(false);
    for (let i = 0; i < 20; i++) {
      context.currentTime = i / 10;
      audio.play('flamePulse');
    }
    expect(voices).toHaveLength(1);
    expect(audio.totalPlayed).toBe(1);
    expect(audio.flameActive).toBe(true);
    const [flame] = voices;
    expect(flame.loop).toBe(true);
    expect(flame.loopStart).toBeGreaterThan(0.23);
    const levels = [];
    for (let ms = flame.loopStart * 1000; ms <= flame.loopEnd * 1000 - 25; ms += 25) {
      levels.push(rms(flame, ms, ms + 25));
    }
    expect(Math.min(...levels)).toBeGreaterThan(0.035);
    expect(Math.max(...levels)).toBeGreaterThan(1.6 * Math.min(...levels));
    expect(rms(flame, 29, 93)).toBeGreaterThan(1.3 * rms(flame, 320, 1690));
    const { data, sampleRate } = flame.buffer;
    expect(data[flame.loopEnd * sampleRate - 1]).toBeCloseTo(data[flame.loopStart * sampleRate - 1], 3);
    context.currentTime = 2;
    audio.stopFlame();
    audio.stopFlame();
    expect(context.createGain.mock.results[0].value.gain.setTargetAtTime).toHaveBeenCalledWith(0, 2, 0.009);
    expect(flame.stop).toHaveBeenCalledWith(2.06);
    expect(voices).toHaveLength(2);
    expect(audio.flameActive).toBe(false);
    expect(audio.lastPlayed).toBe('flameOff');
    expect(rms(voices[1], 10, 95)).toBeGreaterThan(0.045);
    expect(rms(voices[1], 255, 300)).toBe(0);
    audio.play('flamePulse');
    expect(voices[2].buffer).toBe(flame.buffer);
    audio.setMuted(true);
    expect(voices[2].stop).toHaveBeenCalledOnce();
    expect(audio.flameActive).toBe(false);
    audio.stopFlame();
    expect(voices).toHaveLength(3);
    audio.setMuted(false);
    audio.play('flamePulse');
    audio.dispose();
    expect(voices[3].stop).toHaveBeenCalledOnce();
    expect(audio.flameActive).toBe(false);
  });

  it('keeps hook tear, moving links and the docking strike on the winch clock', async () => {
    const { voices } = installAudio();
    const audio = new RangeAudio();
    await audio.unlock();
    audio.play('hookTug');
    audio.play('hookRip');
    const [tug, rip] = voices;
    expect(tug.playbackRate.value).toBe(1);
    expect(rip.playbackRate.value).toBe(1);
    expect(rms(tug, 190, 250)).toBeGreaterThan(0.03);
    expect(rms(rip, 0, 35)).toBeGreaterThan(2 * rms(rip, 280, 360));
    for (let at = 100; at <= 1600; at += 100) expect(rms(rip, at, at + 100)).toBeGreaterThan(0.012);
    expect(rms(rip, 1700, 1720)).toBeGreaterThan(2 * rms(rip, 1650, 1690));
    expect(rms(rip, 1830, 1900)).toBe(0);
  });

  it('punctuates the pistol pickup with a second handful of brass and a final catch', async () => {
    const { voices } = installAudio();
    const audio = new RangeAudio();
    await audio.unlock();
    audio.play('ammoPickup');
    audio.play('pistolPickup');
    const [tray, pistol] = voices;
    expect(rms(pistol, 0, 30)).toBeGreaterThan(0.035);
    expect(rms(pistol, 80, 115)).toBeGreaterThan(0.02);
    expect(rms(pistol, 154, 175)).toBeGreaterThan(0.025);
    expect(rms(tray, 154, 175)).toBe(0);
  });

  it('keeps heavy cracks centered, delays stereo slap and cuts rapid sub energy by about 7 dB', async () => {
    const { voices } = installAudio();
    const audio = new RangeAudio();
    await audio.unlock();
    for (const id of ['boltShot', 'pileShot', 'slag_three', 'ratchetShot', 'fan_wheel', 'flash_drum'] as const) {
      audio.play(id);
    }
    const heavy = voices.slice(0, 3), rapid = voices.slice(3);
    for (const voice of heavy) {
      const { channels: [left, right], sampleRate } = voice.buffer;
      expect(left.findIndex((x, i) => x !== right[i])).toBe(18 * sampleRate / 1000 + 1);
      expect(crestDb(voice, 500)).toBeGreaterThan(20);
      expect(crestDb(voice, 500)).toBeLessThan(21);
      expect(subShare(voice)).toBeGreaterThan(0.14);
    }
    const sub = (group: TestVoice[]) => group.reduce((sum, voice) => sum + subShare(voice), 0);
    expect(10 * Math.log10(sub(rapid) / sub(heavy))).toBeCloseTo(-7, 0);
  });

  it('spaces dry eject, seat and rack clicks with silent hand travel and no premature lock', async () => {
    const { voices } = installAudio();
    const audio = new RangeAudio();
    await audio.unlock();
    audio.play('reloadStart');
    audio.play('roundSeat');
    audio.play('reloadSeat');
    const [eject, round, lock] = voices;
    for (const at of [0, 54, 121, 170]) expect(rms(eject, at, at + 6)).toBeGreaterThan(0.02);
    for (const at of [0, 198, 245, 299, 350]) expect(rms(lock, at, at + 7)).toBeGreaterThan(0.015);
    expect(rms(eject, 210, 400)).toBe(0);
    expect(rms(round, 60, 400)).toBe(0);
    expect(rms(lock, 65, 197)).toBeLessThan(1e-6);
    expect(crestDb(eject, 208)).toBeGreaterThan(20);
    expect(crestDb(lock, 418)).toBeGreaterThan(20);
  });

  it('repeats the full rapid jitter range and seeds occasional zings on both metal contacts', async () => {
    async function sequence() {
      const { voices } = installAudio();
      const audio = new RangeAudio();
      await audio.unlock();
      for (let i = 0; i < 100; i++) audio.play('ratchetShot');
      for (let i = 0; i < 500; i++) audio.play(i % 2 ? 'canHit' : 'metalHit');
      const rates = voices.slice(0, 100).map(v => v.playbackRate.value);
      const contacts = voices.slice(100);
      expect(contacts[0].start).toHaveBeenCalledWith(0);
      expect(contacts[1].start).toHaveBeenCalledWith(0.016);
      // Same impact with and without the longer FM return shares two cached variants.
      const zing = contacts.map((v, i) => v.buffer !== contacts[i % 2].buffer);
      return { rates, zing };
    }
    const { rates, zing } = await sequence();
    expect(await sequence()).toEqual({ rates, zing });
    expect(Math.min(...rates)).toBeGreaterThanOrEqual(0.94);
    expect(Math.max(...rates)).toBeLessThanOrEqual(1.06);
    expect(Math.max(...rates) - Math.min(...rates)).toBeGreaterThan(0.115);
    for (const parity of [0, 1]) {
      const count = zing.filter((z, i) => z && i % 2 === parity).length;
      expect(count).toBeGreaterThan(35);
      expect(count).toBeLessThan(65);
    }
  });

  it('keeps menu detents below a boot step and the landing, with a 120 ms air cut', async () => {
    const { voices } = installAudio();
    const audio = new RangeAudio();
    await audio.unlock();
    for (const id of ['uiDetent', 'footstep', 'land', 'spearSwing'] as const) audio.play(id);
    const [ui, boot, land, air] = voices;
    expect(rms(ui, 0, 100)).toBeLessThan(rms(boot, 0, 100));
    expect(rms(boot, 0, 100)).toBeLessThan(rms(land, 0, 100));
    expect(rms(air, 45, 70)).toBeGreaterThan(rms(air, 0, 25) * 2);
    expect(air.buffer.data.length).toBe(air.buffer.sampleRate * 0.12);
  });

  it('keeps the last successful gun profile through impacts, actions and failed starts', async () => {
    const { context } = installAudio();
    const audio = new RangeAudio();
    await audio.unlock();
    for (const id of SHOTS) {
      expect(audio.play(id)).toBe(true);
      expect(audio.play('canHit')).toBe(true);
      expect(audio.lastPlayed).toBe('canHit');
      expect(audio.lastShot).toBe(id);
    }
    for (const id of OTHER) audio.play(id);
    const count = audio.totalPlayed;
    const broken = new TestVoice();
    broken.start.mockImplementation(() => { throw new Error('start failed'); });
    context.createBufferSource.mockReturnValueOnce(broken);
    expect(audio.play('boltShot')).toBe(false);
    expect(audio.lastShot).toBe('flash_drum');
    expect(audio.lastPlayed).toBe('altTowHook');
    expect(audio.totalPlayed).toBe(count);
  });

  it('keeps the dry bolt on its animation ticks, even across repeated shots', async () => {
    const { voices } = installAudio();
    const audio = new RangeAudio();
    await audio.unlock();
    audio.play('boltShot');
    audio.play('boltShot');
    const [bolt, next] = voices;
    expect(bolt.playbackRate.value).toBe(1);
    expect(next.playbackRate.value).toBe(1);
    const ms = (tick: number) => tick * 1000 / FIXED_HZ;
    const { liftStart, unlocked, ejected, returnStart, chambered, locked, ticks } = BOLT_CYCLE;
    expect(edge(bolt, 0)).toBeGreaterThan(0.08);
    for (const tick of [liftStart, unlocked, ejected, returnStart, chambered, locked]) {
      const at = ms(tick);
      expect(edge(bolt, at), String(tick)).toBeGreaterThan(Math.max(0.018, 2 * edge(bolt, at - 4)));
    }
    expect(rms(bolt, 242, 280)).toBeGreaterThan(0.01);
    expect(rms(bolt, 530, 570)).toBeGreaterThan(0.01);
    expect(rms(bolt, 742, 795)).toBeLessThan(1e-6);
    expect(bolt.buffer.data.length).toBeLessThan(ms(ticks) * bolt.buffer.sampleRate / 1000);
  });

  it('indexes each cylinder after the hammer and fits three teeth inside one 50 ms ratchet cycle', async () => {
    const { voices } = installAudio();
    const audio = new RangeAudio();
    await audio.unlock();
    for (const [id, tick, clack] of [
      ['gate_six', 72, 100], ['fan_wheel', 24, 38], ['slag_three', 219, 266], ['flash_drum', 49, 67],
    ] as const) {
      audio.play(id);
      const shot = voices.at(-1)!;
      expect(edge(shot, 0)).toBeGreaterThan(0.04);
      expect(edge(shot, 3)).toBeGreaterThan(0.07);
      expect(edge(shot, tick)).toBeGreaterThan(2 * edge(shot, tick - 3));
      expect(edge(shot, clack)).toBeGreaterThan(0.06);
    }
    audio.play('ratchetShot');
    audio.play('benchClamp');
    const [ratchet, clamp] = voices.slice(-2);
    for (const at of [6, 20, 35]) expect(edge(ratchet, at)).toBeGreaterThan(0.035);
    expect(rms(ratchet, 50, 75)).toBeLessThan(rms(ratchet, 0, 25) / 8);
    expect(rms(clamp, 105, 150)).toBeGreaterThan(2 * rms(clamp, 0, 45));
  });

  it('keeps the aim shift subtle and separates the harpoon catch from a dry trigger', async () => {
    const { voices } = installAudio();
    const audio = new RangeAudio();
    await audio.unlock();
    for (const id of ['adsIn', 'adsOut', 'weaponSwitch', 'dryClick', 'harpoonSeat'] as const) audio.play(id);
    const [raise, lower, swap, dry, seat] = voices;
    for (const aim of [raise, lower]) expect(rms(aim, 0, 100)).toBeLessThan(rms(swap, 0, 100) / 2);
    expect(edge(raise, 56)).toBeGreaterThan(4 * edge(raise, 0));
    expect(edge(lower, 0)).toBeGreaterThan(4 * edge(lower, 56));
    expect(edge(dry, 11)).toBeGreaterThan(0.025);
    expect(edge(seat, 36)).toBeGreaterThan(0.05);
    expect(edge(seat, 36)).toBeGreaterThan(4 * edge(dry, 36));
  });

  it('alternates boot roll through a sprint transition and lands on two heels', async () => {
    const { voices } = installAudio();
    const audio = new RangeAudio();
    await audio.unlock();
    for (const id of ['footstep', 'footstep', 'footstep', 'sprintStep', 'sprintStep', 'land'] as const) audio.play(id);
    for (const [i, voice] of voices.slice(0, 5).entries()) {
      const shift = (voice.playbackRate.value - 1) * (i % 2 ? -1 : 1);
      expect(shift).toBeGreaterThanOrEqual(0.06);
      expect(shift).toBeLessThanOrEqual(0.08);
      expect(voice.start).toHaveBeenCalledWith(0);
    }
    const [walk, , , run, , land] = voices;
    expect(run.buffer.data.length).toBeLessThan(walk.buffer.data.length);
    expect(rms(run, 0, 100)).toBeGreaterThan(1.3 * rms(walk, 0, 100));
    for (const at of [0, 62]) expect(rms(land, at, at + 14)).toBeGreaterThan(1.5 * rms(land, 38, 55));
  });

  it('distinguishes the jam stop from venting and leaves a piston tail after the pile impact', async () => {
    const { voices } = installAudio();
    const audio = new RangeAudio();
    await audio.unlock();
    audio.play('ratchetJam');
    audio.play('ratchetVent');
    audio.play('pileShot');
    const [jam, vent, pile] = voices;
    expect(rms(jam, 0, 1)).toBeGreaterThan(2 * rms(vent, 0, 1));
    expect(subShare(jam)).toBeGreaterThan(0.1);
    expect(subShare(pile)).toBeGreaterThan(0.19);
    expect(rms(jam, 218, 245)).toBeGreaterThan(2 * rms(jam, 170, 195));
    expect(rms(vent, 218, 245)).toBeLessThan(rms(vent, 170, 195));
    expect(rms(pile, 0, 75)).toBeGreaterThan(rms(pile, 200, 275));
    expect(edge(pile, 178)).toBeGreaterThan(2 * edge(pile, 175));
    expect(rms(pile, 315, 350)).toBeGreaterThan(0.01);
  });

  it('gives each cylinder its own decay and keeps the guard ringing after the hit fades', async () => {
    const { voices } = installAudio();
    const audio = new RangeAudio();
    await audio.unlock();
    for (const id of ['gate_six', 'fan_wheel', 'slag_three', 'flash_drum', 'spearHit', 'spearGuard'] as const) {
      audio.play(id);
    }
    const [gate, fan, slag, flash, hit, guard] = voices;
    expect(rms(fan, 95, 125)).toBe(0);
    expect(rms(gate, 95, 125)).toBeGreaterThan(0.02);
    expect(rms(slag, 240, 310)).toBeGreaterThan(0.025);
    expect(subShare(slag)).toBeGreaterThan(20*subShare(gate));
    expect(rms(slag, 380, 412)).toBeGreaterThan(0.002);
    const { channels: [left,right], sampleRate } = slag.buffer;
    const tail = Math.floor(0.38 * sampleRate);
    expect(left.subarray(tail).some((x,i) => Math.abs(x-right[tail+i]) > 0.001)).toBe(true);
    expect(rms(flash, 62, 77)).toBeGreaterThan(rms(flash, 83, 98));
    expect(rms(guard, 160, 215)).toBeGreaterThan(2 * rms(hit, 160, 215));
  });

  it('reuses PCM on a fresh voice and stops outstanding tails on mute and disposal', async () => {
    const { voices, context, drive } = installAudio();
    const audio = new RangeAudio({ muted: true });
    await audio.unlock();
    expect(audio.isMuted).toBe(true);
    expect(audio.play('boltShot')).toBe(false);
    expect(audio.toggleMute()).toBe(false);
    audio.play('boltShot');
    audio.play('boltShot');
    expect(context.createBuffer).toHaveBeenCalledOnce();
    expect(voices[0].buffer).toBe(voices[1].buffer);
    voices[0].onended();
    audio.setMuted(true);
    expect(voices[0].stop).not.toHaveBeenCalled();
    expect(voices[1].stop).toHaveBeenCalledOnce();
    expect(audio.play('slag_three')).toBe(false);
    expect(audio.lastShot).toBe('boltShot');
    audio.setMuted(false);
    audio.play('spearGuard');
    audio.dispose();
    audio.dispose();
    expect(voices[2].stop).toHaveBeenCalledOnce();
    expect(drive.disconnect).toHaveBeenCalledOnce();
    expect(context.close).toHaveBeenCalledOnce();
    await audio.unlock();
    expect(audio.play('canHit')).toBe(false);
  });
});
