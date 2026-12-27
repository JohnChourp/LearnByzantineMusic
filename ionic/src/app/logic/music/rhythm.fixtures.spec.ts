import fixture from '../fixtures/music-rhythm.json';

import { beatsMillisAt, beatsToString, nearestBeats, TICKS_PER_BEAT } from './beats';
import { rhythmDurations, rhythmNote, rhythmProblems, rhythmTotal, type RhythmNote } from './rhythm-mapper';
import { rhythmTimeline, type RhythmCue } from './rhythm-timeline';
import { TIME_SIGNS, timeSign, type TimeSignName } from './time-sign';

/** `TimeRulesTest`, `TimeSignIdsTest`, and the timeline the trainer plays. */
describe('time rules against the Kotlin fixtures', () => {
  const data = fixture.data;
  const notesOf = (notes: (string[] | number)[][]): RhythmNote[] =>
    notes.map(([signs, base]) =>
      rhythmNote(
        (signs as string[]).map((s) => timeSign(s as TimeSignName)),
        base as number,
      ),
    );

  it('keeps every native time sign, its id, shares and offsets, and puts its own two after them', () => {
    expect(TICKS_PER_BEAT).toBe(data.ticksPerBeat);
    const signs = TIME_SIGNS.map(({ ordinal: _ordinal, ...sign }) => sign);
    expect(signs.slice(0, data.signs.length)).toEqual(data.signs);
    expect(signs.slice(data.signs.length).map(({ name }) => name)).toEqual(['VAREIA_GORGON', 'STAVROS']);
  });

  it('prints, times and rounds χρόνοι the same way', () => {
    expect(data.beatsToString.map(([t]) => [t, beatsToString(t as number)])).toEqual(data.beatsToString);
    expect(data.beatsMillisAt.map(([t, bpm]) => [t, bpm, beatsMillisAt(t, bpm)])).toEqual(data.beatsMillisAt);
    expect(data.beatsNearest.map(([b]) => [b, nearestBeats(b)])).toEqual(data.beatsNearest);
    expect(() => nearestBeats(Number.NaN)).toThrow();
    expect([nearestBeats(Infinity), nearestBeats(-Infinity)]).toEqual([2 ** 31 - 1, -(2 ** 31)]);
  });

  it(`times all ${data.cases.length} melodies and finds the same problems`, () => {
    const actual = data.cases.map((c) => {
      const notes = notesOf(c.notes);
      return {
        notes: c.notes,
        durations: rhythmDurations(notes),
        problems: rhythmProblems(notes).map((p) => [p.noteIndex, p.sign.name, p.reason]),
        total: rhythmTotal(notes),
      };
    });
    expect(actual).toEqual(data.cases);
  });

  it('treats a sign given twice as the same sign once, like the native set', () => {
    const plain = rhythmNote();
    for (const name of ['GORGON', 'DIPLI', 'VAREIA_APLI'] as TimeSignName[]) {
      const once = [plain, rhythmNote([timeSign(name)]), plain];
      const twice = [plain, rhythmNote([timeSign(name), timeSign(name)]), plain];
      expect(rhythmDurations(twice)).toEqual(rhythmDurations(once));
      expect(rhythmProblems(twice)).toEqual(rhythmProblems(once));
    }
  });

  it('plays the same cues at the same milliseconds', () => {
    const asList = (cue: RhythmCue): unknown[] => {
      switch (cue.type) {
        case 'sound':
          return ['sound', cue.atMillis, cue.note, cue.frequencyHz];
        case 'silence':
          return ['silence', cue.atMillis, cue.note];
        case 'click':
          return ['click', cue.atMillis, cue.beat, cue.accented];
        case 'end':
          return ['end', cue.atMillis];
      }
    };
    const actual = data.timelines.map((t) => ({
      ...t,
      cues: rhythmTimeline(notesOf(t.notes), t.pitches, t.bpm).map(asList),
    }));
    expect(actual).toEqual(data.timelines);
  });
});
