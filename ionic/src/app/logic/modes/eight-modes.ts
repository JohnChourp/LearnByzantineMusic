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
 */
export function baseIndices(mode: Mode, ladder: ModeLadder): Set<number> {
  return rungsOf(ladder, isonBase(mode).name);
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
  readonly system: string;
  readonly dominantsCadences: string;
}

export interface ModeTheory {
  readonly styleRows: readonly ModeTheoryStyleRow[];
  readonly modulations: string;
  readonly attractions: string;
  readonly phthores: string;
}

const NOT_SPECIFIED = 'mode_theory_not_specified';

function rows(
  eirmologic: [system: string, dominants: string],
  sticheraric: [system: string, dominants: string],
): ModeTheoryStyleRow[] {
  return [
    { styleName: 'mode_theory_style_eirmologic', system: eirmologic[0], dominantsCadences: eirmologic[1] },
    { styleName: 'mode_theory_style_sticheraric', system: sticheraric[0], dominantsCadences: sticheraric[1] },
    { styleName: 'mode_theory_style_papadic', system: NOT_SPECIFIED, dominantsCadences: NOT_SPECIFIED },
  ];
}

function theory(key: string, styleRows: ModeTheoryStyleRow[], phthores = NOT_SPECIFIED): ModeTheory {
  return {
    styleRows,
    modulations: `mode_theory_modulations_${key}`,
    attractions: `mode_theory_attractions_${key}`,
    phthores,
  };
}

const S = 'mode_theory_system_';
const D = 'mode_theory_dominants_';

/** What the details card shows of each ήχος, by its key (the native `ModeTheoryCatalog`, its fields this page reads). */
export const MODE_THEORY: Readonly<Record<string, ModeTheory>> = {
  first: theory(
    'first',
    rows([`${S}octave_pentachord`, `${D}first_eirmologic`], [`${S}octave_pentachord`, `${D}first_sticheraric`]),
  ),
  second: theory(
    'second',
    rows([`${S}pentachord_trochos`, `${D}second_eirmologic`], [`${S}pentachord_trochos`, `${D}second_sticheraric`]),
  ),
  third: theory(
    'third',
    rows([`${S}tetrachord_triphonia`, `${D}third_eirmologic`], [`${S}tetrachord_triphonia`, `${D}third_sticheraric`]),
    'mode_theory_phthores_third',
  ),
  fourth: theory(
    'fourth',
    rows([`${S}octave_diapason`, `${D}fourth_eirmologic`], [`${S}octave_diapason`, `${D}fourth_sticheraric`]),
  ),
  plagal_first: theory(
    'plagal_first',
    rows([`${S}pentachord`, `${D}plagal_first_eirmologic`], [`${S}octave_pentachord`, `${D}plagal_first_sticheraric`]),
  ),
  plagal_second: theory(
    'plagal_second',
    rows(
      [`${S}pentachord_trochos`, `${D}plagal_second_eirmologic`],
      [`${S}pentachord_trochos`, `${D}plagal_second_sticheraric`],
    ),
  ),
  varys: theory(
    'varys',
    rows([`${S}tetrachord_triphonia`, NOT_SPECIFIED], [`${S}tetrachord_triphonia`, `${D}varys_sticheraric`]),
  ),
  plagal_fourth: theory(
    'plagal_fourth',
    rows([`${S}octave`, `${D}plagal_fourth_eirmologic`], [`${S}tetrachord`, `${D}plagal_fourth_sticheraric`]),
  ),
};
