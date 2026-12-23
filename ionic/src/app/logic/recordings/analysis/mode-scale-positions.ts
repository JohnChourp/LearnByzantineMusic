import { MORIA_PER_OCTAVE } from '../../../audio/tuning';
import { type ChroaName, applyChroa, chroaByName } from '../../modes/chroai';
import { isonBase } from '../../modes/ison-drone';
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
 * 1amndjnu39m). A χρόα that does not fit the mode leaves the scale as it is. Where the χρόα moves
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
 * The φθόγγος the melody is assumed to start on unless the user picks another: the base of the mode's ison, since that
 * is what a singer who practises over the ison starts from. Until 2026-12-23 it was the one martyria the mode had
 * then, another φθόγγος in Β΄, Δ΄, Πλ. Β΄ and Βαρύς (owner's decision, ClickUp 1amndjnwybn).
 */
export function defaultStartPhthong(mode: Mode): PhthongName {
  return isonBase(mode).name;
}
