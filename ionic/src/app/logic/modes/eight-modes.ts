import { MORIA_PER_OCTAVE } from '../../audio/tuning';
import { type Mode, modeOf } from '../music/mode';
import type { ModeLadder } from '../music/mode-ladder';
import { modeNameKey } from '../music/mode-resources';
import type { PhthongName } from '../music/phthong';

import { isonBase } from './ison-drone';
import { type Genus, type ModeScaleDefinition, scaleOf } from './scales';

/**
 * The «8 Ήχοι» page's catalogue, ported from the native `modes/ui/EightModeUiModels.kt`, `ModeGenusPalette.kt`,
 * `ModeTheoryCatalog.kt` and the pure parts of `ModeScaleDiagram.kt` (ClickUp 1amndjntq9b). Text is string keys.
 */
export interface EightMode {
  readonly mode: Mode;
  readonly selectorName: string;
  readonly selectorGenus: string;
  readonly apichima: string;
  readonly apichimaAlternative: string | null;
  readonly apichimaSyllables: string;
  readonly apichimaAlternativeSyllables: string | null;
}

function eightMode(key: string, selectorName: string, selectorGenus: string, alternative = false): EightMode {
  return {
    mode: modeOf(key),
    selectorName,
    selectorGenus,
    apichima: `mode_apichima_${key}`,
    apichimaAlternative: alternative ? `mode_apichima_alternative_${key}` : null,
    apichimaSyllables: `mode_apichima_syllables_${key}`,
    apichimaAlternativeSyllables: alternative ? `mode_apichima_alternative_syllables_${key}` : null,
  };
}

/**
 * The eight ήχοι in the page's order, which groups them by γένος and is **not** the order of the cycle: tone Β΄ is
 * row 6. Always go through the key ([eightModesIndexOf]).
 */
export const EIGHT_MODES: readonly EightMode[] = [
  eightMode('first', 'mode_first', 'mode_genus_diatonic'),
  eightMode('fourth', 'mode_fourth', 'mode_genus_diatonic', true),
  eightMode('plagal_first', 'mode_selector_plagal_first', 'mode_genus_diatonic'),
  eightMode('plagal_fourth', 'mode_selector_plagal_fourth', 'mode_genus_diatonic'),
  eightMode('third', 'mode_third', 'mode_genus_enharmonic'),
  eightMode('varys', 'mode_varys', 'mode_genus_enharmonic'),
  eightMode('second', 'mode_second', 'mode_genus_chromatic_second'),
  eightMode('plagal_second', 'mode_selector_plagal_second', 'mode_genus_chromatic_plagal_second'),
];

/** The row of a stored or passed mode key, or null when it names none. */
export function eightModesIndexOf(key: string | null | undefined): number | null {
  const index = EIGHT_MODES.findIndex((row) => row.mode.key === key);
  return index >= 0 ? index : null;
}

export function eightModeName(row: EightMode): string {
  return modeNameKey(row.mode);
}

export function eightModeScale(row: EightMode): ModeScaleDefinition {
  return scaleOf(row.mode);
}

/** The γένος colours: one accent family each, the same on the legend, the picker, the ladder and the badge. */
export type GenusAccent = 'gold' | 'purple' | 'blue' | 'orange';

export const GENUS_ORDER: readonly Genus[] = ['DIATONIC', 'SOFT_CHROMATIC', 'HARD_CHROMATIC', 'ENHARMONIC'];

const GENUS_ACCENTS: Readonly<Record<Genus, { accent: GenusAccent; name: string }>> = {
  DIATONIC: { accent: 'gold', name: 'eight_modes_genus_diatonic' },
  SOFT_CHROMATIC: { accent: 'purple', name: 'eight_modes_genus_soft_chromatic' },
  HARD_CHROMATIC: { accent: 'blue', name: 'eight_modes_genus_hard_chromatic' },
  ENHARMONIC: { accent: 'orange', name: 'eight_modes_genus_enharmonic' },
};

export function genusAccent(genus: Genus): { accent: GenusAccent; name: string } {
  return GENUS_ACCENTS[genus];
}

/** The timbres the page offers, in its order. */
export const TIMBRE_OPTIONS = [
  { timbre: 'CLEAN', label: 'eight_modes_timbre_clean' },
  { timbre: 'SOFT', label: 'eight_modes_timbre_soft' },
  { timbre: 'CRYSTAL', label: 'eight_modes_timbre_crystal' },
] as const;

/* ----------------------------- The ladder's geometry ----------------------------- */

/** px per μόριο: the cells' heights teach the sizes of the intervals. */
export const PX_PER_MORIA = 4;
/** Only enough for the number to stay legible: a taller floor would draw a 4-μόρια step as tall as a 12. */
export const MIN_SEGMENT_PX = 22;
export const PILL_HEIGHT_PX = 26;

/** The cells' heights, top → bottom, one per interval. */
export function segmentHeights(intervalsTopToBottom: readonly number[]): number[] {
  return intervalsTopToBottom.map((moria) => Math.max(MIN_SEGMENT_PX, moria * PX_PER_MORIA));
}

/** The centre of each φθόγγος, top → bottom, inset by half a pill so the end pills sit inside the column. */
export function boundaries(heights: readonly number[]): number[] {
  let y = PILL_HEIGHT_PX / 2;
  return [y, ...heights.map((height) => (y += height))];
}

/**
 * The φθόγγος nearest to [y], or -1 past the top or the bottom of the column ([height]): a drag off the ends stops
 * the tone, as the native gesture does.
 */
export function indexForY(y: number, centres: readonly number[], height: number): number {
  if (y < 0 || y > height) return -1;
  let best = 0;
  let bestDistance = Number.POSITIVE_INFINITY;
  centres.forEach((centre, index) => {
    const distance = Math.abs(y - centre);
    if (distance < bestDistance) {
      bestDistance = distance;
      best = index;
    }
  });
  return best;
}

/** The rungs, top → bottom, that hold [name] in any octave. */
export function rungsOf(ladder: ModeLadder, name: PhthongName): Set<number> {
  const indices = new Set<number>();
  ladder.steps.forEach((step, index) => {
    if (step.phthong.name === name) indices.add(index);
  });
  return indices;
}

/**
 * The rungs the ladder and the keyboard mark as the base of [mode]: the φθόγγος its ison is held on, in every octave,
 * so they name the same one as «Ίσον σε … (βάση)» (owner's decision, 2026-12-23, ClickUp 1amndjnwyb3). Until then it
 * was the φθόγγος the scale is built from, Πα or Νη, another one in six of the eight ήχοι. The native `baseIndices`.
 * With [second], the base of the mode's second scale.
 */
export function baseIndices(mode: Mode, ladder: ModeLadder, second = false): Set<number> {
  return rungsOf(ladder, isonBase(mode, second).name);
}

/**
 * For each φθόγγος, top → bottom, how many μόρια it sits above the nearest base **below** it: «Δι, 30 μόρια πάνω από τη
 * βάση» places it inside its own octave, as the interval is taught. The φθόγγοι under the lowest base are measured from
 * the base an octave under that one, since the ladder repeats by octave. Null on a ladder with no base, and for a rung
 * an octave or more under every base (no ήχος has one).
 */
export function moriaFromNearestBaseBelow(
  intervalsTopToBottom: readonly number[],
  tonics: ReadonlySet<number>,
): (number | null)[] {
  const count = intervalsTopToBottom.length + 1;
  const result: (number | null)[] = Array.from({ length: count }, () => null);
  let sinceBase: number | null = null;
  for (let i = count - 1; i >= 0; i--) {
    if (tonics.has(i)) {
      result[i] = 0;
      sinceBase = 0;
    } else if (sinceBase !== null) {
      sinceBase += intervalsTopToBottom[i];
      result[i] = sinceBase;
    }
  }
  if (tonics.size === 0) return result;
  let underBase = 0;
  for (let i = Math.max(...tonics) + 1; i < count; i++) {
    underBase += intervalsTopToBottom[i - 1];
    result[i] = underBase < MORIA_PER_OCTAVE ? MORIA_PER_OCTAVE - underBase : null;
  }
  return result;
}

/* ----------------------------- The details card's theory ----------------------------- */

export interface ModeTheoryStyleRow {
  readonly styleName: string;
  /**
   * Where the style has its base (βάση). The ison and the ladder have one base for each scale of an ήχος, whatever the
   * style, while the book gives some ήχοι another one for each style. Only Ionic has it (ClickUp 1amndjnwybe).
   */
  readonly base: string;
  readonly system: string;
  readonly dominants: string;
  /** How high and how low the melody goes (έκταση). Only Ionic has it (ClickUp 1amndjnwybd). */
  readonly range: string;
  /** Where a phrase rests: the imperfect cadences (ατελείς), then the perfect ones (εντελείς). */
  readonly cadences: string;
  /** Where the hymn ends (τελικές). */
  readonly finalCadences: string;
}

export interface ModeTheory {
  readonly styleRows: readonly ModeTheoryStyleRow[];
  readonly modulations: string;
  readonly attractions: string;
  /** The φθορές of the ήχος, a line for each: what the φθόγγος it sits on becomes. */
  readonly phthores: string;
  /** The sign of each line of [phthores], a character of the app's own font. */
  readonly phthoraSigns: readonly string[];
}

/** The signs of the φθορές, as the 1881 Committee prints them (§ 119, p. 62): the native `PhthoraSign`, by its names. */
const PHTHORA_SIGNS = {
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

const NOT_STATED = 'mode_theory_not_stated_by_committee';

/** The dominants, the cadences and the final cadences of a style. */
type Notes = readonly [dominants: string, cadences: string, finalCadences: string];

const notes = (key: string): Notes => [
  `mode_theory_dominants_${key}`,
  `mode_theory_cadences_${key}`,
  `mode_theory_final_cadences_${key}`,
];

const styleRow = (
  style: string,
  base: string,
  system: string,
  range: string,
  [dominants, cadences, finalCadences]: Notes,
): ModeTheoryStyleRow => ({
  styleName: `mode_theory_style_${style}`,
  base,
  system,
  dominants,
  range,
  cadences,
  finalCadences,
});

const base = (key: string) => `mode_theory_base_${key}`;
const system = (key: string) => `mode_theory_system_${key}`;
const range = (key: string) => `mode_theory_range_${key}`;

/** The 1881 Committee's διαπασών, from its general rule (§ 48–49, pp. 47–48), where the ήχος's own paragraphs name none. */
const DIAPASON = system('diapason');

/** Heirmologic, sticheraric, papadic. */
type OfEachStyle = readonly [eirmologic: string, sticheraric: string, papadic: string];
const ofAll = (key: string): OfEachStyle => [key, key, key];
/** The range of the heirmologic, and the one that the sticheraric and the papadic share. */
const ranges = (key: string): OfEachStyle => [
  range(`${key}_eirmologic`),
  range(`${key}_sticheraric`),
  range(`${key}_sticheraric`),
];

/** The three styles, each with its base, its range, the notes given for it and its system. */
function rows(
  bases: OfEachStyle,
  [ofEirmologic, ofSticheraric, ofPapadic]: OfEachStyle,
  eirmologic: Notes,
  sticheraric: Notes,
  papadic: Notes,
  systems: OfEachStyle = ofAll(DIAPASON),
): ModeTheoryStyleRow[] {
  return [
    styleRow('eirmologic', bases[0], systems[0], ofEirmologic, eirmologic),
    styleRow('sticheraric', bases[1], systems[1], ofSticheraric, sticheraric),
    styleRow('papadic', bases[2], systems[2], ofPapadic, papadic),
  ];
}

function theory(
  key: string,
  styleRows: ModeTheoryStyleRow[],
  ...phthoraSigns: (keyof typeof PHTHORA_SIGNS)[]
): ModeTheory {
  return {
    styleRows,
    modulations: `mode_theory_modulations_${key}`,
    attractions: `mode_theory_attractions_${key}`,
    phthores: `mode_theory_phthores_${key}`,
    phthoraSigns: phthoraSigns.map((name) => String.fromCodePoint(PHTHORA_SIGNS[name])),
  };
}

/** The 1881 Committee gives Β΄ perfect and final cadences for the heirmologic style alone (§ 70, p. 52). */
const SECOND: Notes = [notes('second_sticheraric')[0], notes('second_sticheraric')[1], NOT_STATED];

/**
 * What the details card shows of each ήχος, by its key (the native `ModeTheoryCatalog`, its fields this page reads). The
 * bases, the systems, the dominants, the ranges and the cadences are what the 1881 Committee writes, with the paragraphs
 * beside each ήχος (owner's decisions, 2026-12-23 and, for the ranges and the bases, 2026-12-28; ClickUp 1amndjnwybd and
 * 1amndjnwybe). So are the modulations, the attractions in μόρια, and the φθορές with their signs; their paragraphs are in
 * the native catalog.
 *
 * In the ranges the book often says only «up to Βου» or «down to Κε»: the ΄ of a high φθόγγος, and the word for a low one,
 * are the card's.
 */
export const MODE_THEORY: Readonly<Record<string, ModeTheory>> = {
  // § 55, p. 49 (the base and the system); § 58, p. 50; § 61 (the range: none for the papadic) and § 62, p. 51.
  first: theory(
    'first',
    rows(
      ofAll(base('first')),
      [range('first_eirmologic'), range('first_sticheraric'), NOT_STATED],
      notes('first_eirmologic'),
      notes('first_sticheraric'),
      notes('first_papadic'),
      ofAll(system('first')),
    ),
    'DIATONIC_PA',
    'DIATONIC_KE',
  ),
  // § 64, pp. 51–52 (the base, of the sticheraric and the papadic); the note of p. 52 makes the heirmologic a Πλ. Β΄, and it
  // ends on Πα (§ 70). § 67 and § 70, p. 52; the first list of each is given for every style but the heirmologic. § 69 (the
  // range), of the ήχος.
  second: theory(
    'second',
    rows(
      [base('second_eirmologic'), base('second_sticheraric'), base('second_sticheraric')],
      ofAll(range('second')),
      notes('second_eirmologic'),
      SECOND,
      SECOND,
    ),
    'SECOND_DI',
    'SECOND_NI',
  ),
  // § 72 and its note, p. 53 (the base: in the papadic, Νη on Γα); § 75, § 77 (the range, of the ήχος) and § 78, p. 53; § 75
  // names the heirmologic and the sticheraric only.
  third: theory(
    'third',
    rows([base('ga'), base('ga'), base('ga_as_ni')], ofAll(range('third')), notes('third'), notes('third'), [
      NOT_STATED,
      notes('third')[1],
      notes('third')[2],
    ]),
    'ENHARMONIC',
    'THIRD',
  ),
  // § 80 and its note, p. 54 (the base and the system); § 82, p. 54; § 84 (the range) and § 85, p. 55.
  fourth: theory(
    'fourth',
    rows(
      [base('bou'), base('pa'), base('di')],
      [range('fourth_eirmologic'), range('fourth_sticheraric'), range('fourth_papadic')],
      notes('fourth_eirmologic'),
      notes('fourth_sticheraric'),
      notes('fourth_papadic'),
      ofAll(system('fourth')),
    ),
    'DIATONIC_PA',
    'DIATONIC_VOU',
    'DIATONIC_DI',
  ),
  // § 87, pp. 55–56 (the base); § 91–92, p. 56 (the system: from Κε «as from Πα», up to Βου΄ «as Κε» and down to Γα «as
  // Ζω», which the τροχός would leave Γα; the book does not name it, so § 48–49 do); § 90 and § 92 (the range), p. 56; § 93,
  // pp. 56–57.
  plagal_first: theory(
    'plagal_first',
    rows(
      [base('plagal_first_eirmologic'), base('pa'), base('pa')],
      ranges('plagal_first'),
      notes('plagal_first_eirmologic'),
      notes('plagal_first_sticheraric'),
      notes('plagal_first_sticheraric'),
      [system('plagal_first_eirmologic'), DIAPASON, DIAPASON],
    ),
    'DIATONIC_KE',
    'ENHARMONIC',
  ),
  // § 95 and § 98, p. 57 (the base; § 98 the dominants too); § 100 (the range) and § 101, p. 58.
  plagal_second: theory(
    'plagal_second',
    rows(
      [base('plagal_second_eirmologic'), base('plagal_second_sticheraric'), base('plagal_second_sticheraric')],
      ranges('plagal_second'),
      notes('plagal_second_eirmologic'),
      notes('plagal_second_sticheraric'),
      notes('plagal_second_sticheraric'),
    ),
    'PLAGAL_SECOND_PA',
    'PLAGAL_SECOND_DI',
  ),
  // § 103, pp. 58–59 (the base); § 106, p. 59; § 108 (the range), pp. 59–60; § 109, p. 60; the papadic is the diatonic Βαρύς.
  varys: theory(
    'varys',
    rows(
      [base('ga'), base('ga'), base('varys_papadic')],
      [range('varys_eirmologic'), range('varys_sticheraric'), range('varys_papadic')],
      notes('varys'),
      notes('varys'),
      notes('varys_papadic'),
    ),
    'ENHARMONIC',
    'DIATONIC_ZO',
  ),
  // § 111, p. 60 (the base: Νη of the sticheraric and the papadic, Γα of some melodies, some heirmologic too; that the other
  // heirmologic have Νη comes from § 116–117). § 113 and § 116, p. 61, the same for every style; § 115 (the range), p. 61.
  plagal_fourth: theory(
    'plagal_fourth',
    rows(
      ofAll(base('plagal_fourth')),
      [range('plagal_fourth_eirmologic'), range('plagal_fourth_sticheraric'), range('plagal_fourth_papadic')],
      notes('plagal_fourth'),
      notes('plagal_fourth'),
      notes('plagal_fourth'),
    ),
    'DIATONIC_NI',
    'DIATONIC_HIGH_NI',
  ),
};
