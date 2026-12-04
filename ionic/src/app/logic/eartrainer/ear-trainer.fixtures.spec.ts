import fixture from '../fixtures/eartrainer.json';
import { MODES, modeFromKey, modeOf } from '../music/mode';
import { fixtureMismatches } from '../testing/fixture-match';
import { stepRow } from '../trainer/trainer.testing';

import {
  DEFAULT_EAR_TRAINER_LEVEL,
  EAR_TRAINER_LEVELS,
  PHRASE_LAST_NOTE_MILLIS,
  PHRASE_NOTE_MILLIS,
  PHRASE_STEPS_ABOVE,
  PHRASE_STEPS_BELOW,
  earTrainerLevelFromKey,
  nextEarTrainerMode,
  phraseIson,
  phraseMoriaFromBase,
  phraseRungs,
} from './ear-trainer';
import {
  EMPTY_EAR_TRAINER_SCORES,
  decodeEarTrainerScores,
  encodeEarTrainerScores,
  recordAnswer,
  scoreOf,
} from './ear-trainer-scores';

/** `EarTrainer*Test`: levels, questions, the phrase and the scores with their stored form. */
describe('the ear trainer against the Kotlin fixtures', () => {
  const data = fixture.data;

  it('keeps the levels and draws questions as the native trainer', () => {
    expect(EAR_TRAINER_LEVELS.map((l) => [l.name, l.key, l.modes.map((m) => m.key), l.withIson])).toEqual(data.levels);
    expect(DEFAULT_EAR_TRAINER_LEVEL.key).toBe(data.default);
    expect(data.fromKey.map(([key]) => [key, earTrainerLevelFromKey(key)?.key ?? null])).toEqual(data.fromKey);
    const questions = data.questions.map(([level, previous, index]) => [
      level,
      previous,
      index,
      nextEarTrainerMode(earTrainerLevelFromKey(String(level))!, modeFromKey(previous as string | null), (until) => {
        expect(Number(index)).toBeLessThan(until);
        return Number(index);
      }).key,
    ]);
    expect(questions).toEqual(data.questions);
  });

  it('plays the same phrase over the same ison', () => {
    expect([PHRASE_STEPS_ABOVE, PHRASE_STEPS_BELOW, PHRASE_NOTE_MILLIS, PHRASE_LAST_NOTE_MILLIS]).toEqual(data.phrase);
    const phrases = data.phrases.map(([key]) => {
      const mode = modeOf(String(key));
      return [key, phraseRungs(mode).map(stepRow), stepRow(phraseIson(mode)), phraseMoriaFromBase(mode)];
    });
    expect(fixtureMismatches(phrases, data.phrases)).toEqual([]);
  });

  it('records, writes and reads the scores as the native codec', () => {
    let scores = EMPTY_EAR_TRAINER_SCORES;
    for (const [key, correct, perMode, text] of data.records) {
      scores = recordAnswer(scores, modeOf(String(key)), Boolean(correct));
      expect(MODES.map((m) => [scoreOf(scores, m).answered, scoreOf(scores, m).correct])).toEqual(
        perMode as number[][],
      );
      expect(JSON.parse(encodeEarTrainerScores(scores))).toEqual(JSON.parse(String(text)));
    }
    const decoded = data.decode.map(([text]) => {
      const read = decodeEarTrainerScores(text as string | null);
      return [
        text,
        MODES.map((m) => {
          const score = read.get(m.name);
          return score ? [score.answered, score.correct] : null;
        }),
      ];
    });
    expect(fixtureMismatches(decoded, data.decode)).toEqual([]);
  });
});
