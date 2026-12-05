import type { Mode } from './mode';

/**
 * The resources of each ήχος in one place, ported from the native `modes/ModeResources.kt` (ClickUp 1amndjntq9b): its
 * name, and its martyria's sign and description. The calendar's tone names, «Μαρτυρίες» and the 8 Ήχοι rows read them
 * here, so no screen keeps a copy.
 */

/** `mode_first` … `mode_plagal_fourth`. */
export function modeNameKey(mode: Mode): string {
  return `mode_${mode.key}`;
}

/**
 * The drawable of the mode's martyria sign, the same image on its theory page and in «Μαρτυρίες». Α΄ and Β΄ share Πα's;
 * πλ. Δ΄ has the filamentous Νη of the octave, not the opening Νη.
 */
export function martyriaSignDrawable(mode: Mode): string {
  switch (mode.name) {
    case 'FIRST':
    case 'SECOND':
      return 'diatonic_intermediates_testimonial_pa';
    case 'THIRD':
      return 'diatonic_intermediates_testimonial_ga';
    case 'FOURTH':
      return 'diatonic_intermediates_testimonial_bou';
    case 'PLAGAL_FIRST':
      return 'diatonic_intermediates_testimonial_ke';
    case 'PLAGAL_SECOND':
      return 'diatonic_intermediates_testimonial_di';
    case 'VARYS':
      return 'diatonic_filamentous_testimonial_zo';
    case 'PLAGAL_FOURTH':
      return 'diatonic_filamentous_testimonial_ni';
  }
}

/** What the mode's martyria sign says: `mode_theory_sign_first_desc` … */
export function martyriaDescriptionKey(mode: Mode): string {
  return `mode_theory_sign_${mode.key}_desc`;
}
