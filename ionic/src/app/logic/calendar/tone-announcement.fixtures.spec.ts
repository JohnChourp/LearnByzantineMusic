import fixture from '../fixtures/calendar-announcement.json';
import { fixtureMismatches } from '../testing/fixture-match';

import { lengthOfYear, localDate, parseLocalDate, plusDays } from './local-date';
import { VESPERS_SECOND_OF_DAY, toneAnnouncementAt, toneAnnouncementNow } from './tone-announcement';
import { toneCode } from './tone-code.testing';

/** `WeeklyToneAnnouncementTest`: what is announced at the vespers hour of every day, 1900 … 2100. */
describe('the vespers announcement against the Kotlin fixtures', () => {
  const data = fixture.data;

  it('keeps the owner’s noon', () => {
    expect(data.vespers).toBe('12:00');
    expect(VESPERS_SECOND_OF_DAY).toBe(12 * 3600);
  });

  it('announces the native tone at the vespers hour of every day', () => {
    const actual = data.years.map(([year]) => {
      const first = localDate(Number(year), 1, 1);
      const codes = Array.from({ length: lengthOfYear(Number(year)) }, (_, i) => {
        const tonight = toneAnnouncementAt(plusDays(first, i), VESPERS_SECOND_OF_DAY).fromVespers;
        return tonight ? toneCode(tonight) : '-';
      });
      return [year, codes.join('')];
    });
    expect(fixtureMismatches(actual, data.years)).toEqual([]);
  });

  it('matches today, tonight and the current tone at midnight, just before noon, noon and late evening', () => {
    const actual = data.moments.map(([text, second]) => {
      const announcement = toneAnnouncementAt(parseLocalDate(String(text)) ?? localDate(1, 1, 1), Number(second));
      return [
        text,
        second,
        toneCode(announcement.today),
        announcement.fromVespers ? toneCode(announcement.fromVespers) : null,
        announcement.currentToneIndex,
      ];
    });
    expect(fixtureMismatches(actual, data.moments)).toEqual([]);
  });

  it('refuses a time that is not inside one day', () => {
    const day = localDate(2026, 6, 27);
    for (const second of [-1, 24 * 3600, Number.NaN, Number.POSITIVE_INFINITY, Date.now() / 1000]) {
      expect(() => toneAnnouncementAt(day, second)).toThrow(RangeError);
    }
    expect(toneAnnouncementAt(day, 24 * 3600 - 0.001).fromVespers).not.toBeNull();
  });

  it('reads the device clock in local time', () => {
    const saturdayNoon = new Date(2026, 5, 27, 12, 0, 0);
    expect(toneAnnouncementNow(saturdayNoon)).toEqual(
      toneAnnouncementAt(localDate(2026, 6, 27), VESPERS_SECOND_OF_DAY),
    );
    const justBefore = new Date(2026, 5, 27, 11, 59, 59, 999);
    expect(toneAnnouncementNow(justBefore).fromVespers).toBeNull();
  });
});
