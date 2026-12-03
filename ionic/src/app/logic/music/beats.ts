/**
 * A length in χρόνοι, kept as whole ticks (12 to a χρόνος) so ½, ⅓ and ¼ add up exactly — ported from
 * the native `music/Beats.kt` (ClickUp 1amndjntq97). A plain number of ticks here.
 */
export const TICKS_PER_BEAT = 12;
const MILLIS_PER_MINUTE = 60_000.0;

export function wholeBeats(count: number): number {
  return count * TICKS_PER_BEAT;
}

export function beatsOf(numerator: number, denominator: number): number {
  if (!(denominator > 0 && TICKS_PER_BEAT % denominator === 0)) {
    throw new Error(`1/${denominator} of a χρόνος is not a whole number of ticks`);
  }
  return numerator * (TICKS_PER_BEAT / denominator);
}

/**
 * The nearest whole tick to a length in χρόνοι, in 32-bit float arithmetic like the native `Float`. Like
 * Kotlin's `roundToInt`, NaN is an error and a huge value stops at the 32-bit integer limits.
 */
export function nearestBeats(beats: number): number {
  if (Number.isNaN(beats)) {
    throw new Error('a length in χρόνοι must be a number, not NaN');
  }
  const ticks = Math.round(Math.fround(Math.fround(beats) * TICKS_PER_BEAT));
  return Math.min(INT_MAX, Math.max(INT_MIN, ticks));
}

const INT_MAX = 2 ** 31 - 1;
const INT_MIN = -(2 ** 31);

export function beatsMillisAt(ticks: number, beatsPerMinute: number): number {
  return Math.round((Math.max(0, ticks) * (MILLIS_PER_MINUTE / Math.max(1, beatsPerMinute))) / TICKS_PER_BEAT);
}

/** `2`, `1/2`, `3/4`: the length as a fraction of a χρόνος in lowest terms. */
export function beatsToString(ticks: number): string {
  const divisor = gcd(ticks, TICKS_PER_BEAT);
  const numerator = Math.trunc(ticks / divisor);
  const denominator = Math.trunc(TICKS_PER_BEAT / divisor);
  return denominator === 1 ? `${numerator}` : `${numerator}/${denominator}`;
}

function gcd(a: number, b: number): number {
  return b === 0 ? Math.max(1, Math.abs(a)) : gcd(b, a % b);
}
