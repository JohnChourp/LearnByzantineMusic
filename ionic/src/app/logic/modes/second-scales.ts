import { type Mode, type ModeName, modeFromKey } from '../music/mode';
import { Phthong } from '../music/phthong';

import { DIATONIC, ModeScaleDefinition, scaleOf } from './scales';

/**
 * The second scales that the 1881 Committee gives three ήχοι beside the one of `SCALE_BY_MODE` (ClickUp 1amndjnwyb3,
 * points 8, 55 and 56). Only the 8 Ήχοι page offers them, and only in this app (owner's choice, 2026-12-23): every other
 * tool stays on the mode's own scale. The Committee also names a mixed scale of the slow sticheraric Βαρύς (§ 108,
 * p. 60) without a number for it, so the app has none.
 */
export interface SecondScale {
  readonly scale: ModeScaleDefinition;
  /** The names of the mode's own scale and of this one on the page, string keys. */
  readonly ownLabel: string;
  readonly label: string;
  /** What the page says of it while it is chosen, a string key. */
  readonly note: string;
  /** The γένος with its intervals under the mode's name in the picker, a string key, when it is not the mode's. */
  readonly selectorGenus?: string;
  /** Where its ison is held and its δεσπόζοντες, when they are not the mode's. */
  readonly base?: Phthong;
  readonly dominants?: readonly Phthong[];
}

/**
 * Πλ. Α΄: «τὸ πρῶτον [τετράχορδον] διατονικὸν καὶ τὸ δεύτερον ἐναρμόνιον» (§ 88, p. 56). The book prints no numbers. An
 * enharmonic tetrachord is two major tones and a semitone (§ 47, p. 46), and between Κε and Πα΄ the scale of Γ΄ has them
 * as Κε–Ζω 3, Ζω–Νη 6, Νη–Πα 6 τμήματα (§ 73, p. 53), doubled here.
 */
export const DIATONIC_ENHARMONIC = new ModeScaleDefinition('DIATONIC', 'PA', [10, 8, 12, 12, 6, 12, 12]);

/**
 * Πλ. Β΄, the mixed scale of its sticheraric and papadic melodies (note of § 96, p. 57): the first tetrachord chromatic,
 * the second the diatonic one of Δ΄, joined to it on Δι. That one is Δι–Κε 6, Κε–Ζω 5, Ζω–Νη 4 τμήματα (§ 45, p. 46),
 * and Νη–Πα΄ is the 6 that are left of the 36. Its Νη is the diatonic one, so it needs no offset.
 */
export const CHROMATIC_DIATONIC = new ModeScaleDefinition('HARD_CHROMATIC', 'PA', [6, 20, 4, 12, 10, 8, 12]);

const LOW_ZO = new Phthong('ZO', -1);

const SECOND_SCALES: Readonly<Partial<Record<ModeName, SecondScale>>> = {
  PLAGAL_FIRST: {
    scale: DIATONIC_ENHARMONIC,
    ownLabel: 'mode_theory_scale_diatonic',
    label: 'second_scale_plagal_first',
    note: 'second_scale_plagal_first_note',
  },
  PLAGAL_SECOND: {
    scale: CHROMATIC_DIATONIC,
    ownLabel: 'second_scale_plagal_second_own',
    label: 'second_scale_plagal_second',
    note: 'second_scale_plagal_second_note',
  },
  // The papadic Βαρύς: diatonic, on the diatonic Ζω (§ 103–104, pp. 58–59); its δεσπόζοντες, § 106 (p. 59).
  VARYS: {
    scale: DIATONIC,
    ownLabel: 'mode_theory_scale_enharmonic',
    label: 'mode_theory_scale_diatonic',
    note: 'second_scale_varys_note',
    selectorGenus: 'mode_genus_diatonic',
    base: LOW_ZO,
    dominants: [LOW_ZO, new Phthong('PA'), new Phthong('GA'), new Phthong('DI')],
  },
};

/** The mode's second scale, or null for a mode of one. */
export function secondScaleOf(mode: Mode): SecondScale | null {
  return SECOND_SCALES[mode.name] ?? null;
}

/** The mode's second scale when [second] asks for it and it has one, else its own. */
export function modeScale(mode: Mode, second = false): ModeScaleDefinition {
  return (second ? secondScaleOf(mode)?.scale : undefined) ?? scaleOf(mode);
}

/** A mode, and which of its two scales; [second] is absent when the mode has one, or when nothing said which. */
export interface ModeOnScale {
  readonly mode: Mode;
  readonly second?: boolean;
}

/**
 * A mode and its scale as one key, for the background ison: the phone's own code carries it as it is, and hands it back
 * with an index into «Ίσον σε…»'s choices, which are not the same on the two scales. `varys:own`, `varys:second`, and
 * the plain key for a mode of one scale.
 */
export function modeScaleKey(mode: Mode, second = false): string {
  return secondScaleOf(mode) ? `${mode.key}:${second ? 'second' : 'own'}` : mode.key;
}

/** What a [modeScaleKey] names; a plain mode key says no scale. Null when it names no mode. */
export function modeOfScaleKey(key: string | null | undefined): ModeOnScale | null {
  const [modeKey, scale] = (key ?? '').split(':');
  const mode = modeFromKey(modeKey);
  if (!mode) return null;
  const says = secondScaleOf(mode) !== null && (scale === 'own' || scale === 'second');
  return says ? { mode, second: scale === 'second' } : { mode };
}
