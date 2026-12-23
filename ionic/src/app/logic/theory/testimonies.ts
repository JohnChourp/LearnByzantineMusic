import { MODES } from '../music/mode';
import { modeNameKey, openingDescriptionKey } from '../music/mode-resources';
import type { PhthongName } from '../music/phthong';

/**
 * The «Μαρτυρίες» page's model, ported from the native `summary_theory/ui/TestimoniesModel.kt` (ClickUp 1amndjntq9b):
 * the octave row and the modes that start on each φθόγγος. The badges are never written by hand: a column lists the modes
 * that have an opening martyria there, by the 1881 Committee (ClickUp 1amndjnwyb3, 49).
 */

/** A mode that starts on a φθόγγος: its name and what the page says of it there. */
export interface ModeBadge {
  readonly name: string;
  readonly description: string;
}

/** One column: a phthong, its martyria's drawable, its TalkBack text, and the modes that start there. */
export interface Martyria {
  readonly phthong: string;
  readonly drawable: string;
  readonly contentDescription: string;
  readonly modes: readonly ModeBadge[];
}

function badgesFor(phthong: PhthongName): ModeBadge[] {
  return MODES.filter((mode) => mode.openings.includes(phthong)).map((mode) => ({
    name: modeNameKey(mode),
    description: openingDescriptionKey(mode, phthong),
  }));
}

/**
 * The eight columns, Νη Πα Βου Γα Δι Κε Ζω Νη΄: one octave, which is why it begins and ends on Νη. The two Νη have
 * different signs, as in the book (§ 13, p. 35): the opening one is πλ. Δ΄'s, and no mode starts on the octave's.
 */
export const TESTIMONY_ROW: readonly Martyria[] = [
  {
    phthong: 'phthong_ni',
    drawable: 'diatonic_intermediates_testimonial_ni',
    contentDescription: 'cd_testimonial_ni',
    modes: badgesFor('NI'),
  },
  {
    phthong: 'phthong_pa',
    drawable: 'diatonic_intermediates_testimonial_pa',
    contentDescription: 'cd_testimonial_pa',
    modes: badgesFor('PA'),
  },
  {
    phthong: 'phthong_bou',
    drawable: 'diatonic_intermediates_testimonial_bou',
    contentDescription: 'cd_testimonial_bou',
    modes: badgesFor('VOU'),
  },
  {
    phthong: 'phthong_ga',
    drawable: 'diatonic_intermediates_testimonial_ga',
    contentDescription: 'cd_testimonial_ga',
    modes: badgesFor('GA'),
  },
  {
    phthong: 'phthong_di',
    drawable: 'diatonic_intermediates_testimonial_di',
    contentDescription: 'cd_testimonial_di',
    modes: badgesFor('DI'),
  },
  {
    phthong: 'phthong_ke',
    drawable: 'diatonic_intermediates_testimonial_ke',
    contentDescription: 'cd_testimonial_ke',
    modes: badgesFor('KE'),
  },
  {
    phthong: 'phthong_zo',
    drawable: 'diatonic_filamentous_testimonial_zo',
    contentDescription: 'cd_testimonial_zo',
    modes: badgesFor('ZO'),
  },
  {
    phthong: 'phthong_ni_high',
    drawable: 'diatonic_filamentous_testimonial_ni',
    contentDescription: 'cd_testimonial_ni_high',
    modes: [],
  },
];
