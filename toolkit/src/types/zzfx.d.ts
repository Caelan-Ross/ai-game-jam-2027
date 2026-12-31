declare module 'zzfx' {
  export function zzfx(...parameters: (number | undefined)[]): AudioBufferSourceNode;

  export const ZZFX: {
    volume: number;
    sampleRate: number;
    audioContext: AudioContext;
    play(...parameters: (number | undefined)[]): AudioBufferSourceNode;
    playSamples(
      sampleChannels: Float32Array[],
      volumeScale?: number,
      rate?: number,
      pan?: number,
      loop?: boolean,
    ): AudioBufferSourceNode;
    buildSamples(...parameters: (number | undefined)[]): Float32Array;
    getNote(semitoneOffset?: number, rootNoteFrequency?: number): number;
  };

  export class ZZFXSound {
    zzfxSound: (number | undefined)[];
    randomness: number;
    samples: Float32Array;
    source?: AudioBufferSourceNode;
    constructor(zzfxSound?: (number | undefined)[]);
    play(
      volume?: number,
      pitch?: number,
      randomnessScale?: number,
      pan?: number,
      loop?: boolean,
    ): AudioBufferSourceNode | undefined;
  }
}
