import { moriaFromNi } from '../../audio/tuning';
import { IN_TUNE_MORIA, isInTune } from '../music/intonation-profile';
import type { LadderStep, ModeLadder } from '../music/mode-ladder';

/** «Πού είμαι»: the nearest rung to a sung pitch and how far off it is, in μόρια. */
export interface LadderReading {
  readonly step: LadderStep;
  readonly deviationMoria: number;
}

export function readingLabel(reading: LadderReading): string {
  return reading.step.phthong.label;
}

export function readingInTune(reading: LadderReading, toleranceMoria = IN_TUNE_MORIA): boolean {
  return isInTune(reading.deviationMoria, toleranceMoria);
}

/**
 * Ported from the native `modes/LadderPitchMirror.kt` (ClickUp 1amndjntq97): the first rung with the
 * smallest absolute deviation wins, so a tie goes to the higher rung (the ladder runs highest first).
 */
export function readLadderPitch(ladder: ModeLadder, frequencyHz: number): LadderReading | null {
  if (frequencyHz <= 0 || !Number.isFinite(frequencyHz)) {
    return null;
  }
  const steps = ladder.steps;
  if (steps.length === 0) {
    return null;
  }
  const sungMoria = moriaFromNi(frequencyHz);
  let best = steps[0];
  let bestDeviation = Number.MAX_VALUE;
  for (const step of steps) {
    const deviation = sungMoria - step.moriaFromNi;
    if (Math.abs(deviation) < Math.abs(bestDeviation)) {
      bestDeviation = deviation;
      best = step;
    }
  }
  return { step: best, deviationMoria: bestDeviation };
}
