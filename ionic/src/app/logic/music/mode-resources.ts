import type { Mode } from './mode';
import type { PhthongName } from './phthong';

/**
 * The resources of each ήχος in one place, ported from the native `modes/ModeResources.kt` (ClickUp 1amndjntq9b): its
 * name, and what «Μαρτυρίες» says of each of its openings. The calendar's tone names, «Μαρτυρίες» and the 8 Ήχοι rows read them
 * here, so no screen keeps a copy.
 */

/** `mode_first` … `mode_plagal_fourth`. */
export function modeNameKey(mode: Mode): string {
  return `mode_${mode.key}`;
}

/**
 * What «Μαρτυρίες» says of the mode under one of its openings: `mode_theory_sign_second_desc`, and with the φθόγγος for
 * a mode of more than one, `mode_theory_sign_first_ke_desc`.
 */
export function openingDescriptionKey(mode: Mode, opening: PhthongName): string {
  const at = mode.openings.length > 1 ? `_${opening.toLowerCase()}` : '';
  return `mode_theory_sign_${mode.key}${at}_desc`;
}
