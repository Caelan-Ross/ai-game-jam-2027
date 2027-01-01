import { AudioManager } from '@toolkit/audio/AudioManager';

export type RangeSoundId =
  | 'pileShot'
  | 'flamePulse'
  | 'boltShot'
  | 'ratchetShot'
  | 'ratchetVent'
  | 'ratchetJam'
  | 'revolverShot'
  | 'spearSwing'
  | 'spearHit'
  | 'dryClick'
  | 'reloadStart'
  | 'reloadSeat'
  | 'weaponSwitch'
  | 'fieldFit'
  | 'benchClamp'
  | 'canHit'
  | 'cansReset'
  | 'jump'
  | 'land'
  | 'altHarpoon'
  | 'altTowHook';

/**
 * Procedural dieselpunk mechanical foley patches built for ZzFX via AudioManager.
 * All audio is 100% self-contained (zero external network fetches) and safely
 * degrades to a no-op when muted or when Web Audio is unavailable.
 */
const FOLEY_PATCHES: Record<RangeSoundId, (number | undefined)[]> = {
  pileShot: [1, 0.02, 105, 0.004, 0.09, 0.26, 4, 2.3, -5, 0, 0, 0, 0, 1.4, 0, 0.28, 0.04, 0.55, 0.03],
  flamePulse: [0.38, 0.1, 164, 0.025, 0.06, 0.1, 4, 0.7, -0.6, 0, 0, 0, 0, 2, 0, 0, 0, 0.5, 0.05],
  boltShot: [0.95, 0.04, 155, 0.005, 0.05, 0.16, 4, 2.6, -7.5, 0, 0, 0, 0, 1.4, 0, 0.25, 0.02, 0.55, 0.02],
  ratchetShot: [0.7, 0.06, 260, 0.003, 0.025, 0.07, 4, 2.1, -6, 0, 0, 0, 0, 1.1, 0, 0.18, 0.01, 0.65, 0.01],
  ratchetVent: [0.55, 0.03, 620, 0.01, 0.04, 0.14, 4, 0.9, -4, 0, 0, 0, 0, 1.9, 0, 0.1, 0, 0.4, 0.04],
  ratchetJam: [0.8, 0.02, 95, 0.004, 0.03, 0.11, 2, 1.8, -3, 0, 0, 0, 0, 0.8, 0, 0.35, 0.04, 0.5, 0.01],
  revolverShot: [0.9, 0.05, 220, 0.004, 0.04, 0.13, 4, 2.4, -8.5, 0, 0, 0, 0, 1.2, 0, 0.2, 0.01, 0.6, 0.02],
  spearSwing: [0.4, 0.05, 190, 0.01, 0.04, 0.09, 4, 0.6, 4.5, 0, 0, 0, 0, 0.9, 0, 0, 0, 0.5, 0.02],
  spearHit: [0.75, 0.04, 140, 0.004, 0.03, 0.1, 3, 2.0, -5, 0, 0, 0, 0, 0.6, 0, 0.22, 0.02, 0.6, 0.01],
  dryClick: [0.45, 0.02, 740, 0.001, 0.01, 0.03, 1, 1.4, -2, 0, 0, 0, 0, 0.2, 0, 0, 0, 0.7, 0.005],
  reloadStart: [0.45, 0.02, 420, 0.002, 0.015, 0.04, 2, 1.1, 3, 0, 0, 0, 0, 0.3, 0, 0.1, 0, 0.65, 0.01],
  reloadSeat: [0.6, 0.02, 540, 0.002, 0.018, 0.05, 1, 1.6, 6, 0, 0, 0, 0, 0.25, 0, 0.12, 0, 0.7, 0.01],
  weaponSwitch: [0.35, 0.03, 290, 0.004, 0.02, 0.06, 3, 0.8, 2.5, 0, 0, 0, 0, 0.4, 0, 0, 0, 0.55, 0.01],
  fieldFit: [0.65, 0.02, 860, 0.002, 0.02, 0.07, 1, 1.2, 4, 0, 120, 0.02, 0, 0.1, 0, 0.08, 0, 0.72, 0.01],
  benchClamp: [0.8, 0.02, 130, 0.005, 0.04, 0.12, 2, 2.2, -3.5, 0, 0, 0, 0, 0.5, 0, 0.3, 0.03, 0.6, 0.02],
  canHit: [0.85, 0.08, 1180, 0.002, 0.02, 0.16, 1, 1.5, -2.5, 0, 180, 0.015, 0, 0.35, 0, 0.15, 0, 0.68, 0.02],
  cansReset: [0.55, 0.02, 620, 0.003, 0.02, 0.09, 1, 1.0, 5, 0, 220, 0.03, 0, 0.1, 0, 0.05, 0, 0.7, 0.01],
  jump: [0.3, 0.04, 150, 0.005, 0.02, 0.06, 3, 0.7, 4, 0, 0, 0, 0, 0.25, 0, 0, 0, 0.5, 0.01],
  land: [0.45, 0.04, 88, 0.004, 0.03, 0.08, 4, 1.2, -5, 0, 0, 0, 0, 0.7, 0, 0.12, 0, 0.55, 0.01],
  altHarpoon: [0.8, 0.04, 340, 0.003, 0.03, 0.12, 3, 1.8, -6, 0, 0, 0, 0, 0.9, 0, 0.2, 0.01, 0.6, 0.01],
  altTowHook: [0.7, 0.03, 480, 0.004, 0.04, 0.14, 2, 1.3, 8, 0, 140, 0.03, 0, 0.5, 0, 0.15, 0, 0.6, 0.02],
};

export interface RangeAudioOptions {
  muted?: boolean;
  manager?: AudioManager;
}

export class RangeAudio {
  private readonly manager: AudioManager;
  private unlocked = false;
  private playedCount = 0;

  constructor(options: RangeAudioOptions = {}) {
    this.manager = options.manager ?? new AudioManager({
      master: 0.75,
      sfx: 0.9,
      music: 0.0,
      muted: options.muted ?? false,
    });
  }

  get isMuted(): boolean {
    return this.manager.getSettings().muted;
  }

  get totalPlayed(): number {
    return this.playedCount;
  }

  setMuted(muted: boolean): void {
    this.manager.setMuted(muted);
  }

  toggleMute(): boolean {
    return this.manager.toggleMute();
  }

  async unlock(): Promise<void> {
    this.unlocked = true;
    try {
      await this.manager.unlock();
    } catch {
      // Headless or policy-restricted browsers may block Web Audio; stay silent safely.
    }
  }

  play(id: RangeSoundId): boolean {
    if (this.isMuted) return false;
    if (typeof window === 'undefined' || (!('AudioContext' in window) && !('webkitAudioContext' in window))) {
      return false;
    }
    if (!this.unlocked) {
      // Attempt non-blocking sound only after user gesture; avoids browser autoplay console warnings.
      return false;
    }
    try {
      this.manager.playZzfx(FOLEY_PATCHES[id]);
      this.playedCount += 1;
      return true;
    } catch {
      return false;
    }
  }

  dispose(): void {
    this.manager.dispose();
  }
}
