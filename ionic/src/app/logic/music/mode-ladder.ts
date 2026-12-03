import { frequencyHz } from '../../audio/tuning';

import type { Phthong } from './phthong';

/** One rung: a φθόγγος, how far it sits from Νη in μόρια, and the pitch it sounds. */
export interface LadderStep {
  readonly phthong: Phthong;
  readonly moriaFromNi: number;
  readonly frequencyHz: number;
}

/**
 * A mode's φθόγγοι with their pitches, **highest first** like the diagram, ported from the native
 * `music/ModeLadder.kt` (ClickUp 1amndjntq97). The base shift is folded in before the frequency, so
 * a transposed ladder is the same arithmetic as an untransposed one.
 */
export class ModeLadder {
  private constructor(readonly steps: readonly LadderStep[]) {}

  get labels(): string[] {
    return this.steps.map((step) => step.phthong.label);
  }

  get frequencies(): number[] {
    return this.steps.map((step) => step.frequencyHz);
  }

  /** The rung for `phthong`, matched by value including octave, or null (never a guess). */
  stepFor(phthong: Phthong): LadderStep | null {
    return this.steps.find((step) => step.phthong.equals(phthong)) ?? null;
  }

  static build(
    ascendingPhthongi: readonly Phthong[],
    ascendingIntervals: readonly number[],
    referenceMoria: number,
    baseShift = 0,
  ): ModeLadder {
    if (ascendingPhthongi.length !== ascendingIntervals.length + 1) {
      throw new Error(
        `a ladder of ${ascendingPhthongi.length} φθόγγοι needs ${ascendingPhthongi.length - 1} intervals, ` +
          `got ${ascendingIntervals.length}`,
      );
    }
    let cumulative = 0;
    const ascending = ascendingPhthongi.map((phthong, index) => {
      if (index > 0) {
        cumulative += ascendingIntervals[index - 1];
      }
      const fromNi = cumulative - referenceMoria + baseShift;
      return { phthong, moriaFromNi: fromNi, frequencyHz: frequencyHz(fromNi) };
    });
    return new ModeLadder(ascending.reverse());
  }
}
