import { dayOfWeek, formatLocalDate, fromEpochDay, localDate, parseLocalDate, toEpochDay } from './local-date';

describe('local dates', () => {
  it('round-trips every day from −2000 to 12000 through its epoch day', () => {
    const start = toEpochDay(localDate(-2000, 1, 1));
    const end = toEpochDay(localDate(12_000, 12, 31));
    const broken: number[] = [];
    let previous = fromEpochDay(start - 1);
    for (let day = start; day <= end && broken.length < 5; day++) {
      const date = fromEpochDay(day);
      if (toEpochDay(date) !== day || (date.day !== previous.day + 1 && date.day !== 1)) {
        broken.push(day);
      }
      previous = date;
    }
    expect(broken).toEqual([]);
  });

  it('anchors the epoch and the week like java.time', () => {
    expect(toEpochDay(localDate(1970, 1, 1))).toBe(0);
    expect(dayOfWeek(localDate(1970, 1, 1))).toBe(4);
    expect(formatLocalDate(fromEpochDay(-1))).toBe('1969-12-31');
  });

  it('refuses impossible dates it is asked to build', () => {
    expect(() => localDate(2025, 2, 29)).toThrow(RangeError);
    expect(parseLocalDate('2025-02-29')).toBeNull();
  });
});
