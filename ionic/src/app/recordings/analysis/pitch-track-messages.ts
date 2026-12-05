import type { PitchTrack } from '../../logic/recordings/analysis/pitch-track';

/** What the page sends the pitch-track worker: the decoded WAV, transferred, not copied. */
export interface PitchTrackRequest {
  bytes: ArrayBuffer;
}

/** What the worker answers: progress once per percent, then the track or why there is none. */
export type PitchTrackReply =
  { kind: 'progress'; fraction: number } | { kind: 'done'; track: PitchTrack } | { kind: 'failed'; message: string };
