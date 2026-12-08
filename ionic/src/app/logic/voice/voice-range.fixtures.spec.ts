import { frequencyHz } from '../../audio/tuning';
import fixture from '../fixtures/voice-range.json';
import { fixtureMismatches } from '../testing/fixture-match';

import {
  HIGHEST_HEARD_HZ,
  LOWEST_HEARD_HZ,
  MAX_HELD_SAMPLES,
  MIN_HELD_SAMPLES,
  VOICE_ANCHOR_MORIA,
  VOICE_BASE_FRACTION,
  type VoiceRangeAdvice,
  adviseVoiceRange,
  heldPitchHz,
} from './voice-range-advisor';
import {
  VOICE_RANGE_INTRO,
  type VoiceRangeTest,
  canFinishVoiceRangeStep,
  finishVoiceRangeStep,
  hearVoiceRange,
  isVoiceRangeListening,
  startVoiceRange,
} from './voice-range-steps';

/** The whole advice, as the fixture writes it: `[lowestHz, highestHz, globalShiftMoria, octaves]` or null. */
function adviceRow(advice: VoiceRangeAdvice | null): number[] | null {
  return advice && [advice.lowestHz, advice.highestHz, advice.globalShiftMoria, advice.octaves];
}

/** `VoiceRangeAdvisorTest`, `VoiceRangeStepsTest`: the advice, the held note and the steps of the test. */
describe('«Βρες τη φωνή σου» against the Kotlin fixtures', () => {
  const data = fixture.data;

  it('keeps the constants and the modes’ average ison base', () => {
    expect([
      VOICE_BASE_FRACTION,
      LOWEST_HEARD_HZ,
      HIGHEST_HEARD_HZ,
      MIN_HELD_SAMPLES,
      MAX_HELD_SAMPLES,
      VOICE_ANCHOR_MORIA,
    ]).toEqual(data.constants);
  });

  it('advises the same for every range, and nothing where there is no range', () => {
    const actual = data.advice.map(([low, high]) => [
      low,
      high,
      adviceRow(adviseVoiceRange(Number(low), Number(high))),
    ]);
    expect(fixtureMismatches(actual, data.advice)).toEqual([]);
  });

  it('advises 0, not -0, for a voice just under the modes’ average base', () => {
    // The range's 30 % point 0.2 μόρια under the average base: `Math.round` gives -0 there.
    const low = VOICE_ANCHOR_MORIA - 0.2 - VOICE_BASE_FRACTION * 108;
    const advice = adviseVoiceRange(frequencyHz(low), frequencyHz(low + 108));
    expect(Object.is(advice?.globalShiftMoria, 0)).toBe(true);
  });

  it('hears the same held note', () => {
    const actual = data.held.map(([heard]) => [heard, heldPitchHz(heard as number[])]);
    expect(fixtureMismatches(actual, data.held)).toEqual([]);
  });

  it('walks the steps as the native test', () => {
    const actual = data.walks.map((walk) => {
      let test: VoiceRangeTest = VOICE_RANGE_INTRO;
      return walk.map(([action, frequency]) => {
        if (action === 'start') test = startVoiceRange();
        else if (action === 'finish') test = finishVoiceRangeStep(test);
        else test = hearVoiceRange(test, frequency as number | null);
        return [
          action,
          frequency,
          test.step,
          test.heardHz.length,
          test.heardHz.at(-1) ?? null,
          test.lowestHz,
          adviceRow(test.advice),
          isVoiceRangeListening(test),
          canFinishVoiceRangeStep(test),
        ];
      });
    });
    expect(fixtureMismatches(actual, data.walks)).toEqual([]);
  });

  it('returns the same state when a tap or a detection changes nothing', () => {
    expect(hearVoiceRange(VOICE_RANGE_INTRO, 220)).toBe(VOICE_RANGE_INTRO);
    expect(finishVoiceRangeStep(VOICE_RANGE_INTRO)).toBe(VOICE_RANGE_INTRO);
    const listening = startVoiceRange();
    expect(hearVoiceRange(listening, null)).toBe(listening);
    expect(hearVoiceRange(listening, LOWEST_HEARD_HZ - 1)).toBe(listening);
    expect(hearVoiceRange(listening, HIGHEST_HEARD_HZ + 1)).toBe(listening);
    expect(finishVoiceRangeStep(listening)).toBe(listening);
  });
});
