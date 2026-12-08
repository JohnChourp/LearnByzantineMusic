import {
  MAX_HELD_SAMPLES,
  type VoiceRangeAdvice,
  adviseVoiceRange,
  heldPitchHz,
  isHeardPitch,
} from './voice-range-advisor';

/**
 * The steps of «Βρες τη φωνή σου», ported from the native `voice/VoiceRangeTest` (ClickUp 1amndjntq9c).
 *
 * The singer holds the lowest comfortable note, then the highest, and gets a suggestion. Nothing applies it until
 * they accept. The listening itself is the page's: this only collects what it hears while a step listens, and
 * decides when a step has heard enough.
 *
 * Each function returns a new state, or the same object when nothing changes.
 */

/**
 * - `INTRO`: what the test is, and «Ξεκίνα». The microphone is asked for only from here.
 * - `LOWEST`: hold the lowest note you sing comfortably.
 * - `HIGHEST`: now the highest.
 * - `RESULT`: the suggestion, to accept or not.
 * - `RETRY`: the two notes do not make a range: sing them again.
 */
export type VoiceRangeStep = 'INTRO' | 'LOWEST' | 'HIGHEST' | 'RESULT' | 'RETRY';

export interface VoiceRangeTest {
  readonly step: VoiceRangeStep;
  /** What was heard during the current step, in Hz. */
  readonly heardHz: readonly number[];
  readonly lowestHz: number | null;
  readonly advice: VoiceRangeAdvice | null;
}

export const VOICE_RANGE_INTRO: VoiceRangeTest = { step: 'INTRO', heardHz: [], lowestHz: null, advice: null };

/** Whether the microphone should be on. */
export function isVoiceRangeListening(test: VoiceRangeTest): boolean {
  return test.step === 'LOWEST' || test.step === 'HIGHEST';
}

/** A step can end once it has heard a held note. */
export function canFinishVoiceRangeStep(test: VoiceRangeTest): boolean {
  return isVoiceRangeListening(test) && heldPitchHz(test.heardHz) !== null;
}

/** From the introduction, or after a failed try: listen for the lowest note. */
export function startVoiceRange(): VoiceRangeTest {
  return { ...VOICE_RANGE_INTRO, step: 'LOWEST' };
}

/** One detection from the pitch engine. It is ignored unless a step is listening. */
export function hearVoiceRange(test: VoiceRangeTest, frequencyHz: number | null): VoiceRangeTest {
  if (!isVoiceRangeListening(test) || frequencyHz === null || !isHeardPitch(frequencyHz)) return test;
  return { ...test, heardHz: [...test.heardHz, frequencyHz].slice(-MAX_HELD_SAMPLES) };
}

/** Ends the listening step: the lowest note leads to the highest, the highest to the result. */
export function finishVoiceRangeStep(test: VoiceRangeTest): VoiceRangeTest {
  const held = heldPitchHz(test.heardHz);
  if (held === null) return test;
  switch (test.step) {
    case 'LOWEST':
      return { ...test, step: 'HIGHEST', heardHz: [], lowestHz: held };
    case 'HIGHEST': {
      const advice = test.lowestHz === null ? null : adviseVoiceRange(test.lowestHz, held);
      return advice === null
        ? { ...VOICE_RANGE_INTRO, step: 'RETRY' }
        : { ...test, step: 'RESULT', heardHz: [], advice };
    }
    default:
      return test;
  }
}
