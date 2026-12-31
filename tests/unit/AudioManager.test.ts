import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Howl, Howler } from 'howler';
import { ZZFX, zzfx } from 'zzfx';
import { AudioManager } from '@toolkit/audio/AudioManager';

const { howlContext, synthContext } = vi.hoisted(() => {
  function mockContext() {
    return { state: 'running', resume: vi.fn(async () => {}) };
  }
  return { howlContext: mockContext(), synthContext: mockContext() };
});

vi.mock('howler', () => ({
  Howler: { mute: vi.fn(), ctx: howlContext },
  Howl: vi.fn(class {
    play = vi.fn(() => 42);
    stop = vi.fn();
    volume = vi.fn();
    unload = vi.fn();
  }),
}));

vi.mock('zzfx', () => ({
  ZZFX: { audioContext: synthContext },
  zzfx: vi.fn(),
}));

beforeEach(() => {
  vi.clearAllMocks();
  howlContext.state = 'running';
  synthContext.state = 'running';
});

describe('AudioManager', () => {
  it('registers an effect with scaled gain and returns the Howler playback id', () => {
    const audio = new AudioManager({ master: 0.5, sfx: 0.5 });
    expect(audio.play('effect')).toBeUndefined();
    audio.register('effect', { bus: 'sfx', src: ['a.ogg', 'a.mp3'], volume: 0.5 });
    expect(Howl).toHaveBeenCalledWith({ src: ['a.ogg', 'a.mp3'], loop: false, volume: 0.125 });
    const [effect] = vi.mocked(Howl).mock.instances;
    expect(audio.play('effect')).toBe(42);
    expect(effect.play).toHaveBeenCalledOnce();
    audio.stop('effect');
    expect(effect.stop).toHaveBeenCalledOnce();
  });

  it('plays looping music, stops individual tracks and stops all buses', () => {
    const audio = new AudioManager({ master: 1, music: 0.4 });
    audio.register('track', { bus: 'music', src: ['track.ogg'], loop: true });
    expect(Howl).toHaveBeenCalledWith({ src: ['track.ogg'], loop: true, volume: 0.4 });
    audio.register('effect', { bus: 'sfx', src: ['a.ogg'] });
    const [track, effect] = vi.mocked(Howl).mock.instances;
    audio.play('track');
    expect(track.play).toHaveBeenCalledOnce();
    audio.stop('track');
    expect(track.stop).toHaveBeenCalledOnce();
    expect(effect.stop).not.toHaveBeenCalled();
    audio.stopAll();
    expect(track.stop).toHaveBeenCalledTimes(2);
    expect(effect.stop).toHaveBeenCalledOnce();
  });

  it.each(['master', 'music', 'sfx'] as const)('clamps %s and reapplies gains to the affected buses', (bus) => {
    const audio = new AudioManager({ master: 0.5, music: 0.5, sfx: 0.5 });
    audio.register('track', { bus: 'music', src: ['m.ogg'], volume: 0.5 });
    audio.register('effect', { bus: 'sfx', src: ['a.ogg'] });
    const [track, effect] = vi.mocked(Howl).mock.instances;
    audio.setVolume(bus, -1);
    expect(audio.getSettings()[bus]).toBe(0);
    expect(track.volume).toHaveBeenLastCalledWith(bus === 'sfx' ? 0.125 : 0);
    expect(effect.volume).toHaveBeenLastCalledWith(bus === 'music' ? 0.25 : 0);
    audio.setVolume(bus, 2);
    expect(audio.getSettings()[bus]).toBe(1);
    expect(track.volume).toHaveBeenLastCalledWith(bus === 'sfx' ? 0.125 : 0.25);
    expect(effect.volume).toHaveBeenLastCalledWith(bus === 'music' ? 0.25 : 0.5);
  });

  it('mutes both engines, then restores the latest gain settings', () => {
    const audio = new AudioManager({ master: 0.5 });
    audio.register('effect', { bus: 'sfx', src: ['a.ogg'] });
    const [effect] = vi.mocked(Howl).mock.instances;
    expect(audio.toggleMute()).toBe(true);
    expect(Howler.mute).toHaveBeenLastCalledWith(true);
    audio.setVolume('sfx', 0.5);
    expect(effect.volume).toHaveBeenLastCalledWith(0);
    audio.playZzfx([1]);
    expect(zzfx).not.toHaveBeenCalled();
    expect(audio.toggleMute()).toBe(false);
    expect(Howler.mute).toHaveBeenLastCalledWith(false);
    expect(effect.volume).toHaveBeenLastCalledWith(0.25);
    audio.playZzfx([1]);
    expect(zzfx).toHaveBeenCalledWith(0.25);
  });

  it('scales procedural sound without mutating parameters and skips silent synthesis', () => {
    const audio = new AudioManager({ master: 0.5, sfx: 0.5 });
    const params = [0.5, 0, 300];
    audio.playZzfx(params);
    expect(zzfx).toHaveBeenCalledWith(0.125, 0, 300);
    expect(params).toEqual([0.5, 0, 300]);
    audio.playZzfx([undefined, 0, 200]);
    expect(zzfx).toHaveBeenLastCalledWith(0.25, 0, 200);
    audio.setVolume('master', 0);
    audio.playZzfx(params);
    expect(zzfx).toHaveBeenCalledTimes(2);
  });

  it('resumes only suspended audio contexts when unlock is called from a gesture', async () => {
    const audio = new AudioManager();
    howlContext.state = 'suspended';
    await audio.unlock();
    expect(Howler.ctx.resume).toHaveBeenCalledOnce();
    expect(ZZFX.audioContext.resume).not.toHaveBeenCalled();
    howlContext.state = 'running';
    synthContext.state = 'suspended';
    await audio.unlock();
    expect(Howler.ctx.resume).toHaveBeenCalledOnce();
    expect(ZZFX.audioContext.resume).toHaveBeenCalledOnce();
  });

  it('unloads replaced and disposed sounds exactly once', () => {
    const audio = new AudioManager();
    audio.register('effect', { bus: 'sfx', src: ['a.ogg'] });
    audio.register('effect', { bus: 'sfx', src: ['b.ogg'] });
    audio.register('track', { bus: 'music', src: ['m.ogg'] });
    const [first, second, track] = vi.mocked(Howl).mock.instances;
    expect(first.unload).toHaveBeenCalledOnce();
    expect(second.unload).not.toHaveBeenCalled();
    audio.dispose();
    audio.dispose();
    for (const sound of [first, second, track]) expect(sound.unload).toHaveBeenCalledOnce();
    expect(audio.play('effect')).toBeUndefined();
    expect(audio.play('track')).toBeUndefined();
  });
});
