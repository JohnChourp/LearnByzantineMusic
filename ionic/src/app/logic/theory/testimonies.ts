import { MODES } from '../music/mode';
import { martyriaDescriptionKey, martyriaSignDrawable, modeNameKey } from '../music/mode-resources';

/**
 * The «Μαρτυρίες» page's model, ported from the native `summary_theory/ui/TestimoniesModel.kt` (ClickUp 1amndjntq9b):
 * the octave row and the modes that use each martyria. The badges are never written by hand: a column lists the modes
 * whose martyria sign is its drawable, so a badge cannot name a mode whose sign the column does not draw.
 */

/** A mode that uses a martyria: its name and the app's own description of the sign. */
export interface ModeBadge {
  readonly name: string;
  readonly description: string;
}

/** One column: a phthong, its martyria's drawable, its TalkBack text, and the modes that use it. */
export interface Martyria {
  readonly phthong: string;
  readonly drawable: string;
  readonly contentDescription: string;
  readonly modes: readonly ModeBadge[];
}

function badgesFor(drawable: string): ModeBadge[] {
  return MODES.filter((mode) => martyriaSignDrawable(mode) === drawable).map((mode) => ({
    name: modeNameKey(mode),
    description: martyriaDescriptionKey(mode),
  }));
}

function martyria(phthong: string, drawable: string, contentDescription: string): Martyria {
  return { phthong, drawable, contentDescription, modes: badgesFor(drawable) };
}

/**
 * The eight columns, Νη Πα Βου Γα Δι Κε Ζω Νη΄: one octave, which is why it begins and ends on Νη. The two Νη have
 * different signs: the opening one backs no mode, the filamentous one of the octave backs πλ. Δ΄. Πα is the only one
 * with two modes (Α΄ and Β΄).
 */
export const TESTIMONY_ROW: readonly Martyria[] = [
  martyria('phthong_ni', 'diatonic_intermediates_testimonial_ni', 'cd_testimonial_ni'),
  martyria('phthong_pa', 'diatonic_intermediates_testimonial_pa', 'cd_testimonial_pa'),
  martyria('phthong_bou', 'diatonic_intermediates_testimonial_bou', 'cd_testimonial_bou'),
  martyria('phthong_ga', 'diatonic_intermediates_testimonial_ga', 'cd_testimonial_ga'),
  martyria('phthong_di', 'diatonic_intermediates_testimonial_di', 'cd_testimonial_di'),
  martyria('phthong_ke', 'diatonic_intermediates_testimonial_ke', 'cd_testimonial_ke'),
  martyria('phthong_zo', 'diatonic_filamentous_testimonial_zo', 'cd_testimonial_zo'),
  martyria('phthong_ni_high', 'diatonic_filamentous_testimonial_ni', 'cd_testimonial_ni_high'),
];
