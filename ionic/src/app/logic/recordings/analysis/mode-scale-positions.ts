import { MORIA_PER_OCTAVE } from '../../../audio/tuning';
import { type ChroaName, applyChroa, chroaByName } from '../../modes/chroai';
import { type ModeScaleDefinition, scaleOf } from '../../modes/scales';
import type { Mode } from '../../music/mode';
import type { PhthongName } from '../../music/phthong';

/**
 * Where the seven φθόγγοι sit in a mode's scale, in μόρια above Νη (0 ≤ position < 72), ported from the
 * native `analysis/ModeScalePositions.kt` (ClickUp 1amndjntq9a). Indexed by the order of `PHTHONG_NAMES`
 * (Νη, Πα, Βου, Γα, Δι, Κε, Ζω), from the same interval tables the 8 Ήχοι screen uses.
 */
export function positionsForMode(mode: Mode, chroa: ChroaName | null = null): number[] {
  return positionsForDefinition(analysisScale(mode, chroa));
}

/**
 * The scale an analysis places the notes on: [mode]'s, with [chroa] on it as the 8 Ήχοι page puts it (ClickUp
 * 1amndjnu39m). A χρόα that does not fit the mode (Σπάθη in Πλ. Β΄) leaves the scale as it is. Where the χρόα moves
 * Νη the positions are still measured from the new Νη: the calibration on the starting φθόγγος absorbs the shift.
 */
export function analysisScale(mode: Mode, chroa: ChroaName | null): ModeScaleDefinition {
  const scale = scaleOf(mode);
  return applyChroa(scale, chroaByName(chroa))?.scale ?? scale;
}

export function positionsForDefinition(definition: ModeScaleDefinition): number[] {
  const intervals = definition.intervals;
  if (intervals.length !== 7 || intervals.reduce((a, b) => a + b, 0) !== MORIA_PER_OCTAVE) {
    throw new Error('A scale needs 7 intervals summing to 72 moria');
  }
  const sumOfFirst = (count: number): number => intervals.slice(0, count).reduce((a, b) => a + b, 0);
  if (definition.base === 'NI') {
    // Νη-based tables start at Νη: Νη 0, Πα = i0, Βου = i0 + i1, …
    return Array.from({ length: 7 }, (_, index) => sumOfFirst(index));
  }
  // Πα-based tables start at Πα; Νη sits one interval (the last) below it.
  const niBelowPa = intervals[6];
  return Array.from({ length: 7 }, (_, index) => (index === 0 ? 0 : niBelowPa + sumOfFirst(index - 1)));
}

/**
 * The φθόγγος the melody is assumed to start on unless the user picks another: the mode's martyria.
 * Deliberately not a style's base, as in the native app.
 */
export function defaultStartPhthong(mode: Mode): PhthongName {
  return mode.martyria;
}
