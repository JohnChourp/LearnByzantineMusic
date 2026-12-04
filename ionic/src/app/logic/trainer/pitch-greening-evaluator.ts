import { IN_TUNE_MORIA, LIVE_HOP_MS, LIVE_MIN_STABLE_MS, framesIn, isInTune } from '../music/intonation-profile';
import type { PhthongName } from '../music/phthong';

import type { PitchMatch } from './pitch-table';

/** Verdict for one target note once the singer has produced a stable φθόγγος for it. */
export interface GreeningResult {
  readonly targetIndex: number;
  readonly matched: boolean;
  readonly sungPhthong: PhthongName;
}

/** {@link LIVE_MIN_STABLE_MS} counted in live frames: 3. */
export const DEFAULT_MIN_STABLE_FRAMES = framesIn(LIVE_MIN_STABLE_MS, LIVE_HOP_MS);

/**
 * The voice check («πρασίνισμα»), ported from the native `PitchGreeningEvaluator` (ClickUp 1amndjntq97):
 * fed one match per frame (null = silence), a φθόγγος held for the stable frames commits the current
 * target — green when it is the expected one and in tune — and the line moves on, right or wrong.
 */
export class PitchGreeningEvaluator {
  private index = 0;
  private candidate: PhthongName | null = null;
  private stableFrames = 0;
  private segmentCommitted = false;

  constructor(
    private readonly targets: readonly PhthongName[],
    readonly toleranceMoria = IN_TUNE_MORIA,
    private readonly minStableFrames = DEFAULT_MIN_STABLE_FRAMES,
  ) {}

  get currentTargetIndex(): number {
    return this.index;
  }

  get isComplete(): boolean {
    return this.index >= this.targets.length;
  }

  currentTarget(): PhthongName | null {
    return this.targets[this.index] ?? null;
  }

  onFrame(match: PitchMatch | null): GreeningResult | null {
    if (this.isComplete) {
      return null;
    }
    const phthong = match?.phthong ?? null;
    if (match === null || phthong === null) {
      this.resetSegment();
      return null;
    }
    if (phthong !== this.candidate) {
      this.candidate = phthong;
      this.stableFrames = 1;
      this.segmentCommitted = false;
      return null;
    }
    this.stableFrames++;
    if (this.segmentCommitted || this.stableFrames < this.minStableFrames) {
      return null;
    }
    const target = this.targets[this.index];
    const matched = phthong === target && isInTune(match.deviationMoria, this.toleranceMoria);
    const result = { targetIndex: this.index, matched, sungPhthong: phthong };
    this.index++;
    // The same φθόγγος next: a held note may commit it too after another stable window.
    if (!this.isComplete && this.targets[this.index] === phthong) {
      this.stableFrames = 0;
      this.segmentCommitted = false;
    } else {
      this.segmentCommitted = true;
    }
    return result;
  }

  reset(): void {
    this.index = 0;
    this.resetSegment();
  }

  private resetSegment(): void {
    this.candidate = null;
    this.stableFrames = 0;
    this.segmentCommitted = false;
  }
}
