import { Howl, Howler } from 'howler';
import { ZZFX, zzfx } from 'zzfx';

export type AudioBus = 'music' | 'sfx';

export interface SoundRegistration {
  src: string[];
  bus: AudioBus;
  loop?: boolean;
  volume?: number;
}

export interface AudioSettings {
  master: number;
  music: number;
  sfx: number;
  muted: boolean;
}

const DEFAULT_SETTINGS: AudioSettings = {
  master: 0.8,
  music: 0.7,
  sfx: 0.9,
  muted: false,
};

/**
 * Reusable browser audio bus manager built on Howler.js + ZzFX.
 * Supports master/music/sfx channels, mute toggle, and procedural ZzFX synth sounds.
 */
export class AudioManager {
  private readonly sounds = new Map<string, { howl: Howl; bus: AudioBus; baseVolume: number }>();
  private settings: AudioSettings = { ...DEFAULT_SETTINGS };

  constructor(initialSettings?: Partial<AudioSettings>) {
    if (initialSettings) {
      this.settings = { ...DEFAULT_SETTINGS, ...initialSettings };
    }
    this.applyVolumes();
  }

  getSettings(): AudioSettings {
    return { ...this.settings };
  }

  setVolume(channel: 'master' | AudioBus, value: number): void {
    const clamped = Math.max(0, Math.min(1, value));
    this.settings[channel] = clamped;
    this.applyVolumes();
  }

  setMuted(muted: boolean): void {
    this.settings.muted = muted;
    this.applyVolumes();
  }

  toggleMute(): boolean {
    this.setMuted(!this.settings.muted);
    return this.settings.muted;
  }

  /** Resume Web Audio contexts inside a user gesture handler if suspended. */
  async unlock(): Promise<void> {
    const howlerCtx = Howler.ctx;
    if (howlerCtx && howlerCtx.state === 'suspended') {
      await howlerCtx.resume();
    }
    if (ZZFX.audioContext && ZZFX.audioContext.state === 'suspended') {
      await ZZFX.audioContext.resume();
    }
  }

  register(id: string, config: SoundRegistration): void {
    this.unregister(id);
    const baseVolume = config.volume ?? 1;
    const howl = new Howl({
      src: config.src,
      loop: config.loop ?? false,
      volume: this.computeVolume(config.bus, baseVolume),
    });
    this.sounds.set(id, { howl, bus: config.bus, baseVolume });
  }

  unregister(id: string): void {
    const existing = this.sounds.get(id);
    if (existing) {
      existing.howl.unload();
      this.sounds.delete(id);
    }
  }

  play(id: string): number | undefined {
    return this.sounds.get(id)?.howl.play();
  }

  stop(id: string): void {
    this.sounds.get(id)?.howl.stop();
  }

  stopAll(): void {
    for (const entry of this.sounds.values()) {
      entry.howl.stop();
    }
  }

  /**
   * Plays a procedural ZzFX sound parameter array scaled by master * sfx volume.
   * First element of ZzFX params is volume (defaults to 1 when undefined).
   */
  playZzfx(params: (number | undefined)[]): void {
    if (this.settings.muted) return;
    const effectiveGain = this.settings.master * this.settings.sfx;
    if (effectiveGain <= 0) return;

    const scaled = [...params];
    scaled[0] = (scaled[0] ?? 1) * effectiveGain;
    zzfx(...scaled);
  }

  dispose(): void {
    for (const entry of this.sounds.values()) {
      entry.howl.unload();
    }
    this.sounds.clear();
  }

  private computeVolume(bus: AudioBus, baseVolume: number): number {
    if (this.settings.muted) return 0;
    return baseVolume * this.settings.master * this.settings[bus];
  }

  private applyVolumes(): void {
    Howler.mute(this.settings.muted);
    for (const entry of this.sounds.values()) {
      entry.howl.volume(this.computeVolume(entry.bus, entry.baseVolume));
    }
  }
}
