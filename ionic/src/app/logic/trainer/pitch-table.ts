import { MORIA_PER_OCTAVE, frequencyHz, moriaFromNi, moriaToCents } from '../../audio/tuning';
import { PHTHONG_NAMES, type PhthongName } from '../music/phthong';

/**
 * The natural diatonic table, ported from the native `TrainerPitchTable` (ClickUp 1amndjntq97). Both
 * directions go through the one tuning (`audio/tuning.ts`). Since the native F2 the Trainer plays and
 * listens on a {@link TrainerScale}; this is the reference its default reproduces, and
 * {@link nearestPhthong} is the pitch engine's first match.
 */

/** μόρια above base Νη of each φθόγγος in the natural diatonic scale: Νη 0, Πα 12 … Ζω 64. */
export const DIATONIC_MORIA_FROM_NI: Readonly<Record<PhthongName, number>> = {
  NI: 0,
  PA: 12,
  VOU: 22,
  GA: 30,
  DI: 42,
  KE: 54,
  ZO: 64,
};

/** A detected frequency matched to a φθόγγος: positive deviation = sharp, negative = flat. */
export interface PitchMatch {
  readonly phthong: PhthongName;
  readonly deviationMoria: number;
  /** The frequency the match was made from, unrounded and with its octave; 0 when not given. */
  readonly frequencyHz: number;
}

export function pitchMatch(phthong: PhthongName, deviationMoria: number, frequency = 0): PitchMatch {
  return { phthong, deviationMoria, frequencyHz: frequency };
}

export function deviationCents(match: PitchMatch): number {
  return moriaToCents(match.deviationMoria);
}

export function pitchTableFrequencyHz(phthong: PhthongName, octaveShift = 0): number {
  return frequencyHz(DIATONIC_MORIA_FROM_NI[phthong] + octaveShift * MORIA_PER_OCTAVE);
}

/**
 * The nearest φθόγγος to [frequency], octaves folded away, comparing each with its upper-octave image too
 * so a pitch near the seam (Ζω ↔ Νη') finds the closer one. Null for a non-positive or non-finite input.
 */
export function nearestPhthong(frequency: number): PitchMatch | null {
  if (frequency <= 0 || Number.isNaN(frequency) || !Number.isFinite(frequency)) {
    return null;
  }
  const moria = moriaFromNi(frequency);
  const octave = MORIA_PER_OCTAVE;
  const withinOctave = ((moria % octave) + octave) % octave;
  let best: PhthongName = 'NI';
  let bestDeviation = Number.MAX_VALUE;
  for (const phthong of PHTHONG_NAMES) {
    for (const candidate of [DIATONIC_MORIA_FROM_NI[phthong], DIATONIC_MORIA_FROM_NI[phthong] + octave]) {
      const deviation = withinOctave - candidate;
      if (Math.abs(deviation) < Math.abs(bestDeviation)) {
        bestDeviation = deviation;
        best = phthong;
      }
    }
  }
  return { phthong: best, deviationMoria: bestDeviation, frequencyHz: frequency };
}
