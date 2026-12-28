import { frequencyHz } from '../../audio/tuning';
import type { Mode, ModeName } from '../music/mode';
import { ModeLadder } from '../music/mode-ladder';
import { PHTHONG_DISPLAY, PHTHONG_NAMES, parsePhthong, Phthong, type PhthongName } from '../music/phthong';

/**
 * The four scales of the eight ήχοι and the mode → scale table, ported from the native
 * `modes/EightModeScaleDefinitions.kt`, `ModeLadders.kt` and `ModeScaleFrequencies.kt`
 * (ClickUp 1amndjntq97). Intervals are in μόρια, one octave, ascending from the base.
 */
export type Genus = 'DIATONIC' | 'SOFT_CHROMATIC' | 'HARD_CHROMATIC' | 'ENHARMONIC';
export type ScaleBase = 'PA' | 'NI';

/** The lowest octave a ladder starts in: the diagram spans three octaves from one below home. */
export const LOW_OCTAVE = -1;
/** Every ladder the app draws, plays and listens against spans three octaves. */
export const LADDER_OCTAVES = 3;

export class ModeScaleDefinition {
  constructor(
    readonly genus: Genus,
    readonly base: ScaleBase,
    readonly intervals: readonly number[],
    /**
     * Where the scale's own Νη sounds, in μόρια above the tuning's Νη. 0 for every scale but the hard chromatic: that
     * one is anchored on its base Πα, which keeps the diatonic Πα's pitch, and its Νη is only 4 μόρια below it.
     */
    readonly niOffset = 0,
  ) {}

  get basePhthong(): string {
    return new Phthong(this.base).label;
  }

  get upperBase(): string {
    return new Phthong(this.base, 1).label;
  }

  ladder(octaves: number, reference = new Phthong('NI'), baseShift = 0, lowestOctave = LOW_OCTAVE): ModeLadder {
    return ModeLadder.build(
      this.ascendingPhthongi(octaves, lowestOctave),
      this.repeatedIntervals(octaves),
      this.referenceMoria(reference, octaves, lowestOctave),
      baseShift,
    );
  }

  repeatedIntervals(octaves: number): number[] {
    if (!(octaves > 0)) {
      throw new Error('octaves must be positive');
    }
    return Array.from({ length: octaves }, () => this.intervals).flat();
  }

  ascendingPhthongi(octaves: number, lowestOctave = LOW_OCTAVE): Phthong[] {
    return ascendingPhthongi(this.base, octaves, lowestOctave);
  }

  ascendingPhthongs(octaves: number): string[] {
    return this.ascendingPhthongi(octaves).map((phthong) => phthong.label);
  }

  intervalPairs(): { from: string; to: string; moria: number }[] {
    const phthongs = singleOctavePhthongs(this.base);
    return this.intervals.map((moria, index) => ({ from: phthongs[index], to: phthongs[index + 1], moria }));
  }

  intervalSummary(): string {
    return this.intervalPairs()
      .map((pair) => `${pair.from}-${pair.to} ${pair.moria}`)
      .join(', ');
  }

  /**
   * How far above the bottom of the ladder the pitch it is measured from sits, in μόρια: [reference], less the scale's
   * [niOffset], whichever φθόγγος [reference] is.
   */
  referenceMoria(reference: Phthong, octaves: number, lowestOctave = LOW_OCTAVE): number {
    const ladder = this.ascendingPhthongi(octaves, lowestOctave);
    const referenceIndex = ladder.findIndex((phthong) => phthong.equals(reference));
    if (referenceIndex < 0) {
      throw new Error(
        `reference phthong ${reference.label} is not present in ${ladder.map((p) => p.label).join(', ')}`,
      );
    }
    let cumulative = 0;
    const repeated = this.repeatedIntervals(octaves);
    for (let i = 0; i < referenceIndex; i++) {
      cumulative += repeated[i];
    }
    return cumulative - this.niOffset;
  }

  referenceMoriaFromBottom(referencePhthong: string, octaves: number): number {
    const reference = parsePhthong(referencePhthong);
    if (!reference) {
      throw new Error(`reference phthong ${referencePhthong} is not a φθόγγος`);
    }
    return this.referenceMoria(reference, octaves);
  }
}

/** Α΄: Πα–Βου 5, Βου–Γα 4, Γα–Δι 6, Δι–Κε 6, … τμήματα of the 1881 Committee (§ 56, pp. 49–50; diagram, p. 33), doubled. */
export const DIATONIC = new ModeScaleDefinition('DIATONIC', 'PA', [10, 8, 12, 12, 10, 8, 12]);
/** Β΄: Νη–Πα 4, Πα–Βου 7, Βου–Γα 4, Γα–Δι 6, … τμήματα of the 1881 Committee (§ 65, p. 52), doubled. */
export const SOFT_CHROMATIC = new ModeScaleDefinition('SOFT_CHROMATIC', 'NI', [8, 14, 8, 12, 8, 14, 8]);
/** Πλ. Β΄: Πα–Βου 3, Βου–Γα 10, Γα–Δι 2, Δι–Κε 6, … τμήματα of the 1881 Committee (§ 96, p. 57), doubled. */
export const HARD_CHROMATIC = new ModeScaleDefinition('HARD_CHROMATIC', 'PA', [6, 20, 4, 12, 6, 20, 4], 8);
/** Γ΄: Γα–Δι 6, Δι–Κε 6, Κε–Ζω 3, … Πα–Βου 6, Βου–Γα 3 τμήματα of the 1881 Committee (§ 73, p. 53), doubled. */
export const ENHARMONIC = new ModeScaleDefinition('ENHARMONIC', 'NI', [12, 12, 6, 12, 12, 6, 12]);
/**
 * Βαρύς: the enharmonic scale with the low Βου, Πα–Βου 3, Βου–Γα 6 τμήματα of the 1881 Committee (Πρόλογος,
 * pp. 20–21, and § 48, p. 47), doubled. § 104 (p. 59) prints Γ΄'s numbers instead; it is most likely on the sheet
 * added in 1904, and the pages of 1888 hold over it (owner's decision, 2026-12-23, ClickUp `1amndjnwybn`).
 */
export const ENHARMONIC_VARYS = new ModeScaleDefinition('ENHARMONIC', 'NI', [12, 6, 12, 12, 12, 6, 12]);

/** The one mode → scale table. */
export const SCALE_BY_MODE: Readonly<Record<ModeName, ModeScaleDefinition>> = {
  FIRST: DIATONIC,
  SECOND: SOFT_CHROMATIC,
  THIRD: ENHARMONIC,
  FOURTH: DIATONIC,
  PLAGAL_FIRST: DIATONIC,
  PLAGAL_SECOND: HARD_CHROMATIC,
  VARYS: ENHARMONIC_VARYS,
  PLAGAL_FOURTH: DIATONIC,
};

export function scaleOf(mode: Mode): ModeScaleDefinition {
  return SCALE_BY_MODE[mode.name];
}

export function ascendingPhthongi(base: ScaleBase, octaves: number, lowestOctave = LOW_OCTAVE): Phthong[] {
  if (!(octaves > 0)) {
    throw new Error('octaves must be positive');
  }
  let current = new Phthong(base, lowestOctave);
  const ladder = [current];
  for (let i = 0; i < PHTHONG_NAMES.length * octaves; i++) {
    current = current.next();
    ladder.push(current);
  }
  return ladder;
}

export function singleOctavePhthongs(base: ScaleBase): string[] {
  const start = PHTHONG_NAMES.indexOf(base);
  const rotated: PhthongName[] = [...PHTHONG_NAMES.slice(start), ...PHTHONG_NAMES.slice(0, start)];
  return [...rotated.map((name) => PHTHONG_DISPLAY[name].displayName), new Phthong(base, 1).label];
}

/** The ladder every screen uses: the mode's scale over three octaves with its «Μεταφορά βάσης». */
export function modeLadder(modeOrScale: Mode | ModeScaleDefinition, baseShiftMoria: number): ModeLadder {
  const scale = modeOrScale instanceof ModeScaleDefinition ? modeOrScale : scaleOf(modeOrScale);
  return scale.ladder(LADDER_OCTAVES, new Phthong('NI'), baseShiftMoria);
}

/** The diagram's frequencies, top to bottom, from intervals and where Νη sits from the bottom. */
export function frequenciesTopToBottom(
  ascendingIntervals: readonly number[],
  referenceMoriaFromBottom: number,
  baseShiftMoria: number,
): number[] {
  let current = 0;
  const cumulative = [0, ...ascendingIntervals.map((interval) => (current += interval))];
  return cumulative.map((moria) => frequencyHz(moria - referenceMoriaFromBottom + baseShiftMoria)).reverse();
}
