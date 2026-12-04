import paschaFixture from '../fixtures/calendar-pascha.json';
import toneFixture from '../fixtures/calendar-tone.json';
import { fixtureMismatches } from '../testing/fixture-match';

import { cycleStartForDate, resolveTone } from './liturgical-tone';
import { formatLocalDate, lengthOfYear, localDate, parseLocalDate, plusDays } from './local-date';
import { paschaDate } from './pascha';
import { toneCode } from './tone-code.testing';

/**
 * `OrthodoxPaschaCalculatorTest`, `LiturgicalToneCycleTest`, `LiturgicalToneCycleKnownFixturesTest` and
 * `LiturgicalTonePentecostarionTest`: every date from 1900 to 2100 gets the native tone.
 */
describe('Pascha and the tone cycle against the Kotlin fixtures', () => {
  const date = (text: string) => parseLocalDate(text) ?? fail(text);

  it('computes Pascha for 1583 … 2300', () => {
    const actual = paschaFixture.data.dates.map(([year]) => [year, formatLocalDate(paschaDate(Number(year)))]);
    expect(fixtureMismatches(actual, paschaFixture.data.dates)).toEqual([]);
  });

  it('refuses years before the Gregorian calendar with the native message', () => {
    const actual = paschaFixture.data.rejected.map(([year]) => {
      try {
        paschaDate(Number(year));
        return [year, null];
      } catch (error) {
        return [year, (error as Error).message];
      }
    });
    expect(fixtureMismatches(actual, paschaFixture.data.rejected)).toEqual([]);
  });

  it('gives every day of 1900 … 2100 the native kind and tone', () => {
    const actual = toneFixture.data.years.map(([year]) => {
      const first = localDate(Number(year), 1, 1);
      const codes = Array.from({ length: lengthOfYear(Number(year)) }, (_, i) =>
        toneCode(resolveTone(plusDays(first, i))),
      );
      return [year, codes.join('')];
    });
    expect(fixtureMismatches(actual, toneFixture.data.years)).toEqual([]);
  });

  it('matches the whole result, mode and cycle start around every boundary', () => {
    const actual = toneFixture.data.samples.map((sample) => {
      const tone = resolveTone(date(sample.date));
      return {
        date: formatLocalDate(tone.selectedDate),
        weekStart: formatLocalDate(tone.weekStart),
        weekEnd: formatLocalDate(tone.weekEnd),
        kind: tone.kind,
        toneIndex: tone.toneIndex,
        modeKey: tone.mode?.key ?? null,
        cycleStart: formatLocalDate(cycleStartForDate(tone.selectedDate)),
      };
    });
    expect(fixtureMismatches(actual, toneFixture.data.samples)).toEqual([]);
  });
});

function fail(text: string): never {
  throw new Error(`fixture date ${text} does not parse`);
}
