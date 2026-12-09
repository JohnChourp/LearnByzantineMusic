import { TestBed } from '@angular/core/testing';

import { PRACTICE_LOG_KEY, PracticeLogStore } from './practice-log-store';

/** Noon on Wednesday 9 December 2026, on the test's clock. */
const NOON = new Date(2026, 11, 9, 12, 0).getTime();
const MINUTE = 60_000;

/** The native `PracticeLogStore`, on a store in memory. */
describe('PracticeLogStore (native PracticeLogStore)', () => {
  let data: Record<string, string>;
  let store: PracticeLogStore;

  beforeEach(() => {
    data = {};
    store = TestBed.inject(PracticeLogStore);
    store.useStore({
      get: ({ key }) => Promise.resolve({ value: key in data ? data[key] : null }),
      set: ({ key, value }) => {
        data[key] = value;
        return Promise.resolve();
      },
    });
  });

  it('records a completed session as the native JSON, its minutes rounded up, and returns the new summary', async () => {
    const summary = await store.recordCompletedSession(NOON - 4 * MINUTE - 10_000, NOON);

    expect(data[PRACTICE_LOG_KEY]).toBe('{"schemaVersion":1,"days":[{"date":"2026-12-09","sessions":1,"minutes":5}]}');
    expect(summary.streak).toBe(1);
    expect(summary.practisedToday).toBe(true);
    expect(summary.week.at(-1)).toEqual({ date: { year: 2026, month: 12, day: 9 }, minutes: 5, sessions: 1 });
  });

  it('adds a second session of the day to the first, and keeps the days before', async () => {
    data[PRACTICE_LOG_KEY] = '{"schemaVersion":1,"days":[{"date":"2026-12-08","sessions":1,"minutes":3}]}';
    await store.recordCompletedSession(NOON - 2 * MINUTE, NOON);

    const summary = await store.recordCompletedSession(NOON, NOON + 30 * 1000);

    expect(data[PRACTICE_LOG_KEY]).toBe(
      '{"schemaVersion":1,"days":[{"date":"2026-12-08","sessions":1,"minutes":3},' +
        '{"date":"2026-12-09","sessions":2,"minutes":3}]}',
    );
    expect(summary.streak).toBe(2);
    expect(await store.summary(NOON)).toEqual(summary);
  });

  it('counts the day the session ends on', async () => {
    const midnight = new Date(2026, 11, 10, 0, 0).getTime();

    const summary = await store.recordCompletedSession(midnight - 3 * MINUTE, midnight + MINUTE);

    expect(data[PRACTICE_LOG_KEY]).toBe('{"schemaVersion":1,"days":[{"date":"2026-12-10","sessions":1,"minutes":4}]}');
    expect(summary.practisedToday).toBe(true);
    expect(summary.week.at(-1)!.date).toEqual({ year: 2026, month: 12, day: 10 });
  });
});
