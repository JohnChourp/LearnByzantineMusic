import {
  CENTS_PER_OCTAVE,
  frequencyHz,
  MORIA_PER_OCTAVE,
  moriaFromNi,
  moriaToCents,
  NI_BASE_HZ,
  ratioForMoria,
} from '../../audio/tuning';
import fixture from '../fixtures/music-tuning.json';
import { fixtureMismatches } from '../testing/fixture-match';

/** `ByzantineTuningTest`, `PitchRatioTest`: every value from the Kotlin `ByzantineTuning`, exactly. */
describe('tuning against the Kotlin fixtures', () => {
  const data = fixture.data;

  it('keeps Νη at 220 Hz, 72 μόρια and 1200 cents to the octave', () => {
    expect(
      fixtureMismatches(
        [NI_BASE_HZ, MORIA_PER_OCTAVE, CENTS_PER_OCTAVE],
        [data.constants.NI_BASE_HZ, data.constants.MORIA_PER_OCTAVE, data.constants.CENTS_PER_OCTAVE],
      ),
    ).toEqual([]);
  });

  it('computes every frequency, ratio, μόρια and cents value exactly', () => {
    expect(
      fixtureMismatches(
        data.frequencyHzWhole.map(([m]) => [m, frequencyHz(m)]),
        data.frequencyHzWhole,
      ),
    ).toEqual([]);
    expect(
      fixtureMismatches(
        data.frequencyHzFractional.map(([m]) => [m, frequencyHz(m)]),
        data.frequencyHzFractional,
      ),
    ).toEqual([]);
    expect(
      fixtureMismatches(
        data.ratioForMoria.map(([m]) => [m, ratioForMoria(m)]),
        data.ratioForMoria,
      ),
    ).toEqual([]);
    expect(
      fixtureMismatches(
        data.moriaFromNi.map(([hz]) => [hz, moriaFromNi(hz)]),
        data.moriaFromNi,
      ),
    ).toEqual([]);
    expect(
      fixtureMismatches(
        data.moriaToCents.map(([m]) => [m, moriaToCents(m)]),
        data.moriaToCents,
      ),
    ).toEqual([]);
  });
});
