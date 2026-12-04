import { TICKS_PER_BEAT, wholeBeats } from '../music/beats';
import type { PhthongName } from '../music/phthong';

import type { MelodySequence, MelodyTempo } from './melody-sequence';
import { type TrainerNote, noteFrequencyHz } from './trainer-note';

/** One scheduled note, with absolute start and duration in milliseconds. */
export interface PlannedNoteEvent {
  readonly index: number;
  readonly phthong: PhthongName;
  readonly frequencyHz: number;
  readonly startMillis: number;
  readonly durationMillis: number;
}

export function eventEndMillis(event: PlannedNoteEvent): number {
  return event.startMillis + event.durationMillis;
}

/** One click of the «Ψάλλε μαζί» metronome; the downbeat is the first χρόνος of a round. */
export interface PlannedTick {
  readonly startMillis: number;
  readonly downbeat: boolean;
}

/** One round of the «Ψάλλε μαζί» loop on the timeline that starts with round 0. */
export interface PlannedRound {
  readonly index: number;
  readonly startMillis: number;
  readonly melodyEndMillis: number;
  readonly endMillis: number;
  /** How loud the guide melody plays in this round, 0 … 1. */
  readonly guideGain: number;
  readonly notes: readonly PlannedNoteEvent[];
  readonly ticks: readonly PlannedTick[];
}

/** 100 % → 50 % → 0 %, then 0 % until «Στάση». */
const GUIDE_GAINS = [1, 0.5, 0];

/**
 * A melody and a tempo as an absolute-time schedule, ported from the native `MelodyPlaybackPlanner`
 * (ClickUp 1amndjntq97). Every note starts at its exact offset in ticks converted to milliseconds once, so
 * rounding never adds up; round k of the loop is k rounds from the start in ticks, rounded once too.
 */
export function planMelody(
  sequence: MelodySequence,
  tempo: MelodyTempo,
  frequencyOf: (note: TrainerNote) => number = noteFrequencyHz,
): PlannedNoteEvent[] {
  return planFrom(sequence, tempo, 0, frequencyOf);
}

function planFrom(
  sequence: MelodySequence,
  tempo: MelodyTempo,
  startAt: number,
  frequencyOf: (note: TrainerNote) => number,
): PlannedNoteEvent[] {
  const durations = sequence.durations();
  let elapsed = startAt;
  return sequence.notes.map((note, index) => {
    const startMillis = tempo.beatsToMillis(elapsed);
    elapsed += durations[index];
    return {
      index,
      phthong: note.phthong,
      frequencyHz: frequencyOf(note),
      startMillis,
      durationMillis: tempo.beatsToMillis(elapsed) - startMillis,
    };
  });
}

export function totalDurationMillis(plan: readonly PlannedNoteEvent[]): number {
  const last = plan[plan.length - 1];
  return last ? eventEndMillis(last) : 0;
}

/** One round of «Ψάλλε μαζί»: the melody rounded up to whole χρόνοι, in ticks. */
export function roundLength(sequence: MelodySequence): number {
  return wholeBeats(Math.trunc((sequence.total() + TICKS_PER_BEAT - 1) / TICKS_PER_BEAT));
}

/** The guide melody's level in [round]: full, half, then silent for as long as the loop runs. */
export function guideGain(round: number): number {
  return GUIDE_GAINS[round] ?? GUIDE_GAINS[GUIDE_GAINS.length - 1];
}

export function planRound(
  sequence: MelodySequence,
  tempo: MelodyTempo,
  round: number,
  frequencyOf: (note: TrainerNote) => number,
): PlannedRound {
  if (!(round >= 0)) {
    throw new Error(`round ${round}`);
  }
  const length = roundLength(sequence);
  const start = length * round;
  const notes = planFrom(sequence, tempo, start, frequencyOf);
  const beats = Math.trunc(length / TICKS_PER_BEAT);
  const ticks = Array.from({ length: beats }, (_, beat) => ({
    startMillis: tempo.beatsToMillis(start + wholeBeats(beat)),
    downbeat: beat === 0,
  }));
  const startMillis = tempo.beatsToMillis(start);
  const last = notes[notes.length - 1];
  return {
    index: round,
    startMillis,
    melodyEndMillis: last ? eventEndMillis(last) : startMillis,
    endMillis: tempo.beatsToMillis(start + length),
    guideGain: guideGain(round),
    notes,
    ticks,
  };
}
