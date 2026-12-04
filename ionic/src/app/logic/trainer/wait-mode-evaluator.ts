import { MORIA_PER_OCTAVE, frequencyHz, moriaFromNi } from '../../audio/tuning';
import { readLadderPitch } from '../modes/ladder-pitch-mirror';
import { WAIT_HOLD_MS, isInTune } from '../music/intonation-profile';
import type { LadderStep, ModeLadder } from '../music/mode-ladder';

import { PracticeCursor } from './trainer-helpers';

/**
 * A sung pitch read against the φθόγγος the line waits on, ported from the native `TargetReading`
 * (ClickUp 1amndjntq97). The voice is moved by whole octaves as close to the target as it goes; [nearest]
 * is the rung that folded pitch is closest to, read the «Πού είμαι» way.
 */
export interface TargetReading {
  readonly target: LadderStep;
  readonly nearest: LadderStep;
  /** Signed μόρια from the target: positive = sharp (sing lower), negative = flat (sing higher). */
  readonly offsetMoria: number;
}

/** On the target: it is the nearest rung, and within [toleranceMoria] of it. */
export function isOnTarget(reading: TargetReading, toleranceMoria: number): boolean {
  return sameStep(reading.nearest, reading.target) && isInTune(reading.offsetMoria, toleranceMoria);
}

function sameStep(a: LadderStep, b: LadderStep): boolean {
  return a.phthong.equals(b.phthong) && a.moriaFromNi === b.moriaFromNi && a.frequencyHz === b.frequencyHz;
}

export function readTarget(target: LadderStep, ladder: ModeLadder, frequency: number): TargetReading | null {
  if (frequency <= 0 || !Number.isFinite(frequency)) {
    return null;
  }
  const octave = MORIA_PER_OCTAVE;
  const targetMoria = target.moriaFromNi;
  const away = moriaFromNi(frequency) - targetMoria;
  const offset = away - octave * Math.round(away / octave);
  const reading = readLadderPitch(ladder, frequencyHz(targetMoria + offset));
  return reading ? { target, nearest: reading.step, offsetMoria: offset } : null;
}

/** What one frame of the microphone did to the waiting line. */
export interface WaitFrame {
  readonly targetIndex: number | null;
  readonly reading: TargetReading | null;
  readonly onTarget: boolean;
  readonly heldMillis: number;
  readonly advanced: boolean;
}

export interface WaitModeRun {
  readonly noteCount: number;
  readonly skips: number;
  readonly lockMillis: readonly number[];
}

/**
 * «Παραλλαγή με αναμονή», ported from the native `WaitModeEvaluator`: the line moves on only when the
 * φθόγγος it waits on is held within the tolerance for the hold time, in capture time — or on a skip.
 */
export class WaitModeEvaluator {
  private cursorValue: PracticeCursor;
  private skipCount = 0;
  private waitingSinceMillis: number | null = null;
  private holdStartMillis: number | null = null;
  private readonly lockMillis: number[] = [];

  constructor(
    private readonly targets: readonly LadderStep[],
    private readonly ladder: ModeLadder,
    readonly toleranceMoria: number,
    private readonly holdMillis = Math.round(WAIT_HOLD_MS),
  ) {
    this.cursorValue = PracticeCursor.start(targets.length);
  }

  get cursor(): PracticeCursor {
    return this.cursorValue;
  }

  get skips(): number {
    return this.skipCount;
  }

  /** The run is over: every note was held or skipped. An empty line has nothing to wait on. */
  get isComplete(): boolean {
    return this.targets.length === 0 || this.cursorValue.round > 0;
  }

  get currentIndex(): number | null {
    return this.isComplete ? null : this.cursorValue.current;
  }

  onFrame(frequency: number | null, capturedAtMillis: number): WaitFrame {
    const index = this.currentIndex;
    if (index === null) {
      return { targetIndex: null, reading: null, onTarget: false, heldMillis: 0, advanced: false };
    }
    this.waitingSinceMillis ??= capturedAtMillis;
    const since = this.waitingSinceMillis;
    const reading = frequency === null ? null : readTarget(this.targets[index], this.ladder, frequency);
    if (reading === null || !isOnTarget(reading, this.toleranceMoria)) {
      this.holdStartMillis = null;
      return { targetIndex: index, reading, onTarget: false, heldMillis: 0, advanced: false };
    }
    this.holdStartMillis ??= capturedAtMillis;
    const held = capturedAtMillis - this.holdStartMillis;
    if (held < this.holdMillis) {
      return { targetIndex: index, reading, onTarget: true, heldMillis: held, advanced: false };
    }
    this.lockMillis.push(capturedAtMillis - since);
    this.moveOn();
    return { targetIndex: index, reading, onTarget: true, heldMillis: held, advanced: true };
  }

  /** «Παράλειψη»: the one way on without the voice. */
  skip(): boolean {
    if (this.isComplete) {
      return false;
    }
    this.skipCount++;
    this.moveOn();
    return true;
  }

  result(): WaitModeRun {
    return { noteCount: this.targets.length, skips: this.skipCount, lockMillis: [...this.lockMillis] };
  }

  private moveOn(): void {
    this.cursorValue = this.cursorValue.advance();
    this.waitingSinceMillis = null;
    this.holdStartMillis = null;
  }
}

/** A median time to lock above this is slow: 3 seconds of searching per φθόγγος. */
export const SLOW_MEDIAN_MS = 3_000;

/** The median time to lock of the notes that were held, or null when none was. */
export function medianLockMillis(lockMillis: readonly number[]): number | null {
  if (lockMillis.length === 0) {
    return null;
  }
  const sorted = [...lockMillis].sort((a, b) => a - b);
  const middle = Math.trunc(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[middle] : Math.trunc((sorted[middle - 1] + sorted[middle]) / 2);
}

/** The stars at the end of a run: 0 when nothing was sung, else 3 less skips and slowness, never under 1. */
export function waitModeStars(run: WaitModeRun): number {
  if (run.lockMillis.length === 0) {
    return 0;
  }
  let stars = 3;
  if (run.skips > 0) {
    stars--;
  }
  if (run.skips * 4 > run.noteCount) {
    stars--;
  }
  const median = medianLockMillis(run.lockMillis);
  if (median !== null && median > SLOW_MEDIAN_MS) {
    stars--;
  }
  return Math.max(1, stars);
}
