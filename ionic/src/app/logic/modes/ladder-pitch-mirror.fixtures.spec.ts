import fixture from '../fixtures/modes-pitch-mirror.json';
import { modeOf } from '../music/mode';
import { fixtureMismatches } from '../testing/fixture-match';

import { readingInTune, readingLabel, readLadderPitch } from './ladder-pitch-mirror';
import { modeLadder } from './scales';

/**
 * `LadderPitchMirrorTest`, `NearestRungFirstTest`: «Πού είμαι» on every mode's ladder. The rung and the
 * in-tune verdict are exact; the deviation is within 1e-12 μόρια (the Kotlin test allows 1e-9).
 */
describe('«Πού είμαι» against the Kotlin fixtures', () => {
  it('reads every sung pitch to the same rung and deviation', () => {
    const actual = fixture.data.modes.map((m) => {
      const ladder = modeLadder(modeOf(m.mode), m.baseShift);
      return {
        ...m,
        readings: m.readings.map(([hz]) => {
          const reading = readLadderPitch(ladder, hz as number);
          return [
            hz,
            reading && readingLabel(reading),
            reading && reading.deviationMoria,
            reading && readingInTune(reading),
          ];
        }),
      };
    });
    expect(fixtureMismatches(actual, fixture.data.modes, { absolute: 1e-12 })).toEqual([]);
  });
});
