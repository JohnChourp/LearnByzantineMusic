import { TICKS_PER_BEAT, beatsOf, wholeBeats } from './beats';
import { isRestNote, rhythmDurations, rhythmNote, rhythmProblems } from './rhythm-mapper';
import { type TimeSignName, timeSign } from './time-sign';

const half = beatsOf(1, 2);
const note = (...signs: TimeSignName[]) => rhythmNote(signs.map(timeSign));
const problems = (...notes: ReturnType<typeof note>[]) =>
  rhythmProblems(notes).map(({ noteIndex, sign, reason }) => [noteIndex, sign.name, reason]);

/**
 * The two rests of half a χρόνος, which the native rules do not have (ClickUp 1amndjnwycb): the βαρεία with απλή and
 * γοργόν (§ 26) and the σταυρός (§ 27, p. 41 of the 1881 Committee) take the άρσις of the note before.
 */
describe.each<TimeSignName>(['VAREIA_GORGON', 'STAVROS'])('%s', (sign) => {
  it('is a silence of half a χρόνος, taken from the note before', () => {
    expect(isRestNote(note(sign))).toBe(true);
    expect(rhythmDurations([note(), note(sign), note()])).toEqual([half, half, TICKS_PER_BEAT]);
    expect(problems(note(), note(sign), note())).toEqual([]);
  });

  it('takes the last half of a longer note, and its sum stays the same', () => {
    expect(rhythmDurations([note('KLASMA'), note(sign)])).toEqual([wholeBeats(1) + half, half]);
    expect(rhythmDurations([note('TRIPLI'), note(sign)])).toEqual([wholeBeats(3) + half, half]);
    expect(problems(note('KLASMA'), note(sign))).toEqual([]);
  });

  it('leaves the first χρόνος of a longer note to a γοργόν family before it', () => {
    // Αργόν: ½ ½ 2, and the σταυρός cuts the last χρόνος of the closing note.
    expect(rhythmDurations([note(), note(), note('ARGON'), note(sign)])).toEqual([
      half,
      half,
      wholeBeats(1) + half,
      half,
    ]);
    expect(problems(note(), note(), note('ARGON'), note(sign))).toEqual([]);
  });

  it('needs a note before it with a whole χρόνος to share', () => {
    expect(problems(note(sign), note())).toEqual([[0, sign, 'NO_NOTE_BEFORE']]);
    expect(problems(note('VAREIA_APLI'), note(sign))).toEqual([[1, sign, 'REST_IN_GROUP']]);
    expect(problems(note(), note('GORGON'), note(sign))).toEqual([[2, sign, 'NO_BEAT_TO_SHARE']]);
    expect(problems(note(), note(sign), note('GORGON'))).toEqual([[2, 'GORGON', 'REST_IN_GROUP']]);
  });

  it('carries no other sign', () => {
    expect(problems(note(), note(sign, 'KLASMA'))).toEqual([[1, 'KLASMA', 'SIGN_ON_A_REST']]);
    expect(problems(note(), note('VAREIA_APLI', sign))).toEqual([[1, sign, 'SIGN_ON_A_REST']]);
    expect(rhythmDurations([note(), note('VAREIA_APLI', sign)])).toEqual([TICKS_PER_BEAT, TICKS_PER_BEAT]);
  });
});
