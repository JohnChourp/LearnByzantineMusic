import { isJsonObject, optArray, optInt, optString, parseOrgJson } from '../json/org-json';
import { type ChroaName, applyChroa, chroaByName, chroaLadder } from '../modes/chroai';
import { isonBase } from '../modes/ison-drone';
import { scaleOf } from '../modes/scales';
import { BASE_SHIFT_DEFAULT_MORIA } from '../music/base-shift';
import { type Mode, modeOf } from '../music/mode';
import type { LadderStep } from '../music/mode-ladder';
import { Phthong, type PhthongName } from '../music/phthong';

import type { ModeScore } from './ear-trainer-scores';

/**
 * «Ποια χρόα ακούς;», the second exercise of «Μάντεψε τον ήχο» (ClickUp 1amndjnu39p, owner's option A of
 * 2026-12-17). Ionic only: the ήχος exercise and its native fixtures are left as they are.
 *
 * The question is always on the Α΄ ήχος, where all three χρόες fit and each moves φθόγγοι of its own: Ζυγός Πα and Γα,
 * Κλιτόν Βου and Γα, Σπάθη Δι. The phrase therefore runs from the base Πα up to Κε and back, around Δι, the centre of
 * Ζυγός and Κλιτόν; on the ήχος's own phrase (two below, three above the base) Σπάθη would be one note at the top.
 */
export const CHROA_QUIZ_MODE: Mode = modeOf('first');

/** An answer: a χρόα, or none. */
export type ChroaAnswer = ChroaName | 'NONE';

/** The answers in the order of the buttons: «Καμία» first, as on the 8 Ήχοι page. */
export const CHROA_ANSWERS: readonly ChroaAnswer[] = ['NONE', 'ZYGOS', 'KLITON', 'SPATHI'];

/** The phrase, by φθόγγος of the middle octave: up from Πα to Κε and back. */
const PHRASE: readonly PhthongName[] = ['PA', 'VOU', 'GA', 'DI', 'KE', 'DI', 'GA', 'VOU', 'PA'];

/**
 * The next answer to ask: any but the one just asked. [randomInt] returns a whole number from 0 up to, not including,
 * its bound.
 */
export function nextChroaQuestion(
  previous: ChroaAnswer | null,
  randomInt: (until: number) => number = (until) => Math.floor(Math.random() * until),
): ChroaAnswer {
  const candidates = CHROA_ANSWERS.filter((answer) => answer !== previous);
  return candidates[randomInt(candidates.length)];
}

/** The rungs of the phrase on the Α΄ ήχος with [answer]'s χρόα, at shift 0, as the ήχος exercise plays. */
export function chroaPhraseRungs(answer: ChroaAnswer): LadderStep[] {
  const ladder = quizLadder(answer);
  return PHRASE.map((name) => ladder.stepFor(new Phthong(name))!);
}

/**
 * The ison under the phrase: the base Πα **without** a χρόα, whatever the answer. Ζυγός moves Πα +6, and an ison that
 * moved with it would give the answer away before the first note: only the melody answers (owner's decision,
 * 2026-12-17, review of PR #289). The 8 Ήχοι page, where nothing is guessed, keeps the ison on the χρόα's Πα.
 */
export function chroaPhraseIson(): LadderStep {
  return quizLadder('NONE').stepFor(isonBase(CHROA_QUIZ_MODE))!;
}

/** The φθόγγοι [answer] moves on the Α΄ ήχος, with how far in μόρια; none for «Καμία». */
export function chroaAnswerMoves(answer: ChroaAnswer): { phthong: Phthong; moria: number }[] {
  return applyChroa(scaleOf(CHROA_QUIZ_MODE), chroaByName(answer))!.moves.map((move) => ({
    phthong: new Phthong(move.phthong),
    moria: move.moria,
  }));
}

function quizLadder(answer: ChroaAnswer) {
  const chroaScale = applyChroa(scaleOf(CHROA_QUIZ_MODE), chroaByName(answer));
  if (!chroaScale) throw new Error(`the χρόα ${answer} does not fit the ${CHROA_QUIZ_MODE.name} ήχος`);
  return chroaLadder(chroaScale, BASE_SHIFT_DEFAULT_MORIA);
}

/** The scores of «Ποια χρόα ακούς;», per answer that was asked. */
export type ChroaScores = ReadonlyMap<ChroaAnswer, ModeScore>;

export const EMPTY_CHROA_SCORES: ChroaScores = new Map();

export function chroaScoreOf(scores: ChroaScores, asked: ChroaAnswer): ModeScore {
  return scores.get(asked) ?? { answered: 0, correct: 0 };
}

/** One more answer for [asked], as the ήχος scores add up. */
export function recordChroaAnswer(scores: ChroaScores, asked: ChroaAnswer, correct: boolean): ChroaScores {
  const before = chroaScoreOf(scores, asked);
  const next = new Map(scores);
  next.set(asked, { answered: (before.answered + 1) | 0, correct: (before.correct + (correct ? 1 : 0)) | 0 });
  return next;
}

export const CHROA_SCORES_SCHEMA_VERSION = 1;

/**
 * The stored form, kept on the phone only: `{"schemaVersion":1,"chroai":[{"chroa":"KLITON","answered":5,
 * "correct":3}]}`, answers in their fixed order. Read leniently, as the ήχος scores: an entry that cannot be true
 * is skipped, one given twice is added up, anything unreadable reads as no scores.
 */
export function encodeChroaScores(scores: ChroaScores): string {
  const chroai = CHROA_ANSWERS.flatMap((answer) => {
    const score = scores.get(answer);
    return score ? [{ chroa: answer, answered: score.answered, correct: score.correct }] : [];
  });
  return JSON.stringify({ schemaVersion: CHROA_SCORES_SCHEMA_VERSION, chroai });
}

export function decodeChroaScores(text: string | null | undefined): ChroaScores {
  if (text == null) return EMPTY_CHROA_SCORES;
  let root: unknown;
  try {
    root = parseOrgJson(text);
  } catch {
    return EMPTY_CHROA_SCORES;
  }
  const entries = isJsonObject(root) ? optArray(root, 'chroai') : null;
  if (!entries) return EMPTY_CHROA_SCORES;
  const byAnswer = new Map<ChroaAnswer, ModeScore>();
  for (const entry of entries) {
    if (!isJsonObject(entry)) continue;
    const answer = CHROA_ANSWERS.find((known) => known === optString(entry, 'chroa', ''));
    const answered = optInt(entry, 'answered', -1);
    const correct = optInt(entry, 'correct', -1);
    if (!answer || answered < 0 || correct < 0 || correct > answered) continue;
    const before = byAnswer.get(answer);
    byAnswer.set(
      answer,
      before
        ? { answered: (before.answered + answered) | 0, correct: (before.correct + correct) | 0 }
        : { answered, correct },
    );
  }
  return byAnswer;
}
