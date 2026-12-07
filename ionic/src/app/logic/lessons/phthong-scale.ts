import { PHTHONG_NAMES, type PhthongName } from '../music/phthong';

/**
 * The seven φθόγγοι in the two orders «Ονόματα Φθόγγων» teaches, ported from the native `lessons/ui/PhthongScale.kt`
 * and the step of its staircase (`PhthongStaircase.kt`), ClickUp 1amndjntq9b.
 */

/** Greek-alphabet order, Α Β Γ Δ Ε Ζ Η: how the names come from the first seven letters. */
export const BY_ALPHABET: readonly PhthongName[] = ['PA', 'VOU', 'GA', 'DI', 'KE', 'ZO', 'NI'];

/** The ascending octave from Νη: Νη Πα Βου Γα Δι Κε Ζω, then Νη again one octave up. */
export const OCTAVE: readonly PhthongName[] = PHTHONG_NAMES;

/** The phthong at scale position [index], wrapping both ways: 7 is Νη again, −1 is Ζω. */
export function phthongAt(index: number): PhthongName {
  const n = OCTAVE.length;
  return OCTAVE[((index % n) + n) % n];
}

/** The theory-prose name of a phthong (Greek Νη Πα …, English Ni Pa …), never the one a sung note shows. */
export function phthongNameKey(phthong: PhthongName): string {
  return phthong === 'VOU' ? 'phthong_bou' : `phthong_${phthong.toLowerCase()}`;
}

/** The staircase's treads run 0 (Νη) to [STAIRCASE_TOP] (Νη one octave up). */
export const STAIRCASE_TOP = OCTAVE.length;

/** How long the marker rests on a tread while it plays, ms. */
export const STAIRCASE_STEP_MS = 720;

/** One beat of the playing staircase: up to the top, then down to the bottom, and up again. */
export function nextStaircaseStep(step: number, ascending: boolean): { step: number; ascending: boolean } {
  if (ascending)
    return step >= STAIRCASE_TOP ? { step: STAIRCASE_TOP - 1, ascending: false } : { step: step + 1, ascending };
  return step <= 0 ? { step: 1, ascending: true } : { step: step - 1, ascending };
}
