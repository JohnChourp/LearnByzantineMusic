import type { PhthongName } from '../music/phthong';

import { type PlannedNoteEvent, eventEndMillis } from './playback-planner';

/** Timing verdict for one target note of the rhythm exercise. */
export interface RhythmVerdict {
  readonly noteIndex: number;
  readonly matched: boolean;
  /** Signed onset error in ms: positive = the singer started late, negative = early. */
  readonly onsetErrorMillis: number;
  /** Signed duration error in ms: positive = held too long, negative = too short. */
  readonly durationErrorMillis: number;
}

export const DEFAULT_ONSET_TOLERANCE_MILLIS = 250;
export const DEFAULT_DURATION_TOLERANCE_RATIO = 0.5;
export const DEFAULT_MIN_DURATION_TOLERANCE_MILLIS = 150;
export const RHYTHM_COUNTDOWN_SECONDS = 5;

/**
 * The rhythm exercise, ported from the native `RhythmTimingEvaluator` (ClickUp 1amndjntq97). Fed one frame
 * per window after the countdown, it cuts the voice into sung segments and judges each against the note of
 * the playback plan it belongs to. With [requirePitch] a segment is a run of one in-tune φθόγγος and must
 * match the note's too. A legato run is split at the scheduled boundaries, except on the last note.
 */
export class RhythmTimingEvaluator {
  private readonly judged: boolean[];
  private judgedCount = 0;
  private singing = false;
  private segmentStart = -1;
  private segmentNote = -1;
  private segmentPhthong: PhthongName | null = null;

  constructor(
    private readonly plan: readonly PlannedNoteEvent[],
    private readonly requirePitch = false,
    private readonly onsetToleranceMillis = DEFAULT_ONSET_TOLERANCE_MILLIS,
    private readonly durationToleranceRatio = DEFAULT_DURATION_TOLERANCE_RATIO,
    private readonly minDurationToleranceMillis = DEFAULT_MIN_DURATION_TOLERANCE_MILLIS,
  ) {
    this.judged = plan.map(() => false);
  }

  get isComplete(): boolean {
    return this.judgedCount >= this.plan.length;
  }

  /** Index of the note whose scheduled window contains [elapsedMillis], or -1. */
  activeNoteIndex(elapsedMillis: number): number {
    return this.plan.findIndex((event) => elapsedMillis >= event.startMillis && elapsedMillis < eventEndMillis(event));
  }

  /** One frame; [phthong] is the in-tune detected φθόγγος (null = silent or off tune). */
  onFrame(elapsedMillis: number, voicedNow: boolean, phthong: PhthongName | null = null): RhythmVerdict | null {
    const singingNow = this.requirePitch ? voicedNow && phthong !== null : voicedNow;
    let verdict: RhythmVerdict | null = null;
    if (singingNow && !this.singing) {
      this.startSegment(elapsedMillis, phthong);
    } else if (!singingNow && this.singing) {
      verdict = this.finalizeSegment(this.segmentStart, elapsedMillis, this.segmentNote, this.segmentPhthong);
      this.clearSegment();
    } else if (singingNow && this.singing && this.segmentNote >= 0) {
      if (this.requirePitch && phthong !== this.segmentPhthong) {
        verdict = this.finalizeSegment(this.segmentStart, elapsedMillis, this.segmentNote, this.segmentPhthong);
        this.startSegment(elapsedMillis, phthong);
      } else {
        const note = this.plan[this.segmentNote];
        const end = eventEndMillis(note);
        if (elapsedMillis >= end && this.segmentNote < this.plan.length - 1) {
          verdict = this.finalizeSegment(this.segmentStart, end, this.segmentNote, this.segmentPhthong);
          this.startSegment(end, phthong);
        }
      }
    }
    this.singing = singingNow;
    return verdict;
  }

  /** Closes a segment still open at the end: the safety cutoff fired first, so it never matches. */
  finish(elapsedMillis: number): RhythmVerdict | null {
    const finalized = this.singing
      ? this.finalizeSegment(this.segmentStart, elapsedMillis, this.segmentNote, this.segmentPhthong)
      : null;
    this.clearSegment();
    this.singing = false;
    return finalized ? { ...finalized, matched: false } : null;
  }

  reset(): void {
    this.judged.fill(false);
    this.judgedCount = 0;
    this.singing = false;
    this.clearSegment();
  }

  private startSegment(onsetMillis: number, phthong: PhthongName | null): void {
    this.segmentStart = onsetMillis;
    this.segmentNote = this.chooseNote(onsetMillis);
    this.segmentPhthong = phthong;
  }

  private clearSegment(): void {
    this.segmentStart = -1;
    this.segmentNote = -1;
    this.segmentPhthong = null;
  }

  /** The nearest unjudged note within the onset tolerance, else the earliest started, else the earliest. */
  private chooseNote(onsetMillis: number): number {
    let nearest = -1;
    let nearestDistance = Number.MAX_SAFE_INTEGER;
    this.plan.forEach((event, index) => {
      if (this.judged[index]) {
        return;
      }
      const distance = Math.abs(onsetMillis - event.startMillis);
      if (distance <= this.onsetToleranceMillis && distance < nearestDistance) {
        nearestDistance = distance;
        nearest = index;
      }
    });
    if (nearest >= 0) {
      return nearest;
    }
    const started = this.plan.findIndex((event, index) => !this.judged[index] && event.startMillis <= onsetMillis);
    return started >= 0 ? started : this.judged.findIndex((done) => !done);
  }

  private finalizeSegment(
    onsetMillis: number,
    offsetMillis: number,
    noteIndex: number,
    phthong: PhthongName | null,
  ): RhythmVerdict | null {
    if (noteIndex < 0 || onsetMillis < 0 || this.judged[noteIndex]) {
      return null;
    }
    this.judged[noteIndex] = true;
    this.judgedCount++;
    const note = this.plan[noteIndex];
    const onsetError = onsetMillis - note.startMillis;
    const durationError = offsetMillis - onsetMillis - note.durationMillis;
    const allowance = Math.max(
      this.minDurationToleranceMillis,
      Math.trunc(note.durationMillis * this.durationToleranceRatio),
    );
    const timingOk = Math.abs(onsetError) <= this.onsetToleranceMillis && Math.abs(durationError) <= allowance;
    const pitchOk = !this.requirePitch || phthong === note.phthong;
    return {
      noteIndex,
      matched: timingOk && pitchOk,
      onsetErrorMillis: onsetError,
      durationErrorMillis: durationError,
    };
  }
}
