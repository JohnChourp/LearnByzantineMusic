import { millisUntilNextDay } from './next-day';

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;

describe('millisUntilNextDay (native NextDayTest)', () => {
  it('counts to midnight, over the end of a month and a year too', () => {
    expect(millisUntilNextDay(new Date(2026, 11, 9, 23, 59))).toBe(MINUTE);
    expect(millisUntilNextDay(new Date(2026, 11, 31, 12, 0))).toBe(12 * HOUR);
  });

  it('is a whole day away at midnight itself', () => {
    expect(millisUntilNextDay(new Date(2026, 11, 10, 0, 0))).toBe(24 * HOUR);
  });

  it('ends at 00:00 of the next day also on the days the clocks change', () => {
    // In Athens these two days have 23 and 25 hours; a fixed 24 would end at 01:00 or at 23:00.
    for (const [month, day] of [
      [2, 29],
      [9, 25],
    ]) {
      const start = new Date(2026, month, day);
      const end = new Date(start.getTime() + millisUntilNextDay(start));
      expect([end.getMonth(), end.getDate(), end.getHours(), end.getMinutes()]).toEqual([month, day + 1, 0, 0]);
    }
  });
});
