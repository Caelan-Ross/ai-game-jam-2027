import { describe, expect, it, vi } from 'vitest';
import { RangeAudio, type RangeSoundId } from '../../src/audio/rangeAudio';

const SHOTS = ['boltShot', 'ratchetShot', 'pileShot', 'gate_six', 'fan_wheel', 'slag_three', 'flash_drum'] as const;
const OTHER = [
  'flamePulse', 'ratchetVent', 'ratchetJam', 'spearSwing', 'spearHit', 'spearGuard',
  'dryClick', 'reloadStart', 'reloadSeat', 'weaponSwitch', 'fieldFit', 'benchClamp',
  'canHit', 'cansReset', 'jump', 'land', 'altHarpoon', 'altTowHook',
] as const;
const ALL: RangeSoundId[] = [...SHOTS, ...OTHER];

class TestVoice {
  buffer!: { data: Float32Array; sampleRate: number };
  playbackRate = { value: 1 };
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
    destination: {},
    createWaveShaper: vi.fn(() => drive),
    createBuffer: vi.fn((_channels: number, frames: number, sampleRate: number) => {
      const data = new Float32Array(frames);
      return { data, sampleRate, getChannelData: () => data };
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

  it('synthesizes every cue through a bounded saturation curve with no DC at silence', async () => {
    const { voices, drive, context } = installAudio();
    const audio = new RangeAudio();
    await audio.unlock();
    expect(drive.connect).toHaveBeenCalledWith(context.destination);
    expect(drive.oversample).toBe('2x');
    expect(drive.curve[Math.floor(drive.curve.length / 2)]).toBe(0);
    expect(drive.curve.every(x => Math.abs(x) < 1)).toBe(true);
    for (const id of ALL) {
      expect(audio.play(id), id).toBe(true);
      const voice = voices.at(-1)!;
      expect(voice.start).toHaveBeenCalledOnce();
      expect(voice.connect).toHaveBeenCalledWith(drive);
      const { data } = voice.buffer;
      expect(data.every(Number.isFinite), id).toBe(true);
      expect(data[0]).toBe(0);
      expect(Math.abs(data.at(-1)!)).toBeLessThan(0.001);
      expect(rms(voice, 0, 100), id).toBeGreaterThan(0.01);
      expect(audio.lastPlayed).toBe(id);
    }
    expect(audio.totalPlayed).toBe(ALL.length);
    expect(voices).toHaveLength(ALL.length);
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

  it('fits the ratchet hit inside its 50 ms cycle and separates the bolt and clamp actions', async () => {
    const { voices } = installAudio();
    const audio = new RangeAudio();
    await audio.unlock();
    audio.play('ratchetShot');
    audio.play('boltShot');
    audio.play('benchClamp');
    const [ratchet, bolt, clamp] = voices;
    expect(rms(ratchet, 50, 75)).toBeLessThan(rms(ratchet, 0, 25) / 8);
    expect(rms(bolt, 225, 245)).toBeGreaterThan(2 * rms(bolt, 190, 210));
    expect(rms(bolt, 390, 410)).toBeGreaterThan(0.05);
    expect(rms(bolt, 330, 380)).toBe(0);
    expect(rms(clamp, 105, 150)).toBeGreaterThan(2 * rms(clamp, 0, 45));
  });

  it('distinguishes the jam stop from venting and leaves a piston tail after the pile impact', async () => {
    const { voices } = installAudio();
    const audio = new RangeAudio();
    await audio.unlock();
    audio.play('ratchetJam');
    audio.play('ratchetVent');
    audio.play('pileShot');
    const [jam, vent, pile] = voices;
    expect(rms(jam, 218, 245)).toBeGreaterThan(2 * rms(jam, 170, 195));
    expect(rms(vent, 218, 245)).toBeLessThan(rms(vent, 170, 195));
    expect(rms(pile, 0, 75)).toBeGreaterThan(rms(pile, 200, 275));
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
    expect(rms(slag, 240, 310)).toBeGreaterThan(0.04);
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
