import { PHTHONG_NAMES, Phthong, type PhthongName } from '../music/phthong';

import { type ChroaScale, movedScale, octaveFrom, positions } from './chroai';
import { DIATONIC, ENHARMONIC, HARD_CHROMATIC, type ModeScaleDefinition, SOFT_CHROMATIC } from './scales';

/**
 * The φθορές of the «8 Ήχοι» page (ClickUp 1amndjnwyan), as the 1881 Committee has them (§ 118–121, p. 62): the φθόγγος
 * a φθορά sits on becomes the one its sign shows, and from there the intervals of the others change too, until another
 * φθορά ends it (§ 120).
 *
 * How far the change reaches the book does not say. The app gives every φθόγγος the scale of the φθορά's own ήχος, as
 * § 118 speaks of passing to another ήχος and § 91 (p. 56) goes on «ἐπὶ τὸ βαρὺ καὶ ἐπὶ τὸ ὀξὺ»: owner's decision,
 * 2026-12-28.
 */

/** The signs, as the book prints them (§ 119, p. 62), in the app's own font: the native `PhthoraSign`, by its names. */
export const PHTHORA_SIGNS = {
  DIATONIC_PA: 0x1d0ba,
  DIATONIC_VOU: 0x1d0b6,
  DIATONIC_DI: 0x1d0bd,
  DIATONIC_KE: 0x1d0bf,
  DIATONIC_ZO: 0x1d0c0,
  DIATONIC_NI: 0x1d0c1,
  DIATONIC_HIGH_NI: 0x1d0c2,
  SECOND_DI: 0x1d0c3,
  SECOND_NI: 0x1d0c4,
  PLAGAL_SECOND_PA: 0x1d0c5,
  PLAGAL_SECOND_DI: 0x1d0c7,
  ENHARMONIC: 0x1d0cb,
  THIRD: 0x1d0bb,
} as const;

/** Γ΄'s own sign: the book shows it (§ 119, p. 62) and never says what it does, so no scale takes it. */
export const UNEXPLAINED_PHTHORA = 'THIRD';

export type PhthoraSignName = keyof typeof PHTHORA_SIGNS;
export type PhthoraName = Exclude<PhthoraSignName, typeof UNEXPLAINED_PHTHORA>;
export type PhthoraGroup = 'diatonic' | 'second' | 'plagal_second' | 'enharmonic';

export interface PhthoraDefinition {
  readonly name: PhthoraName;
  readonly group: PhthoraGroup;
  /** What the φθόγγος under it becomes, on [scale]. */
  readonly becomes: PhthongName;
  readonly scale: ModeScaleDefinition;
  /** It is the top of its tetrachord or pentachord, not the base: «Άκου τη διαφορά» goes down from it. */
  readonly top?: true;
}

/** Where a φθορά sits. */
export interface PhthoraPlacement {
  readonly phthora: PhthoraName;
  readonly on: PhthongName;
}

/** In the order of the card: each γένος from its lowest φθόγγος up. */
export const PHTHORAI: readonly PhthoraDefinition[] = [
  // Πλ. Δ΄, § 117, p. 61.
  { name: 'DIATONIC_NI', group: 'diatonic', becomes: 'NI', scale: DIATONIC },
  // Α΄, § 63, p. 51, and Δ΄, § 86, p. 55.
  { name: 'DIATONIC_PA', group: 'diatonic', becomes: 'PA', scale: DIATONIC },
  { name: 'DIATONIC_VOU', group: 'diatonic', becomes: 'VOU', scale: DIATONIC },
  { name: 'DIATONIC_DI', group: 'diatonic', becomes: 'DI', scale: DIATONIC },
  { name: 'DIATONIC_KE', group: 'diatonic', becomes: 'KE', scale: DIATONIC, top: true },
  // Βαρύς, § 110, p. 60.
  { name: 'DIATONIC_ZO', group: 'diatonic', becomes: 'ZO', scale: DIATONIC },
  // The Νη of the Νήτη (§ 117): an octave over the first, so the intervals are the same.
  { name: 'DIATONIC_HIGH_NI', group: 'diatonic', becomes: 'NI', scale: DIATONIC, top: true },
  // Β΄, § 71, pp. 52–53.
  { name: 'SECOND_DI', group: 'second', becomes: 'DI', scale: SOFT_CHROMATIC },
  { name: 'SECOND_NI', group: 'second', becomes: 'NI', scale: SOFT_CHROMATIC, top: true },
  // Πλ. Β΄, § 102, p. 58.
  { name: 'PLAGAL_SECOND_PA', group: 'plagal_second', becomes: 'PA', scale: HARD_CHROMATIC },
  { name: 'PLAGAL_SECOND_DI', group: 'plagal_second', becomes: 'DI', scale: HARD_CHROMATIC, top: true },
  // § 79, pp. 53–54: rising, the base of Ζω Νη Πα Βου or Γα Δι Κε Ζω; falling, the top of Ζω Κε Δι Γα or Βου Πα Νη Ζω.
  // On Γ΄'s scale (§ 73) Γα has them both, 12 12 6 over it and 6 12 12 under it. As Ζω of § 48 (p. 47) it has the same.
  { name: 'ENHARMONIC', group: 'enharmonic', becomes: 'GA', scale: ENHARMONIC },
];

/** The φθορά named [name], or null for none or a name no φθορά has (an old or a broken stored value). */
export function phthoraByName(name: string | null | undefined): PhthoraDefinition | null {
  return PHTHORAI.find((phthora) => phthora.name === name) ?? null;
}

export function phthoraSign(name: PhthoraSignName): string {
  return String.fromCodePoint(PHTHORA_SIGNS[name]);
}

/** Every sign, in the order of the texts `phthores_signs`: the twelve, then Γ΄'s own. */
export const ALL_PHTHORA_SIGNS: readonly string[] = [
  ...PHTHORAI.map(({ name }) => phthoraSign(name)),
  phthoraSign(UNEXPLAINED_PHTHORA),
];

/** What the string `phthora_name_<group>` takes: the φθόγγος of its sign, «Νη΄» for the one of the Νήτη. */
export function phthoraNameArgs({ name, becomes }: PhthoraDefinition): [string] {
  return [new Phthong(becomes, name === 'DIATONIC_HIGH_NI' ? 1 : 0).label];
}

/** A φθορά as it is stored, `<PHTHORA>:<PHTHONG>`; empty for none. */
export function encodePhthora(placement: PhthoraPlacement | null): string {
  return placement ? `${placement.phthora}:${placement.on}` : '';
}

/** The φθορά [stored] keeps; null for none and for an old or broken value. */
export function decodePhthora(stored: string | null | undefined): PhthoraPlacement | null {
  const [name, phthong, ...more] = (stored ?? '').split(':');
  const phthora = phthoraByName(name)?.name;
  const on = PHTHONG_NAMES.find((each) => each === phthong);
  return phthora && on && more.length === 0 ? { phthora, on } : null;
}

export function samePhthora(a: PhthoraPlacement | null | undefined, b: PhthoraPlacement | null | undefined): boolean {
  return (a?.phthora ?? null) === (b?.phthora ?? null) && (a?.on ?? null) === (b?.on ?? null);
}

/** What [phthong] is taken as, «Δι ως Πα», under [placement]. */
export function takenAs({ phthora, on }: PhthoraPlacement, phthong: PhthongName): PhthongName {
  const { becomes } = phthoraByName(phthora)!;
  const steps = PHTHONG_NAMES.indexOf(becomes) - PHTHONG_NAMES.indexOf(on) + PHTHONG_NAMES.indexOf(phthong);
  return PHTHONG_NAMES[(steps + 2 * PHTHONG_NAMES.length) % PHTHONG_NAMES.length];
}

/**
 * [scale] with [placement] on it: the φθόγγος under the sign keeps its pitch, and every other stands from it as the
 * φθόγγος it is taken as stands on the φθορά's own scale. It always fits: the intervals are a scale's own.
 */
export function applyPhthora(scale: ModeScaleDefinition, placement: PhthoraPlacement): ChroaScale {
  const definition = phthoraByName(placement.phthora)!;
  const own = positions(octaveFrom(definition.scale.base), definition.scale.intervals);
  const before = positions(octaveFrom(scale.base), scale.intervals);
  const names = [...before.keys()];
  const at = names.indexOf(placement.on);
  // From the φθόγγος under the sign up to [name], along the φθορά's scale, within the octave.
  const over = (name: PhthongName): number =>
    (own.get(takenAs(placement, name))! - own.get(definition.becomes)! + 72) % 72;
  const after = new Map(
    names.map((name, i) => [name, before.get(placement.on)! + over(name) - (i < at ? 72 : 0)] as const),
  );
  return movedScale(scale, before, after, definition.scale.genus)!;
}
