import { readLadderPitch } from '../modes/ladder-pitch-mirror';
import { DIATONIC, type ModeScaleDefinition, scaleOf } from '../modes/scales';
import {
  BASE_SHIFT_DEFAULT_MORIA,
  BASE_SHIFT_MAX_MORIA,
  BASE_SHIFT_MIN_MORIA,
  combinedBaseShift,
} from '../music/base-shift';
import type { Mode } from '../music/mode';
import type { ModeLadder } from '../music/mode-ladder';
import { Phthong } from '../music/phthong';

import type { PitchMatch } from './pitch-table';
import { type TrainerNote, notePitch } from './trainer-note';

/** The lowest octave a Trainer note can be written in: Νη one octave down. */
export const MIN_NOTE_OCTAVE = -1;
/** The highest octave a Trainer note can be written in: up to Ζω one octave up. */
export const MAX_NOTE_OCTAVE = 1;
/** The octave of the base φθόγγος the Trainer's ladder starts from — one below the diagram's. */
export const TRAINER_LOWEST_OCTAVE = -2;
/** Octaves the Trainer's ladder spans. */
export const TRAINER_OCTAVES = 4;

/**
 * The scale the Melody Trainer plays and listens on, ported from the native `TrainerScale` (ClickUp
 * 1amndjntq97): the same ladder as the 8 Ήχοι page, built with the mode's own shift and the voice's global
 * shift combined. A null mode is «Διατονικός», the old fixed table, which has no shift of its own.
 */
export class TrainerScale {
  private builtLadder: ModeLadder | null = null;

  constructor(
    /** The ήχος, or null for «Διατονικός», the default. */
    readonly mode: Mode | null = null,
    /** The mode's own «Μεταφορά βάσης», in μόρια; always 0 for «Διατονικός». */
    readonly baseShiftMoria = BASE_SHIFT_DEFAULT_MORIA,
    /** The voice's global shift, added on top — «Διατονικός» included. */
    readonly globalShiftMoria = BASE_SHIFT_DEFAULT_MORIA,
  ) {
    for (const [what, shift] of [
      ['base', baseShiftMoria],
      ['global', globalShiftMoria],
    ] as const) {
      if (!(shift >= BASE_SHIFT_MIN_MORIA && shift <= BASE_SHIFT_MAX_MORIA)) {
        throw new Error(`${what} shift ${shift} is outside ${BASE_SHIFT_MIN_MORIA}..${BASE_SHIFT_MAX_MORIA}`);
      }
    }
    if (mode === null && baseShiftMoria !== BASE_SHIFT_DEFAULT_MORIA) {
      throw new Error('«Διατονικός» has no shift of its own; pick a mode to transpose it alone');
    }
  }

  /** «Διατονικός»: the Trainer as it always was. */
  static readonly DIATONIC = new TrainerScale();

  /** What the ladder is built with: the two shifts combined, clamped at this point of use. */
  get ladderShiftMoria(): number {
    return combinedBaseShift(this.baseShiftMoria, this.globalShiftMoria);
  }

  get definition(): ModeScaleDefinition {
    return this.mode ? scaleOf(this.mode) : DIATONIC;
  }

  /** The ladder every pitch of this scale comes from, built once. */
  get ladder(): ModeLadder {
    this.builtLadder ??= this.definition.ladder(
      TRAINER_OCTAVES,
      new Phthong('NI'),
      this.ladderShiftMoria,
      TRAINER_LOWEST_OCTAVE,
    );
    return this.builtLadder;
  }

  equals(other: TrainerScale): boolean {
    return (
      this.mode?.name === other.mode?.name &&
      this.baseShiftMoria === other.baseShiftMoria &&
      this.globalShiftMoria === other.globalShiftMoria
    );
  }

  /** Where [note] sounds on this scale. */
  frequencyHz(note: TrainerNote): number {
    const step = this.ladder.stepFor(notePitch(note));
    if (!step) {
      throw new Error(`${notePitch(note).label} is outside the Trainer's ladder`);
    }
    return step.frequencyHz;
  }

  /**
   * The φθόγγος a sung frequency is closest to on this scale, with its deviation in μόρια, or null when it
   * is not a usable pitch. The pitch is first folded by whole octaves into the ladder's span; the match
   * keeps the frequency as sung.
   */
  match(frequency: number): PitchMatch | null {
    if (frequency <= 0 || !Number.isFinite(frequency)) {
      return null;
    }
    const reading = readLadderPitch(this.ladder, this.foldIntoLadder(frequency));
    return reading
      ? { phthong: reading.step.phthong.name, deviationMoria: reading.deviationMoria, frequencyHz: frequency }
      : null;
  }

  private foldIntoLadder(frequency: number): number {
    const steps = this.ladder.steps;
    const lowest = steps[steps.length - 1].frequencyHz;
    const highest = steps[0].frequencyHz;
    let folded = frequency;
    while (folded < lowest) {
      folded *= 2;
    }
    while (folded > highest) {
      folded /= 2;
    }
    return folded;
  }
}
