import fixture from '../fixtures/modes-apichima.json';
import { modeOf } from '../music/mode';
import { fixtureMismatches } from '../testing/fixture-match';

import { APICHIMA_SPEED_MS, apichimaFrequencies, parseApichima, playableApichima } from './apichima';
import { modeLadder } from './scales';

/** `ApichimaSequenceTest`: every mode's απήχημα (and the alternatives) resolve on its own ladder. */
describe('απηχήματα against the Kotlin fixtures', () => {
  const data = fixture.data;
  const pairs = (steps: { syllable: string; phthongLabel: string }[]): string[][] =>
    steps.map((s) => [s.syllable, s.phthongLabel]);

  it('keeps the two playback speeds', () => {
    expect(fixtureMismatches(Object.entries(APICHIMA_SPEED_MS), data.speeds)).toEqual([]);
  });

  it('parses all ten teaching texts and sounds them on their mode’s ladder at three shifts', () => {
    expect(data.modes.flatMap((m) => m.texts)).toHaveLength(10);
    const actual = data.modes.map((m) => ({
      mode: m.mode,
      texts: m.texts.map((t) => {
        const steps = parseApichima(t.text);
        return {
          resource: t.resource,
          text: t.text,
          steps: pairs(steps),
          frequencies: [0, 12, -24].map((shift) => [
            shift,
            apichimaFrequencies(steps, modeLadder(modeOf(m.mode), shift)),
          ]),
        };
      }),
    }));
    expect(fixtureMismatches(actual, data.modes)).toEqual([]);
  });

  it('parses the edge cases and pairs translated syllables the same way', () => {
    expect(
      fixtureMismatches(
        data.parse.map(([input]) => [input, pairs(parseApichima(input as string))]),
        data.parse,
      ),
    ).toEqual([]);
    expect(
      fixtureMismatches(
        data.playable.map(([g, s]) => [g, s, pairs(playableApichima(g as string, s as string))]),
        data.playable,
      ),
    ).toEqual([]);
  });
});
