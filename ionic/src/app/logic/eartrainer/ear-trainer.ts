import { isonBase } from '../modes/ison-drone';
import { modeLadder } from '../modes/scales';
import { BASE_SHIFT_DEFAULT_MORIA } from '../music/base-shift';
import { MODES, type Mode, modeOf } from '../music/mode';
import type { LadderStep } from '../music/mode-ladder';

/**
 * The ear trainer («Αναγνώριση ήχου»), ported from the native `eartrainer` package (ClickUp 1amndjntq97):
 * its levels, how the next question is drawn, and the short phrase that is played. The scores are in
 * `ear-trainer-scores.ts`.
 */
export interface EarTrainerLevel {
  readonly name: 'KYRIOI' | 'ALL' | 'ALL_WITHOUT_ISON';
  /** Stored in preferences: frozen. */
  readonly key: string;
  readonly modes: readonly Mode[];
  readonly withIson: boolean;
}

export const EAR_TRAINER_LEVELS: readonly EarTrainerLevel[] = [
  { name: 'KYRIOI', key: 'kyrioi', modes: ['first', 'second', 'third', 'fourth'].map(modeOf), withIson: true },
  { name: 'ALL', key: 'all', modes: MODES, withIson: true },
  { name: 'ALL_WITHOUT_ISON', key: 'all_without_ison', modes: MODES, withIson: false },
];

export const DEFAULT_EAR_TRAINER_LEVEL = EAR_TRAINER_LEVELS[0];

export function earTrainerLevelFromKey(key: string | null | undefined): EarTrainerLevel | null {
  return EAR_TRAINER_LEVELS.find((level) => level.key === key) ?? null;
}

/**
 * The next mode to ask: any of the level's modes but the one just asked, when there is another.
 * [randomInt] returns a whole number from 0 up to, not including, its bound, like Kotlin's
 * `Random.nextInt(until)`.
 */
export function nextEarTrainerMode(
  level: EarTrainerLevel,
  previous: Mode | null,
  randomInt: (until: number) => number = (until) => Math.floor(Math.random() * until),
): Mode {
  const others = level.modes.filter((mode) => mode.name !== previous?.name);
  const candidates = others.length > 0 ? others : level.modes;
  return candidates[randomInt(candidates.length)];
}

/** How many φθόγγοι above and below the base the phrase reaches. */
export const PHRASE_STEPS_ABOVE = 3;
export const PHRASE_STEPS_BELOW = 2;
export const PHRASE_NOTE_MILLIS = 450;
export const PHRASE_LAST_NOTE_MILLIS = 900;

const OFFSETS = [0, 1, 2, 3, 2, 1, 0, -1, -2, -1, 0];

/** The rungs of the phrase, on the mode's own ladder at shift 0: up three from the base, back, down two. */
export function phraseRungs(mode: Mode): LadderStep[] {
  const window = phraseWindow(mode);
  return OFFSETS.map((offset) => window.get(offset)!);
}

/** The rung the ison holds under the phrase: the base. */
export function phraseIson(mode: Mode): LadderStep {
  return phraseWindow(mode).get(0)!;
}

/** The phrase's rungs from two below to three above the base, in μόρια from the base. */
export function phraseMoriaFromBase(mode: Mode): number[] {
  const window = phraseWindow(mode);
  const base = window.get(0)!.moriaFromNi;
  const result: number[] = [];
  for (let offset = -PHRASE_STEPS_BELOW; offset <= PHRASE_STEPS_ABOVE; offset++) {
    result.push(window.get(offset)!.moriaFromNi - base);
  }
  return result;
}

function phraseWindow(mode: Mode): Map<number, LadderStep> {
  const ascending = [...modeLadder(mode, BASE_SHIFT_DEFAULT_MORIA).steps].reverse();
  const base = isonBase(mode);
  const baseIndex = ascending.findIndex((step) => step.phthong.equals(base));
  if (!(baseIndex - PHRASE_STEPS_BELOW >= 0 && baseIndex + PHRASE_STEPS_ABOVE <= ascending.length - 1)) {
    throw new Error(`the ladder of ${mode.name} does not hold its base with room around it`);
  }
  const window = new Map<number, LadderStep>();
  for (let offset = -PHRASE_STEPS_BELOW; offset <= PHRASE_STEPS_ABOVE; offset++) {
    window.set(offset, ascending[baseIndex + offset]);
  }
  return window;
}
