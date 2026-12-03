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

export type PitchEvent =
  | { type: 'pitch'; contextTime: number; frequency: number; rms: number }
  | { type: 'onset'; contextTime: number; peak: number };

export type PitchCommand = { type: 'onsetThreshold'; value: number };
