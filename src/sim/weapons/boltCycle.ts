// Offsets from an accepted shot in 60 Hz rules ticks. The model, brass and
// dry mechanical track all use these stops, even when a render frame skips one.
export const BOLT_CYCLE = {
  ticks: 54, liftStart: 4, unlocked: 11, ejected: 22, returnStart: 28, chambered: 41, locked: 48,
} as const;
