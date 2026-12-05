import type { PitchTrack } from '../../logic/recordings/analysis/pitch-track';

/**
 * What the page sends the pitch-track worker: `start`, then the decoded WAV in pieces (transferred, not copied), each
 * after the worker said `ready` for the one before, so the WAV is never held whole; then `end`.
 */
export type PitchTrackRequest =
  { kind: 'start'; totalFrames: number | null } | { kind: 'chunk'; bytes: ArrayBuffer } | { kind: 'end' };

/** What the worker answers: `ready` after each piece, progress once per percent, then the track or why there is none. */
export type PitchTrackReply =
  | { kind: 'ready' }
  | { kind: 'progress'; fraction: number }
  | { kind: 'done'; track: PitchTrack }
  | { kind: 'failed'; message: string };
