import { millisUntilToneChange } from './tone-announcement';

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;

describe('millisUntilToneChange (ClickUp 1amndjnx99e)', () => {
  it('counts to the vespers hour, and from it on to midnight', () => {
    expect(millisUntilToneChange(new Date(2026, 11, 26, 0, 0))).toBe(12 * HOUR);
    expect(millisUntilToneChange(new Date(2026, 11, 26, 11, 59))).toBe(MINUTE);
    expect(millisUntilToneChange(new Date(2026, 11, 26, 12, 0))).toBe(12 * HOUR);
    expect(millisUntilToneChange(new Date(2026, 11, 26, 23, 59))).toBe(MINUTE);
  });

  it('ends at 12:00 and at 00:00 on the clock also on the days the clocks change', () => {
    // In Athens these two days have 11 and 13 hours before noon.
    for (const [month, day] of [
      [2, 29],
      [9, 25],
    ]) {
      const start = new Date(2026, month, day);
      const noon = new Date(start.getTime() + millisUntilToneChange(start));
      expect([noon.getDate(), noon.getHours(), noon.getMinutes()]).toEqual([day, 12, 0]);
      const midnight = new Date(noon.getTime() + millisUntilToneChange(noon));
      expect([midnight.getDate(), midnight.getHours(), midnight.getMinutes()]).toEqual([day + 1, 0, 0]);
    }
  });
});
