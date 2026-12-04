import notesFixture from '../fixtures/trainer-notes.json';
import scaleFixture from '../fixtures/trainer-scale.json';
import { modeFromKey } from '../music/mode';
import { PHTHONG_NAMES, type PhthongName } from '../music/phthong';
import { fixtureMismatches } from '../testing/fixture-match';

import { DIATONIC_MORIA_FROM_NI, nearestPhthong, pitchTableFrequencyHz } from './pitch-table';
import { MAX_SYLLABLE_LENGTH, cleanSyllable, noteFrequencyHz, notePitch, trainerNote } from './trainer-note';
import {
  MAX_NOTE_OCTAVE,
  MIN_NOTE_OCTAVE,
  TRAINER_LOWEST_OCTAVE,
  TRAINER_OCTAVES,
  TrainerScale,
} from './trainer-scale';
import { type ScaleKey, matchRow, scaleKey, scaleOfKey, stepRow } from './trainer.testing';

/** `TrainerNoteTest`, `TrainerPitchTableTest` and `TrainerScale*Test`: notes, the fixed table and the scale. */
describe('trainer notes and pitch against the Kotlin fixtures', () => {
  const notes = notesFixture.data;

  it('cleans syllables as the native note does, unit by unit', () => {
    expect(MAX_SYLLABLE_LENGTH).toBe(notes.maxSyllableLength);
    const cleaned = notes.syllables.map(([raw]) => [raw, cleanSyllable(raw)]);
    expect(fixtureMismatches(cleaned, notes.syllables)).toEqual([]);
    const gaps: number[] = [];
    for (let code = 0; code <= 0xffff; code++) {
      const text = `a${String.fromCharCode(code)}b`;
      if (cleanSyllable(text) !== text) {
        gaps.push(code);
      }
    }
    expect(gaps).toEqual(notes.gaps);
  });

  it('refuses a syllable that is not in its stored form', () => {
    expect(() => trainerNote('PA', 0, 1, [], ' Κυ')).toThrowError();
    expect(() => trainerNote('PA', 0, 1, [], '')).toThrowError();
    expect(trainerNote('PA', 0, 1, [], 'Κυ').syllable).toBe('Κυ');
  });

  it('keeps the diatonic table and matches the nearest φθόγγος', () => {
    expect(PHTHONG_NAMES.map((name) => [name, DIATONIC_MORIA_FROM_NI[name]])).toEqual(notes.diatonicMoria);
    const frequencies = notes.frequencies.map(([name, octave]) => {
      const note = trainerNote(name as PhthongName, Number(octave));
      return [
        name,
        octave,
        pitchTableFrequencyHz(name as PhthongName, Number(octave)),
        noteFrequencyHz(note),
        notePitch(note).label,
      ];
    });
    expect(fixtureMismatches(frequencies, notes.frequencies)).toEqual([]);
    const nearest = notes.nearest.map(([frequency]) => [frequency, matchRow(nearestPhthong(Number(frequency)))]);
    expect(fixtureMismatches(nearest, notes.nearest, { absolute: 1e-9 })).toEqual([]);
    for (const bad of [0, -1, Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(nearestPhthong(bad)).toBeNull();
    }
  });

  it('builds every scale the native way and refuses the shifts it refuses', () => {
    const data = scaleFixture.data;
    expect([MIN_NOTE_OCTAVE, MAX_NOTE_OCTAVE, TRAINER_LOWEST_OCTAVE, TRAINER_OCTAVES]).toEqual(data.constants);
    const built = data.construct.map(([key, shift, global]) => {
      try {
        return [
          key,
          shift,
          global,
          new TrainerScale(modeFromKey(key as string | null), Number(shift), Number(global)).ladderShiftMoria,
        ];
      } catch {
        return [key, shift, global, null];
      }
    });
    expect(fixtureMismatches(built, data.construct)).toEqual([]);
  });

  it('plays and listens on the same ladder as the native scale', () => {
    const rows = scaleFixture.data.scales.map((row) => {
      const scale = scaleOfKey(row[0] as unknown as ScaleKey);
      const sung = row[5] as unknown as [number, unknown][];
      return [
        scaleKey(scale),
        scale.ladderShiftMoria,
        scale.definition.genus,
        scale.ladder.steps.map(stepRow),
        PHTHONG_NAMES.flatMap((name) => [-1, 0, 1].map((octave) => scale.frequencyHz(trainerNote(name, octave)))),
        sung.map(([frequency]) => [frequency, matchRow(scale.match(frequency))]),
      ];
    });
    expect(fixtureMismatches(rows, scaleFixture.data.scales, { absolute: 1e-9 })).toEqual([]);
    expect(TrainerScale.DIATONIC.match(Number.NaN)).toBeNull();
    expect(TrainerScale.DIATONIC.match(0)).toBeNull();
  });
});
