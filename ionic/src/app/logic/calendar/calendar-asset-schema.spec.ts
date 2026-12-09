import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { ASSET_NAME, VERSION_FROM_FILENAME, validateCalendarDataset } from './calendar-dataset-schema.testing';

/**
 * The native `CalendarCelebrationsAssetSchemaTest`, on the file the Ionic build copies (ClickUp 1amndjntq9d), in two
 * halves that are both needed:
 * 1. the shipped asset satisfies the schema, which is what users get;
 * 2. every rule of the schema rejects something. Each case below changes the real asset and names the message it
 *    expects, so no rule passes because another one caught the change.
 */
describe('the shipped εορτολόγιο against its schema (native CalendarCelebrationsAssetSchemaTest)', () => {
  // The asset stays with the native app until the port replaces it; `scripts/copy-datasets.mjs` copies this file.
  const assetText = readFileSync(resolve(process.cwd(), '..', 'app/src/main/assets', ASSET_NAME), 'utf8');

  const problemsFor = (transform: (text: string) => string) => validateCalendarDataset(transform(assetText));

  /** A change is rejected, and for the stated reason. */
  function expectRejects(because: string, transform: (text: string) => string): void {
    const problems = problemsFor(transform);
    expect(
      problems.some((problem) => problem.includes(because)),
      `expected a problem mentioning "${because}", got: ${JSON.stringify(problems.slice(0, 3))}`,
    ).toBe(true);
  }

  it('reads the asset itself', () => {
    // An empty text would be "not a JSON object", and every change below would fail for the wrong reason.
    expect(assetText.length).toBeGreaterThan(100_000);
    expect(assetText.trimStart().startsWith('{')).toBe(true);
  });

  it('finds no problem in the shipped asset', () => {
    expect(validateCalendarDataset(assetText)).toEqual([]);
  });

  it('has the version of its file name', () => {
    expect(VERSION_FROM_FILENAME).toBe('1');
    expect(assetText.includes('"version": "1"') || assetText.includes('"version":"1"')).toBe(true);
  });

  it('rejects a version that disagrees with the file name', () => {
    expectRejects('the file name says v1', (text) => text.replaceAll('"version": "1"', '"version": "2"'));
  });

  it('rejects a missing header field', () => {
    expectRejects('missing required field: language', (text) => text.replaceAll('"language"', '"language_removed"'));
  });

  it('rejects an unknown celebration type', () => {
    // The app's parser reads it as a normal day: a typo would quietly turn a public holiday into an ordinary day.
    expectRejects('not one of', (text) => text.replaceAll('"public_holiday"', '"public_holidayy"'));
  });

  it('rejects a blank title', () => {
    expectRejects('title is blank', (text) => text.replaceAll('"title": "Πρωτοχρονιά"', '"title": "   "'));
  });

  it('rejects a field of the wrong type', () => {
    expectRejects('should be boolean', (text) => text.replaceAll('"is_half_day": false', '"is_half_day": "false"'));
  });

  it('rejects a date key that is not YYYY-MM-DD', () => {
    expectRejects('is not a YYYY-MM-DD date', (text) => text.replaceAll('"2026-01-01": [', '"01/01/2026": ['));
  });

  it('rejects a day with no entries', () => {
    const problems = problemsFor((text) => text.replace(/("2026-01-02":\s*)\[[^\]]*]/g, '$1[]'));

    expect(problems.some((problem) => problem.includes('is empty'))).toBe(true);
  });

  it('rejects a provenance field, inside the days too', () => {
    // The app's parser checks the readings only; the rule is about the whole dataset.
    expectRejects('forbidden provenance field', (text) =>
      text.replaceAll('"title": "Πρωτοχρονιά"', '"source": "somewhere", "title": "Πρωτοχρονιά"'),
    );
  });

  it('rejects a URL anywhere in the file', () => {
    expectRejects('contains a URL', (text) =>
      text.replaceAll('"country_scope": "GR"', '"country_scope": "https://example.org"'),
    );
  });

  it('rejects a reading id given twice', () => {
    expectRejects('is not unique', (text) => text.replaceAll('"2026-01-01-apostle-1"', '"2026-01-01-gospel-1"'));
  });

  it('rejects a reading id that does not name its date and section', () => {
    expectRejects('should start with', (text) =>
      text.replaceAll('"id": "2026-01-02-apostle-1"', '"id": "apostle-1-2026-01-02"'),
    );
  });

  it('rejects a blank reading field', () => {
    expectRejects('is missing or blank: reference', (text) =>
      text.replaceAll('"reference": "ΠΡΟΣ ΚΟΛΟΣΣΑΕΙΣ Β´ 8 - 12"', '"reference": ""'),
    );
  });

  it('rejects readings for a date with no day entry', () => {
    // One more day of readings, on a date the calendar does not list at all.
    expectRejects('has no matching entry in days', (text) =>
      text.replace('"readings": {\n', '"readings": {\n    "1801-01-01": {"apostle": [], "gospel": []},\n'),
    );
  });

  it('rejects a file that is not JSON, without throwing', () => {
    expect(validateCalendarDataset('not json at all').some((problem) => problem.includes('not a JSON object'))).toBe(
      true,
    );
  });

  it('changes the asset in each case above: every text they replace is in it', () => {
    // A change that finds nothing to replace would test nothing.
    const replaced = [
      '"version": "1"',
      '"language"',
      '"public_holiday"',
      '"title": "Πρωτοχρονιά"',
      '"is_half_day": false',
      '"2026-01-01": [',
      '"country_scope": "GR"',
      '"2026-01-01-apostle-1"',
      '"2026-01-01-gospel-1"',
      '"id": "2026-01-02-apostle-1"',
      '"reference": "ΠΡΟΣ ΚΟΛΟΣΣΑΕΙΣ Β´ 8 - 12"',
      '"readings": {\n',
    ];
    for (const text of replaced) expect(assetText.includes(text), text).toBe(true);
    expect(/"2026-01-02":\s*\[[^\]]*]/.test(assetText)).toBe(true);
  });
});
