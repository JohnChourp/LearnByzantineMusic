/**
 * An A-B loop: the passage the in-app player repeats until the learner has it, ported from the native
 * `player/LoopRegion.kt` (ClickUp 1amndjntq9a).
 *
 * Kept for the screen's session only, never stored. A loop is valid when A comes before B, lasts at least
 * [LOOP_MIN_LENGTH_MS] (so a double tap does not make a stutter), and lies within the recording; marks
 * outside it are clamped to it. Once playback reaches B it goes back to A ([LoopRegion.wrap]).
 */
export const LOOP_MIN_LENGTH_MS = 500;

/** Kotlin's `Double.toInt()`: towards zero, NaN as 0, and saturated at the bounds of an `Int`. */
function wholeMs(value: number): number {
  if (Number.isNaN(value)) return 0;
  return Math.min(2_147_483_647, Math.max(-2_147_483_648, Math.trunc(value)));
}

export class LoopRegion {
  constructor(
    readonly startMs: number,
    readonly endMs: number,
  ) {}

  /** Where playback continues from [positionMs]: A once it has reached B, otherwise nowhere new. */
  wrap(positionMs: number): number | null {
    return positionMs >= this.endMs ? this.startMs : null;
  }

  /**
   * The loop from A to B in a recording of [durationMs], or null when those marks make none. Times are
   * whole milliseconds, as the native `Int`: a fraction is dropped and NaN is 0, as Kotlin's `toInt()`.
   */
  static of(startMs: number, endMs: number, durationMs: number): LoopRegion | null {
    const duration = Math.max(0, wholeMs(durationMs));
    const a = Math.min(duration, Math.max(0, wholeMs(startMs)));
    const b = Math.min(duration, Math.max(0, wholeMs(endMs)));
    return b - a >= LOOP_MIN_LENGTH_MS ? new LoopRegion(a, b) : null;
  }
}

/** What marking a loop point did, for the message the screen shows. */
export type LoopMarkResult =
  | 'SET'
  /** B before any A. */
  | 'NEEDS_START'
  /** B at or before A. */
  | 'BEFORE_START'
  /** A and B closer than [LOOP_MIN_LENGTH_MS]. */
  | 'TOO_SHORT'
  /** Nothing is loaded that could be looped. */
  | 'UNAVAILABLE';
