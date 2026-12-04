import { isJsonObject, optArray, optInt, optString, parseOrgJson } from '../json/org-json';
import { MODES, type Mode, type ModeName, modeFromKey } from '../music/mode';

/** How one mode has gone: questions answered, and how many of them right. */
export interface ModeScore {
  readonly answered: number;
  readonly correct: number;
}

/** The ear trainer's scores per mode, ported from the native `EarTrainerScores` (ClickUp 1amndjntq97). */
export type EarTrainerScores = ReadonlyMap<ModeName, ModeScore>;

export const EMPTY_EAR_TRAINER_SCORES: EarTrainerScores = new Map();

export function scoreOf(scores: EarTrainerScores, mode: Mode): ModeScore {
  return scores.get(mode.name) ?? { answered: 0, correct: 0 };
}

/** One more answer for [asked]. Kotlin's `Int` sums wrap, so these do too. */
export function recordAnswer(scores: EarTrainerScores, asked: Mode, correct: boolean): EarTrainerScores {
  const before = scoreOf(scores, asked);
  const next = new Map(scores);
  next.set(asked.name, { answered: (before.answered + 1) | 0, correct: (before.correct + (correct ? 1 : 0)) | 0 });
  return next;
}

export const EAR_TRAINER_SCORES_SCHEMA_VERSION = 1;

/**
 * The stored form, ported from the native `EarTrainerScoresCodec`: `{"schemaVersion":1,"modes":[{"mode":
 * "first","answered":5,"correct":3}]}`, modes in their fixed order. Reading is lenient, as the native one:
 * any `schemaVersion`, an entry that cannot be read is skipped, a mode given twice is added up.
 */
export function encodeEarTrainerScores(scores: EarTrainerScores): string {
  const modes = MODES.flatMap((mode) => {
    const score = scores.get(mode.name);
    return score ? [{ mode: mode.key, answered: score.answered, correct: score.correct }] : [];
  });
  return JSON.stringify({ schemaVersion: EAR_TRAINER_SCORES_SCHEMA_VERSION, modes });
}

export function decodeEarTrainerScores(text: string | null | undefined): EarTrainerScores {
  if (text == null) {
    return EMPTY_EAR_TRAINER_SCORES;
  }
  let root: unknown;
  try {
    root = parseOrgJson(text);
  } catch {
    return EMPTY_EAR_TRAINER_SCORES;
  }
  if (!isJsonObject(root)) {
    return EMPTY_EAR_TRAINER_SCORES;
  }
  const entries = optArray(root, 'modes');
  if (!entries) {
    return EMPTY_EAR_TRAINER_SCORES;
  }
  const byMode = new Map<ModeName, ModeScore>();
  for (const entry of entries) {
    if (!isJsonObject(entry)) {
      continue;
    }
    const mode = modeFromKey(optString(entry, 'mode', ''));
    if (!mode) {
      continue;
    }
    const answered = optInt(entry, 'answered', -1);
    const correct = optInt(entry, 'correct', -1);
    if (answered < 0 || correct < 0 || correct > answered) {
      continue;
    }
    const before = byMode.get(mode.name);
    byMode.set(
      mode.name,
      before
        ? { answered: (before.answered + answered) | 0, correct: (before.correct + correct) | 0 }
        : { answered, correct },
    );
  }
  return byMode;
}
