import { PHTHONG_NAMES, type PhthongName } from '../../music/phthong';

import type { SungNote } from './phthong-segmenter';

/** One step of lining the sung notes up with the expected melody: indices into each list. */
export type AlignmentStep =
  | { readonly kind: 'Match'; readonly expected: number; readonly sung: number }
  | { readonly kind: 'Substitution'; readonly expected: number; readonly sung: number }
  | { readonly kind: 'Missing'; readonly expected: number }
  | { readonly kind: 'Extra'; readonly sung: number };

export class AlignmentResult {
  constructor(
    readonly steps: readonly AlignmentStep[],
    readonly expectedCount: number,
  ) {}

  get matches(): number {
    return this.steps.filter((step) => step.kind === 'Match').length;
  }

  get extras(): number {
    return this.steps.filter((step) => step.kind === 'Extra').length;
  }

  /** Share of the expected notes sung right, 0..1. */
  get accuracy(): number {
    return this.expectedCount === 0 ? 0 : this.matches / this.expectedCount;
  }
}

/**
 * «How correct was I», ported from the native `analysis/SequenceAligner.kt` (ClickUp 1amndjntq9a): the
 * minimum-edit alignment (Levenshtein) of the φθόγγοι to be sung against those recognised. Octaves are
 * ignored; order matters, timing does not. On ties a match or substitution wins over a gap, so notes stay
 * paired.
 */
export function align(expected: readonly PhthongName[], sung: readonly PhthongName[]): AlignmentResult {
  const rows = expected.length + 1;
  const cols = sung.length + 1;
  const cost = Array.from({ length: rows }, (_, i) =>
    Array.from({ length: cols }, (_, j) => (i === 0 ? j : j === 0 ? i : 0)),
  );
  for (let i = 1; i < rows; i++) {
    for (let j = 1; j < cols; j++) {
      const diagonal = cost[i - 1][j - 1] + (expected[i - 1] === sung[j - 1] ? 0 : 1);
      cost[i][j] = Math.min(diagonal, cost[i - 1][j] + 1, cost[i][j - 1] + 1);
    }
  }
  const steps: AlignmentStep[] = [];
  let i = expected.length;
  let j = sung.length;
  while (i > 0 || j > 0) {
    if (i > 0 && j > 0) {
      const same = expected[i - 1] === sung[j - 1];
      if (cost[i][j] === cost[i - 1][j - 1] + (same ? 0 : 1)) {
        steps.push({ kind: same ? 'Match' : 'Substitution', expected: i - 1, sung: j - 1 });
        i--;
        j--;
        continue;
      }
    }
    if (i > 0 && cost[i][j] === cost[i - 1][j] + 1) {
      steps.push({ kind: 'Missing', expected: i - 1 });
      i--;
    } else {
      steps.push({ kind: 'Extra', sung: j - 1 });
      j--;
    }
  }
  return new AlignmentResult(steps.reverse(), expected.length);
}

/**
 * Steps on the scale from [from] up to [to], the nearer way round the seven φθόγγοι, -3..+3: the expected
 * melody carries no octaves. Πα sung as Γα is 2 up, Πα sung as Ζω is 2 down.
 */
export function scaleSteps(from: PhthongName, to: PhthongName): number {
  const size = PHTHONG_NAMES.length;
  const up = (((PHTHONG_NAMES.indexOf(to) - PHTHONG_NAMES.indexOf(from)) % size) + size) % size;
  return up > Math.floor(size / 2) ? up - size : up;
}

/**
 * A comparison as it was computed: the alignment, and the expected melody and sung notes its indices point
 * into. The screen reads every step through these two lists, never through newer ones.
 */
export class MelodyComparison {
  private constructor(
    readonly expected: readonly PhthongName[],
    readonly notes: readonly SungNote[],
    readonly alignment: AlignmentResult,
  ) {}

  /** How many steps of the scale the φθόγγος sung at [step] lies from the expected one; positive is higher. */
  stepsOff(step: Extract<AlignmentStep, { kind: 'Substitution' }>): number {
    return scaleSteps(this.expected[step.expected], this.notes[step.sung].phthong);
  }

  /** [notes] compared with [expected], or null when either is empty. */
  static of(expected: readonly PhthongName[], notes: readonly SungNote[]): MelodyComparison | null {
    if (expected.length === 0 || notes.length === 0) return null;
    return new MelodyComparison(
      expected,
      notes,
      align(
        expected,
        notes.map((note) => note.phthong),
      ),
    );
  }
}
