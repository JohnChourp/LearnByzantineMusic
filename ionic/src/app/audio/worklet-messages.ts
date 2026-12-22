import type { ToneTimbreName } from './tone-voice';

/** Messages between the app and the AudioWorklet processors in `ionic/worklets`. */
export type ToneCommand =
  | { type: 'start'; id: string; frequency: number; timbre: ToneTimbreName; volume: number; requestId: number }
  | { type: 'retune'; id: string; frequency: number }
  | { type: 'volume'; id: string; volume: number }
  | { type: 'stop'; id: string };

export type ToneEvent =
  | { type: 'rendering'; id: string; requestId: number; contextTime: number }
  | { type: 'heartbeat'; contextTime: number; voices: number };

/** What the app's listeners get: a pitch (YIN, run on the main thread) or an onset (from the worklet). */
export type PitchEvent =
  | { type: 'pitch'; contextTime: number; frequency: number; rms: number }
  | { type: 'onset'; contextTime: number; peak: number };

/**
 * What the pitch worklet posts: onsets, timed to the sample, and the latest window of samples once per hop.
 * YIN is not run in the worklet: about a million multiply-adds per window would not fit in one render
 * quantum (2.7 ms at 48 kHz) and would make the audio drop out, so the app runs it on the main thread.
 */
export type PitchWorkletEvent =
  | { type: 'onset'; contextTime: number; peak: number }
  | { type: 'window'; contextTime: number; samples: Float32Array; sampleRate: number };

/** `close` ends the reader for good: a closed microphone's reader is not used again. */
export type PitchCommand = { type: 'onsetThreshold'; value: number } | { type: 'close' };
