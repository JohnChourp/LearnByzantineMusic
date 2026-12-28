import type { Mode } from '../music/mode';
import type { ModeLadder } from '../music/mode-ladder';
import { PHTHONG_NAMES, Phthong, type PhthongName } from '../music/phthong';

import { type Genus, LADDER_OCTAVES, ModeScaleDefinition, scaleOf } from './scales';

/**
 * The three χρόες of the «8 Ήχοι» page, Ζυγός, Κλιτόν and Σπάθη (ClickUp 1amndjnu38p), as the 1881 Committee has them
 * (§ 122, pp. 62–63; 1 τμήμα is 2 μόρια). A change of the numbers later is a change of [CHROAI] alone:
 *
 * - Ζυγός and Κλιτόν sit on Δι and take the whole pentachord under it: Νη 18 Πα 4 Βου 16 Γα 4 Δι, and
 *   Νη 12 Πα 14 Βου 12 Γα 4 Δι.
 * - Σπάθη moves only the two φθόγγοι beside its own, to 4 μόρια from it. The book does not say which φθόγγος it sits
 *   on: Κε alone is the owner's choice (2026-12-06, 02.3 of that task).
 * - On a scale that is not the diatonic (02.2) a χρόα is where its φθόγγοι sit **around its centre**. The centre stays
 *   where the ήχος puts it and the others take the χρόα's places, whatever the ήχος had there (Ζυγός and Κλιτόν in
 *   Πλ. Β΄ move Νη too, since that scale's Νη–Δι is 34, not 42).
 */
export type ChroaName = 'ZYGOS' | 'KLITON' | 'SPATHI';

export interface ChroaDefinition {
  readonly name: ChroaName;
  /** The φθόγγος the χρόα sits on; it never moves. */
  readonly centre: PhthongName;
  /** Its sign, from the app's own font (Noto Sans Byzantine Music, SIL OFL 1.1). */
  readonly sign: string;
  /** Where each φθόγγος it moves sits, in μόρια from the centre: below is negative. */
  readonly places: Readonly<Partial<Record<PhthongName, number>>>;
  /** What «Άκου τη διαφορά» plays: from the first of [below] under the centre up to the first [above] over it. */
  readonly demo: { readonly below: PhthongName; readonly above: PhthongName };
  /** Its name, a string key. */
  readonly label: string;
}

export const CHROAI: readonly ChroaDefinition[] = [
  {
    name: 'ZYGOS',
    centre: 'DI',
    sign: String.fromCodePoint(0x1d0c8),
    places: { NI: -42, PA: -24, VOU: -20, GA: -4 },
    demo: { below: 'NI', above: 'DI' },
    label: 'chroa_zygos',
  },
  {
    name: 'KLITON',
    centre: 'DI',
    sign: String.fromCodePoint(0x1d0c9),
    places: { NI: -42, PA: -30, VOU: -16, GA: -4 },
    demo: { below: 'NI', above: 'DI' },
    label: 'chroa_kliton',
  },
  {
    name: 'SPATHI',
    centre: 'KE',
    sign: String.fromCodePoint(0x1d0ca),
    places: { DI: -4, ZO: 4 },
    // One more on each side, so that the two it moves are heard against what stays.
    demo: { below: 'GA', above: 'NI' },
    label: 'chroa_spathi',
  },
];

const OCTAVE_MORIA = 72;

/** The χρόα named [name], or null for none or a name no χρόα has (an old or a broken stored value). */
export function chroaByName(name: string | null | undefined): ChroaDefinition | null {
  return CHROAI.find((chroa) => chroa.name === name) ?? null;
}

/**
 * A χρόα stored with the mode it was chosen for, `<modeKey>:<CHROA>`, empty for none (the recording analysis,
 * ClickUp 1amndjnu39m, and the Melody Trainer, 1amndjnu39n). The mode kept with it brings a χρόα back only on that mode.
 */
export function encodeModeChroa(modeKey: string, chroa: ChroaName | null): string {
  return chroa === null ? '' : `${modeKey}:${chroa}`;
}

/** The χρόα [stored] keeps for [modeKey]; null for none, another mode, or an old or broken value. */
export function decodeModeChroa(stored: string | null | undefined, modeKey: string): ChroaName | null {
  const colon = stored?.lastIndexOf(':') ?? -1;
  if (!stored || colon < 0 || stored.slice(0, colon) !== modeKey) return null;
  return chroaByName(stored.slice(colon + 1))?.name ?? null;
}

/** One φθόγγος a χρόα, or a φθορά, moved, with how far: up is positive. */
export interface ChroaMove {
  readonly phthong: PhthongName;
  readonly moria: number;
}

/** A move as the page writes it, with a real minus: «+8», «−6». */
export function signedMoria(moria: number): string {
  return `${moria > 0 ? '+' : '−'}${Math.abs(moria)}`;
}

/** A scale with a χρόα, or a φθορά (`phthorai.ts`), on it. */
export interface ChroaScale {
  readonly scale: ModeScaleDefinition;
  /**
   * How far it moved Νη, in μόρια. Every ladder measures from Νη, so a ladder of [scale] is built that much higher
   * ([chroaLadder]) and the centre, and every φθόγγος that did not move, keeps its pitch.
   */
  readonly niMoria: number;
  /** The φθόγγοι it moved, in the order of the scale from its base; one it left in place is not here. */
  readonly moves: readonly ChroaMove[];
}

/**
 * [scale] with [chroa] on it: the φθόγγοι of the χρόα take its places around its centre, the rest stay. Without a
 * χρόα, the scale itself; null when the χρόα does not fit the scale ([chroaFits]).
 */
export function applyChroa(scale: ModeScaleDefinition, chroa: ChroaDefinition | null): ChroaScale | null {
  if (!chroa) return { scale, niMoria: 0, moves: [] };
  const names = octaveFrom(scale.base);
  const before = positions(names, scale.intervals);
  const after = new Map(before);
  const centre = before.get(chroa.centre)!;
  for (const [name, place] of Object.entries(chroa.places) as [PhthongName, number][]) {
    const target = centre + place;
    // The same φθόγγος in whichever octave lies nearest its place, whatever the scale's base.
    after.set(name, target + OCTAVE_MORIA * Math.round((before.get(name)! - target) / OCTAVE_MORIA));
  }
  return movedScale(scale, before, after);
}

/**
 * [scale] with its φθόγγοι moved from [before] to [after], both μόρια over its base before the move, in one octave up
 * from it; of [genus] from then on. Null when one would cross another.
 */
export function movedScale(
  scale: ModeScaleDefinition,
  before: ReadonlyMap<PhthongName, number>,
  after: ReadonlyMap<PhthongName, number>,
  genus: Genus = scale.genus,
): ChroaScale | null {
  const names = [...before.keys()];
  const intervals = names.map((name, i) => {
    const next = i + 1 < names.length ? after.get(names[i + 1])! : after.get(names[0])! + OCTAVE_MORIA;
    return next - after.get(name)!;
  });
  if (intervals.some((moria) => moria <= 0)) return null;
  const moves = names
    .map((phthong) => ({ phthong, moria: after.get(phthong)! - before.get(phthong)! }))
    .filter((move) => move.moria !== 0);
  return {
    scale: new ModeScaleDefinition(genus, scale.base, intervals, scale.niOffset),
    niMoria: after.get('NI')! - before.get('NI')!,
    moves,
  };
}

/**
 * Whether [chroa] fits [scale]: its places cross no φθόγγος the scale keeps. Every χρόα fits every ήχος since
 * Πλ. Β΄ took its own base (ClickUp 1amndjnwyam); the pages still offer one that does not fit disabled, with the reason.
 */
export function chroaFits(scale: ModeScaleDefinition, chroa: ChroaDefinition): boolean {
  return applyChroa(scale, chroa) !== null;
}

/** [chroa] when it fits [mode]'s scale, else none. */
export function fittingChroa(mode: Mode, chroa: ChroaName | null): ChroaName | null {
  const definition = chroaByName(chroa);
  return definition && chroaFits(scaleOf(mode), definition) ? definition.name : null;
}

/** The ladder every view of the page uses: [chroaScale]'s three octaves, with the «Μεταφορά βάσης». */
export function chroaLadder(chroaScale: ChroaScale, baseShiftMoria: number): ModeLadder {
  return chroaScale.scale.ladder(LADDER_OCTAVES, new Phthong('NI'), baseShiftMoria + chroaScale.niMoria);
}

/** The scale's seven φθόγγοι, one octave up from its base. */
export function octaveFrom(base: PhthongName): PhthongName[] {
  const start = PHTHONG_NAMES.indexOf(base);
  return [...PHTHONG_NAMES.slice(start), ...PHTHONG_NAMES.slice(0, start)];
}

/** Each φθόγγος's place in μόρια above the base, one octave. */
export function positions(names: readonly PhthongName[], intervals: readonly number[]): Map<PhthongName, number> {
  let moria = 0;
  return new Map(names.map((name, i) => [name, i === 0 ? 0 : (moria += intervals[i - 1])]));
}
