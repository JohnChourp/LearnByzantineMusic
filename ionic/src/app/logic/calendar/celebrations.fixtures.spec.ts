import fixture from '../fixtures/calendar-dataset.json';
import { fixtureMismatches } from '../testing/fixture-match';

import {
  type CalendarCelebration,
  type CalendarReadingText,
  CalendarDatasetError,
  CalendarDatasetJsonError,
  CalendarRepository,
  DEFAULT_NORMAL_DAY_CELEBRATION,
  parseCalendarDataset,
} from './celebrations';
import { type LocalDate, formatLocalDate as iso, formatYearMonth, parseLocalDate, parseYearMonth } from './local-date';

/**
 * `CalendarCelebrationsRepositoryTest` and `CalendarMonthCoverageTest`: the same datasets parse to the
 * same days and readings, fail with the same messages, and answer every query the same way.
 */
describe('the εορτολόγιο dataset against the Kotlin fixtures', () => {
  const celebration = (c: CalendarCelebration) => [
    c.title,
    c.type,
    c.isOfficialNonWorking,
    c.isHalfDay,
    c.description,
    c.priority,
  ];
  const reading = (r: CalendarReadingText) => [r.id, r.reference, r.textAncient, r.textModern];
  const date = (text: string): LocalDate =>
    parseLocalDate(text) ??
    (() => {
      throw new Error(text);
    })();

  it('keeps the «no entry» celebration', () => {
    expect(fixtureMismatches(celebration(DEFAULT_NORMAL_DAY_CELEBRATION), fixture.data.fallback)).toEqual([]);
  });

  it('parses, refuses and answers queries for every case the native way', () => {
    const queries = fixture.data.cases.find((c) => c.result)?.result?.queries;
    if (!queries) {
      throw new Error('no parsed case in the fixture');
    }
    const dates = queries.celebrations.map(([d]) => date(String(d)));
    const months = queries.coverage.map(
      ([m]) =>
        parseYearMonth(String(m)) ??
        (() => {
          throw new Error(String(m));
        })(),
    );
    const ids = [...new Set(queries.readingById.map(([, id]) => String(id)))];

    const actual = fixture.data.cases.map((c) => {
      let error: { kind: string; message: string | null } | null = null;
      let result = null;
      try {
        const dataset = parseCalendarDataset(c.raw);
        const repository = CalendarRepository.fromDataset(dataset);
        result = {
          days: [...dataset.celebrationsByDate].map(([d, list]) => [d, list.map(celebration)]),
          readings: [...dataset.readingsByDate].map(([d, day]) => [
            d,
            day.apostle.map(reading),
            day.gospel.map(reading),
          ]),
          queries: {
            celebrations: dates.map((d) => [iso(d), repository.celebrations(d).map(celebration)]),
            hasSpecial: dates.map((d) => [iso(d), repository.hasSpecialCelebration(d)]),
            ordinaryKnown: dates.map((d) => [iso(d), repository.isOrdinaryDayKnown(d)]),
            dayReadings: dates.map((d) => {
              const day = repository.dayReadings(d);
              return [iso(d), day.apostle.map(reading), day.gospel.map(reading)];
            }),
            readingById: dates.flatMap((d) =>
              ids.map((id) => {
                const found = repository.readingById(d, id);
                return [iso(d), id, found ? reading(found) : null];
              }),
            ),
            coverage: months.map((m) => [
              formatYearMonth(m),
              repository.monthCoverage(m),
              repository.readingsCoverage(m),
            ]),
          },
        };
      } catch (e) {
        if (e instanceof CalendarDatasetError) {
          error = { kind: 'argument', message: e.message };
        } else if (e instanceof CalendarDatasetJsonError) {
          error = { kind: 'json', message: null };
        } else {
          throw e;
        }
      }
      return { name: c.name, raw: c.raw, error, result };
    });
    expect(fixtureMismatches(actual, fixture.data.cases)).toEqual([]);
  });
});
