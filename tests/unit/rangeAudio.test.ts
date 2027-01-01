import { describe, expect, it, vi } from 'vitest';

vi.mock('howler', () => ({
  Howler: { mute: vi.fn(), ctx: { state: 'running', resume: vi.fn(async () => {}) } },
  Howl: vi.fn(),
}));

vi.mock('zzfx', () => ({
  ZZFX: { audioContext: { state: 'running', resume: vi.fn(async () => {}) } },
  zzfx: vi.fn(),
}));

import { RangeAudio, type RangeSoundId } from '../../src/audio/rangeAudio';
import type { AudioManager } from '../../toolkit/src/audio/AudioManager';

const ALL_SOUNDS: RangeSoundId[] = [
  'boltShot',
  'pileShot',
  'flamePulse',
  'ratchetShot',
  'ratchetVent',
  'ratchetJam',
  'revolverShot',
  'spearSwing',
  'spearHit',
  'dryClick',
  'reloadStart',
  'reloadSeat',
  'weaponSwitch',
  'fieldFit',
  'benchClamp',
  'canHit',
  'cansReset',
  'jump',
  'land',
  'altHarpoon',
  'altTowHook',
];

function createStubManager(initialMuted = false) {
  let muted = initialMuted;
  const playZzfx = vi.fn();
  const unlock = vi.fn(async () => {});
  const dispose = vi.fn();
  const manager = {
    getSettings: () => ({ master: 0.8, music: 0, sfx: 0.9, muted }),
    setMuted: (next: boolean) => {
      muted = next;
    },
    toggleMute: () => {
      muted = !muted;
      return muted;
    },
    unlock,
    playZzfx,
    dispose,
  } as unknown as AudioManager;

  return { manager, playZzfx, unlock, dispose };
}

describe('RangeAudio', () => {
  it('stays safely silent when muted or in headless Node without AudioContext', async () => {
    const stub = createStubManager(false);
    const audio = new RangeAudio({ manager: stub.manager });

    await audio.unlock();
    expect(stub.unlock).toHaveBeenCalledTimes(1);

    for (const id of ALL_SOUNDS) {
      expect(audio.play(id)).toBe(false);
    }
    expect(audio.totalPlayed).toBe(0);
    expect(stub.playZzfx).not.toHaveBeenCalled();

    expect(audio.toggleMute()).toBe(true);
    expect(audio.isMuted).toBe(true);
    audio.setMuted(false);
    expect(audio.isMuted).toBe(false);
    audio.dispose();
    expect(stub.dispose).toHaveBeenCalledTimes(1);
  });

  it('plays every mechanical foley patch once unlocked when AudioContext exists', async () => {
    const stub = createStubManager(false);
    const audio = new RangeAudio({ manager: stub.manager });
    const prevWindow = globalThis.window;

    Object.defineProperty(globalThis, 'window', {
      configurable: true,
      value: { AudioContext: function AudioContext() {} },
    });

    try {
      // Blocked before user gesture unlock to prevent browser autoplay warnings
      expect(audio.play('boltShot')).toBe(false);

      await audio.unlock();
      for (const id of ALL_SOUNDS) {
        expect(audio.play(id)).toBe(true);
      }
      expect(audio.totalPlayed).toBe(ALL_SOUNDS.length);
      expect(stub.playZzfx).toHaveBeenCalledTimes(ALL_SOUNDS.length);

      audio.setMuted(true);
      expect(audio.play('canHit')).toBe(false);
    } finally {
      Object.defineProperty(globalThis, 'window', {
        configurable: true,
        value: prevWindow,
      });
    }
  });
});
