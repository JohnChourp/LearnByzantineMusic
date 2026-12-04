import { TICKS_PER_BEAT, beatsMillisAt, nearestBeats } from '../music/beats';
import { type RhythmNote, type RhythmProblem, rhythmNote, rhythmTiming } from '../music/rhythm-mapper';

import { type TrainerNote, noteHasGorgo, noteWithGorgo, noteWithSign } from './trainer-note';

/** The shortest length the ± buttons write. A Trainer input rule, not a rhythm rule. */
export const MIN_LENGTH_BEATS = 0.5;
/** The longest length the ± buttons write. */
export const MAX_LENGTH_BEATS = 4;
/** One press of a ± button. */
export const LENGTH_STEP_BEATS = 0.5;
/** The most notes one melody holds, so every melody can be saved. */
export const MAX_NOTES = 100;

/**
 * An ordered melody of {@link TrainerNote}s and the one place the Trainer asks what its time signs allow,
 * ported from the native `MelodySequence` (ClickUp 1amndjntq97). Lengths are ticks (12 to a χρόνος).
 */
export class MelodySequence {
  private timing: { durations: number[]; problems: RhythmProblem[] } | null = null;

  constructor(readonly notes: readonly TrainerNote[]) {}

  get size(): number {
    return this.notes.length;
  }

  isEmpty(): boolean {
    return this.notes.length === 0;
  }

  /** Effective duration of each note, in ticks, once the rhythm rules are applied. */
  durations(): number[] {
    return this.rhythm().durations;
  }

  /** Total length in ticks: the sum of its notes. */
  total(): number {
    return this.durations().reduce((sum, ticks) => sum + ticks, 0);
  }

  /** Every time sign that breaks a rule; empty for any melody the Trainer lets you write. */
  problems(): RhythmProblem[] {
    return this.rhythm().problems;
  }

  get isValid(): boolean {
    return this.problems().length === 0;
  }

  /** Switching a γοργόν off always can; switching one on only where the rules accept it. */
  canToggleGorgon(index: number): boolean {
    const note = this.notes[index];
    if (note === undefined) {
      return false;
    }
    if (noteHasGorgo(note)) {
      return true;
    }
    return new MelodySequence(this.notes.map((n, i) => (i === index ? noteWithGorgo(note, true) : n))).isValid;
  }

  /** The ± buttons work, except while a γοργόν sets the note's length. */
  canChangeLength(index: number): boolean {
    const note = this.notes[index];
    return note !== undefined && !noteHasGorgo(note);
  }

  canAddNote(): boolean {
    return this.notes.length < MAX_NOTES;
  }

  /** This melody with every sign that breaks a rule taken off, and nothing else changed. */
  normalised(): MelodySequence {
    let current: MelodySequence = this;
    for (;;) {
      const problems = current.problems();
      if (problems.length === 0) {
        return current;
      }
      current = new MelodySequence(
        current.notes.map((note, index) =>
          problems.filter((p) => p.noteIndex === index).reduce((kept, p) => noteWithSign(kept, p.sign, false), note),
        ),
      );
    }
  }

  private rhythm(): { durations: number[]; problems: RhythmProblem[] } {
    this.timing ??= rhythmTiming(this.notes.map(toRhythmNote));
    return this.timing;
  }
}

/** A γοργόν note's own length is the rule's, whatever the ± buttons had set before. */
function toRhythmNote(note: TrainerNote): RhythmNote {
  return rhythmNote(note.signs, noteHasGorgo(note) ? TICKS_PER_BEAT : nearestBeats(note.baseDurationBeats));
}

export const MIN_BPM = 30;
export const MAX_BPM = 240;
export const DEFAULT_BPM = 80;

/** Playback tempo in χρόνοι per minute, ported from the native `MelodyTempo`. */
export class MelodyTempo {
  constructor(readonly beatsPerMinute: number) {}

  static of(bpm: number): MelodyTempo {
    return new MelodyTempo(clampBpm(bpm));
  }

  get millisPerBeat(): number {
    return 60_000 / Math.max(1, this.beatsPerMinute);
  }

  /** Milliseconds a span of [ticks] lasts at this tempo, rounded once from the exact length. */
  beatsToMillis(ticks: number): number {
    return beatsMillisAt(ticks, this.beatsPerMinute);
  }
}

export function clampBpm(bpm: number): number {
  return Math.min(MAX_BPM, Math.max(MIN_BPM, bpm));
}
