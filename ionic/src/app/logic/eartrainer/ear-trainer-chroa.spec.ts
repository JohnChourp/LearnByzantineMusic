import { modeLadder } from '../modes/scales';
import { BASE_SHIFT_DEFAULT_MORIA } from '../music/base-shift';

import { phraseRungs } from './ear-trainer';
import {
  CHROA_ANSWERS,
  CHROA_QUIZ_MODE,
  EMPTY_CHROA_SCORES,
  chroaAnswerMoves,
  chroaPhraseIson,
  chroaPhraseRungs,
  chroaScoreOf,
  decodeChroaScores,
  encodeChroaScores,
  nextChroaQuestion,
  recordChroaAnswer,
} from './ear-trainer-chroa';

/** ClickUp 1amndjnu39p: «Ποια χρόα ακούς;» on the Α΄ ήχος. */
describe('the χρόα exercise of the ear trainer', () => {
  const moriaOf = (answer: (typeof CHROA_ANSWERS)[number]): number[] =>
    chroaPhraseRungs(answer).map((rung) => rung.moriaFromNi);

  it('asks on the Α΄ ήχος, with «Καμία» and the three χρόες', () => {
    expect(CHROA_QUIZ_MODE.key).toBe('first');
    expect(CHROA_ANSWERS).toEqual(['NONE', 'ZYGOS', 'KLITON', 'SPATHI']);
  });

  it('never asks the same answer twice in a row', () => {
    for (const previous of CHROA_ANSWERS) {
      for (let index = 0; index < 3; index++) {
        const next = nextChroaQuestion(previous, (until) => {
          expect(until).toBe(3);
          return index;
        });
        expect(next).not.toBe(previous);
      }
    }
    expect(nextChroaQuestion(null, (until) => until - 1)).toBe('SPATHI');
  });

  it('plays Πα up to Κε and back, at the pitches of the ήχος exercise without a χρόα', () => {
    expect(chroaPhraseRungs('NONE').map((rung) => rung.phthong.label)).toEqual([
      'Πα',
      'Βου',
      'Γα',
      'Δι',
      'Κε',
      'Δι',
      'Γα',
      'Βου',
      'Πα',
    ]);
    // The same Πα as the ήχος exercise's base, and the same ladder.
    expect(chroaPhraseIson().frequencyHz).toBeCloseTo(phraseRungs(CHROA_QUIZ_MODE)[0].frequencyHz, 6);
    const ladder = modeLadder(CHROA_QUIZ_MODE, BASE_SHIFT_DEFAULT_MORIA);
    expect(chroaPhraseRungs('NONE').map((rung) => rung.frequencyHz)).toEqual(
      chroaPhraseRungs('NONE').map((rung) => ladder.stepFor(rung.phthong)!.frequencyHz),
    );
  });

  it('moves the φθόγγοι of each χρόα, and only those (owner’s numbers, 1amndjnu38p 02.1)', () => {
    const none = moriaOf('NONE');
    const diff = (answer: (typeof CHROA_ANSWERS)[number]): number[] => moriaOf(answer).map((m, i) => m - none[i]);
    // Πα Βου Γα Δι Κε Δι Γα Βου Πα
    expect(diff('ZYGOS')).toEqual([6, 0, 8, 0, 0, 0, 8, 0, 6]);
    expect(diff('KLITON')).toEqual([0, 4, 8, 0, 0, 0, 8, 4, 0]);
    expect(diff('SPATHI')).toEqual([0, 0, 0, 8, 0, 8, 0, 0, 0]);
  });

  it('holds the ison on the plain Πα for every answer, so only the melody answers (owner, 2026-12-17)', () => {
    const ison = chroaPhraseIson();
    expect(ison.phthong.label).toBe('Πα');
    expect(ison).toEqual(chroaPhraseRungs('NONE')[0]);
    // Under Ζυγός the melody's Πα moves, the ison does not.
    expect(chroaPhraseRungs('ZYGOS')[0].moriaFromNi - ison.moriaFromNi).toBe(6);
  });

  it('names what each answer moves', () => {
    const text = (answer: (typeof CHROA_ANSWERS)[number]): string[] =>
      chroaAnswerMoves(answer).map((move) => `${move.phthong.label} ${move.moria}`);
    expect(text('NONE')).toEqual([]);
    expect(text('ZYGOS')).toEqual(['Πα 6', 'Γα 8']);
    expect(text('KLITON')).toEqual(['Βου 4', 'Γα 8']);
    expect(text('SPATHI')).toEqual(['Δι 8', 'Ζω -6']);
  });

  it('counts answers per answer asked', () => {
    let scores = recordChroaAnswer(EMPTY_CHROA_SCORES, 'KLITON', true);
    scores = recordChroaAnswer(scores, 'KLITON', false);
    scores = recordChroaAnswer(scores, 'NONE', true);
    expect(chroaScoreOf(scores, 'KLITON')).toEqual({ answered: 2, correct: 1 });
    expect(chroaScoreOf(scores, 'NONE')).toEqual({ answered: 1, correct: 1 });
    expect(chroaScoreOf(scores, 'SPATHI')).toEqual({ answered: 0, correct: 0 });
  });

  it('stores the scores in a fixed order and reads them back', () => {
    let scores = recordChroaAnswer(EMPTY_CHROA_SCORES, 'SPATHI', true);
    scores = recordChroaAnswer(scores, 'NONE', false);
    const text = encodeChroaScores(scores);
    expect(text).toBe(
      '{"schemaVersion":1,"chroai":[{"chroa":"NONE","answered":1,"correct":0},' +
        '{"chroa":"SPATHI","answered":1,"correct":1}]}',
    );
    expect(decodeChroaScores(text)).toEqual(scores);
  });

  it('reads leniently: skips what cannot be true, adds up a repeat, and an unreadable value is no scores', () => {
    expect(decodeChroaScores(null).size).toBe(0);
    expect(decodeChroaScores('').size).toBe(0);
    expect(decodeChroaScores('not json').size).toBe(0);
    expect(decodeChroaScores('[]').size).toBe(0);
    const scores = decodeChroaScores(
      JSON.stringify({
        schemaVersion: 7,
        chroai: [
          { chroa: 'ZYGOS', answered: 2, correct: 1 },
          { chroa: 'ZYGOS', answered: 1, correct: 1 },
          { chroa: 'HISAR', answered: 1, correct: 1 },
          { chroa: 'KLITON', answered: 1, correct: 2 },
          { chroa: 'SPATHI', answered: -1, correct: 0 },
          'x',
        ],
      }),
    );
    expect([...scores.entries()]).toEqual([['ZYGOS', { answered: 3, correct: 2 }]]);
  });
});
