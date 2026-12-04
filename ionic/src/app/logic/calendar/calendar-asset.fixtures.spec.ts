import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import fixture from '../fixtures/calendar-asset-digest.json';
import { fixtureMismatches } from '../testing/fixture-match';

import {
  type CalendarCelebration,
  type CalendarReadingText,
  CalendarRepository,
  parseCalendarDataset,
} from './celebrations';

/**
 * The shipped εορτολόγιο (`app/src/main/assets`) read by the port: the same days, readings and month
 * coverage as the native parser, proven by the digest `CalendarFixtures.assetDigest` exports. The
 * `CalendarMonthCoverageTest` checks of the shipped asset live here. When the calendar screen moves the
 * asset, point [ASSET] at its new place and keep this spec.
 */
describe('the shipped εορτολόγιο against the Kotlin digest', () => {
  const data = fixture.data;
  const ASSET = resolve(process.cwd(), '..', data.asset);
  const bytes = readFileSync(ASSET);
  const dataset = parseCalendarDataset(bytes.toString('utf8'));
  const sha256 = (value: string | Buffer) => createHash('sha256').update(value).digest('hex');
  const celebration = (c: CalendarCelebration) =>
    [c.title, c.type, String(c.isOfficialNonWorking), String(c.isHalfDay), c.description, String(c.priority)].join(
      '\u001f',
    );
  const reading = (r: CalendarReadingText) => [r.id, r.reference, r.textAncient, r.textModern].join('\u001f');

  it('reads the asset the digest was made from', () => {
    expect(sha256(bytes)).toBe(data.assetSha256);
  });

  it('keeps every day and reading the native parser keeps', () => {
    let canonical = '';
    for (const [date, list] of dataset.celebrationsByDate) {
      canonical += `D\t${date}\t${list.map(celebration).join('\u001e')}\n`;
    }
    for (const [date, day] of dataset.readingsByDate) {
      canonical += `R\t${date}\t${day.apostle.map(reading).join('\u001e')}\t${day.gospel.map(reading).join('\u001e')}\n`;
    }
    expect([dataset.celebrationsByDate.size, dataset.readingsByDate.size]).toEqual([data.days, data.readingDays]);
    expect(sha256(canonical)).toBe(data.canonicalSha256);
  });

  it('reports the native coverage for every month of 1900 … 2100', () => {
    const repository = CalendarRepository.fromDataset(dataset);
    const actual = data.coverage.map(([year]) => {
      const months = Array.from({ length: 12 }, (_, i) => ({ year: Number(year), month: i + 1 }));
      return [
        year,
        months.map((m) => repository.monthCoverage(m)[0]).join(''),
        months.map((m) => repository.readingsCoverage(m)[0]).join(''),
      ];
    });
    expect(fixtureMismatches(actual, data.coverage)).toEqual([]);
  });
});
