import { modeOf } from '../music/mode';
import type { LadderStep } from '../music/mode-ladder';
import type { Phthong, PhthongName } from '../music/phthong';
import { timeSignFromId } from '../music/time-sign';

import type { PitchMatch } from './pitch-table';
import { deviationCents } from './pitch-table';
import type { TrainerMelody } from './trainer-melody';
import { type TrainerNote, trainerNote } from './trainer-note';
import { TrainerScale } from './trainer-scale';

/**
 * The shapes the trainer fixtures (`TrainerFixtures.kt`) write, and back (ClickUp 1amndjntq97). A note is
 * `[phthong, octave, length, sorted sign ids, syllable]`; a scale `[mode key, base shift, global shift]`; a
 * melody `[notes, bpm, mode key, base shift, global shift]`; a ladder rung `[phthong, octave, μόρια, Hz]`.
 */
export type NoteRow = readonly [string, number, number, readonly string[], string | null];
export type ScaleKey = readonly [string | null, number, number];

export function noteRow(note: TrainerNote): NoteRow {
  return [
    note.phthong,
    note.octaveShift,
    note.baseDurationBeats,
    [...note.signs].map((sign) => sign.id).sort(),
    note.syllable,
  ];
}

export function noteOf(row: readonly unknown[]): TrainerNote {
  const [phthong, octave, length, signs, syllable] = row as unknown as NoteRow;
  return trainerNote(
    phthong as PhthongName,
    octave,
    length,
    signs.map((id) => timeSignFromId(id)!),
    syllable,
  );
}

export function scaleOfKey(key: readonly unknown[]): TrainerScale {
  const [mode, shift, global] = key as unknown as ScaleKey;
  return new TrainerScale(mode === null ? null : modeOf(mode), shift, global);
}

export function scaleKey(scale: TrainerScale): ScaleKey {
  return [scale.mode?.key ?? null, scale.baseShiftMoria, scale.globalShiftMoria];
}

export function melodyRow(melody: TrainerMelody | null): unknown[] | null {
  return melody && [melody.notes.map(noteRow), melody.bpm, ...scaleKey(melody.scale)];
}

export function melodyOf(row: readonly unknown[]): TrainerMelody {
  const [notes, bpm, ...key] = row as [unknown[][], number, ...unknown[]];
  return { notes: notes.map(noteOf), bpm, scale: scaleOfKey(key) };
}

export function stepRow(step: LadderStep | null): unknown[] | null {
  return step && [step.phthong.name, step.phthong.octave, step.moriaFromNi, step.frequencyHz];
}

export function phthongRow(phthong: Phthong): unknown[] {
  return [phthong.name, phthong.octave];
}

export function matchRow(match: PitchMatch | null): unknown[] | null {
  return match && [match.phthong, match.deviationMoria, match.frequencyHz, deviationCents(match)];
}
