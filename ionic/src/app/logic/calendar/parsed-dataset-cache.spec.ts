import type { ParsedCalendarDataset } from './celebrations';
import { ParsedDatasetCache } from './parsed-dataset-cache';

/** The native `ParsedDatasetCacheTest`: the calendar dataset is parsed once and shared by every screen. */
describe('ParsedDatasetCache', () => {
  const dataset: ParsedCalendarDataset = { celebrationsByDate: new Map(), readingsByDate: new Map() };

  it('lets concurrent callers share one parse', async () => {
    const cache = new ParsedDatasetCache<ParsedCalendarDataset>();
    let parses = 0;
    let finish: (value: ParsedCalendarDataset) => void = () => undefined;

    const results = Array.from({ length: 8 }, () =>
      cache.get(() => {
        parses += 1;
        return new Promise<ParsedCalendarDataset>((resolve) => (finish = resolve));
      }),
    );
    finish(dataset);

    expect(parses).toBe(1);
    for (const result of await Promise.all(results)) expect(result).toBe(dataset);
  });

  it('gives later callers the cached copy', async () => {
    const cache = new ParsedDatasetCache<ParsedCalendarDataset>();
    const first = await cache.get(async () => dataset);
    const second = await cache.get(() => {
      throw new Error('must not parse again');
    });

    expect(second).toBe(first);
  });

  it('does not keep a failed parse', async () => {
    const cache = new ParsedDatasetCache<ParsedCalendarDataset>();
    await expect(cache.get(() => Promise.reject(new Error('broken asset')))).rejects.toThrow('broken asset');
    // A parse that throws before it returns a promise fails the same way.
    await expect(
      cache.get(() => {
        throw new Error('broken asset');
      }),
    ).rejects.toThrow('broken asset');

    // The next caller gets a fresh attempt.
    expect(await cache.get(async () => dataset)).toBe(dataset);
  });
});
