import { MORIA_PER_OCTAVE, moriaFromNi } from '../../audio/tuning';
import { heldIson } from '../modes/ison-drone';
import { BASE_SHIFT_DEFAULT_MORIA, clampBaseShift } from '../music/base-shift';
import { MODES } from '../music/mode';

/**
 * «Βρες τη φωνή σου», ported from the native `voice/VoiceRangeAdvisor` (ClickUp 1amndjntq9c).
 *
 * It takes the lowest and the highest note a singer holds comfortably and returns one global «Μεταφορά βάσης»
 * that seats every mode's scale in that voice.
 * - The modes' ison bases lie on average [VOICE_ANCHOR_MORIA] above Νη.
 * - The advice puts that average [VOICE_BASE_FRACTION] of the way up the range.
 * - The result is folded into ±36 μόρια, as the listening folds octaves.
 *
 * Νη stays 220 Hz: the result is a shift in μόρια, never a new reference pitch.
 */

/** How far up the comfortable range the modes' bases should sit, on average. */
export const VOICE_BASE_FRACTION = 0.3;

/** Pitches the pitch engine can report at all: YIN's own limits. */
export const LOWEST_HEARD_HZ = 70;
export const HIGHEST_HEARD_HZ = 1200;

/** How many detections make a held note: about half a second of steady voice. */
export const MIN_HELD_SAMPLES = 10;

/** Only the most recent detections count: the note as it settles, not the slide into it. */
export const MAX_HELD_SAMPLES = 80;

/** The suggestion, and what it rests on, so the page can explain it. */
export interface VoiceRangeAdvice {
  readonly lowestHz: number;
  readonly highestHz: number;
  readonly globalShiftMoria: number;
  /** The comfortable range in octaves. */
  readonly octaves: number;
}

/** Where the eight modes' ison bases sit on average, in μόρια above Νη, with no shift: 27.75. */
export const VOICE_ANCHOR_MORIA: number =
  MODES.reduce((sum, mode) => {
    const base = heldIson({ mode, baseShiftMoria: BASE_SHIFT_DEFAULT_MORIA });
    if (base === null) throw new Error(`${mode.key}: no ison base on its own ladder`);
    return sum + base.moriaFromNi;
  }, 0) / MODES.length;

/** Whether the pitch engine can report [frequencyHz] at all. */
export function isHeardPitch(frequencyHz: number): boolean {
  return frequencyHz >= LOWEST_HEARD_HZ && frequencyHz <= HIGHEST_HEARD_HZ;
}

/**
 * The note a singer held: the median of what was heard, which a stray octave jump or the slide into the note
 * cannot move. Null when too little was heard to call it a note.
 */
export function heldPitchHz(heardHz: readonly number[]): number | null {
  const usable = heardHz.filter(isHeardPitch).slice(-MAX_HELD_SAMPLES);
  if (usable.length < MIN_HELD_SAMPLES) return null;
  const sorted = [...usable].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

/**
 * The global shift for a voice that is comfortable from [lowestHz] to [highestHz]. Null when that is not a range:
 * the high note not above the low one, or either outside what can be heard.
 */
export function adviseVoiceRange(lowestHz: number, highestHz: number): VoiceRangeAdvice | null {
  if (!isHeardPitch(lowestHz) || !isHeardPitch(highestHz) || highestHz <= lowestHz) return null;
  const low = moriaFromNi(lowestHz);
  const high = moriaFromNi(highestHz);
  const target = low + VOICE_BASE_FRACTION * (high - low);
  const ideal = target - VOICE_ANCHOR_MORIA;
  // Modulo the octave, to the nearest: the listening folds octaves, so this is the same voice.
  const folded = ideal - MORIA_PER_OCTAVE * Math.round(ideal / MORIA_PER_OCTAVE);
  return {
    lowestHz,
    highestHz,
    // `+ 0` turns the -0 that `Math.round` gives just under 0 into 0, as Kotlin's `Int` has no -0.
    globalShiftMoria: clampBaseShift(Math.round(folded) + 0),
    octaves: (high - low) / MORIA_PER_OCTAVE,
  };
}
