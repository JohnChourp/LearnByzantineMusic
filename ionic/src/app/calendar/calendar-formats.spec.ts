import { localDate } from '../logic/calendar/local-date';

import { calendarFormats } from './calendar-formats';

/**
 * The texts of the native `WeeklyModeCalendarActivity`'s six formatters, as read on the native app (Android 15): a
 * month's full name in the genitive beside a day (ClickUp 1amndjnuyf7), its short one as it is on its own.
 */
describe('calendarFormats (native WeeklyModeCalendarActivity formatters)', () => {
  const tuesday = localDate(2026, 6, 9);

  it('writes the six patterns in Greek as the native app shows them', () => {
    const el = calendarFormats('el');

    expect(el.monthYear({ year: 2026, month: 6 })).toBe('Ιούνιος 2026');
    expect(el.monthYear({ year: 2026, month: 12 })).toBe('Δεκέμβριος 2026');
    expect(el.fullDate(tuesday)).toBe('Τρίτη, 9 Ιουνίου 2026');
    expect(el.fullDate(localDate(2026, 12, 9))).toBe('Τετάρτη, 9 Δεκεμβρίου 2026');
    expect(el.shortDate(localDate(2026, 6, 7))).toBe('7 Ιούν 2026');
    expect(el.shortDate(localDate(2026, 12, 12))).toBe('12 Δεκ 2026');
    expect(el.longDate(localDate(2026, 6, 28))).toBe('28 Ιουνίου 2026');
    expect(el.monthNames).toEqual([
      'Ιανουάριος',
      'Φεβρουάριος',
      'Μάρτιος',
      'Απρίλιος',
      'Μάιος',
      'Ιούνιος',
      'Ιούλιος',
      'Αύγουστος',
      'Σεπτέμβριος',
      'Οκτώβριος',
      'Νοέμβριος',
      'Δεκέμβριος',
    ]);
    // The native picker's twelve chips.
    expect(el.monthShortNames.join(' ')).toBe('Ιαν Φεβ Μάρ Απρ Μάι Ιούν Ιούλ Αύγ Σεπ Οκτ Νοέ Δεκ');
  });

  it('writes every Greek month in the genitive beside a day (ClickUp 1amndjnuyf7)', () => {
    const el = calendarFormats('el');

    expect(Array.from({ length: 12 }, (_, month) => el.longDate(localDate(2026, month + 1, 9)))).toEqual([
      '9 Ιανουαρίου 2026',
      '9 Φεβρουαρίου 2026',
      '9 Μαρτίου 2026',
      '9 Απριλίου 2026',
      '9 Μαΐου 2026',
      '9 Ιουνίου 2026',
      '9 Ιουλίου 2026',
      '9 Αυγούστου 2026',
      '9 Σεπτεμβρίου 2026',
      '9 Οκτωβρίου 2026',
      '9 Νοεμβρίου 2026',
      '9 Δεκεμβρίου 2026',
    ]);
  });

  it('writes them in English in the native order, day first', () => {
    const en = calendarFormats('en');

    expect(en.monthYear({ year: 2026, month: 6 })).toBe('June 2026');
    expect(en.fullDate(tuesday)).toBe('Tuesday, 9 June 2026');
    expect(en.shortDate(tuesday)).toBe('9 Jun 2026');
    expect(en.longDate(tuesday)).toBe('9 June 2026');
    expect(en.monthShortNames.join(' ')).toBe('Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec');
  });

  it('keeps the day whatever the phone’s time zone, and four digits of year', () => {
    const el = calendarFormats('el');

    // The first and last day of a year, where a zone's offset would move the date.
    expect(el.fullDate(localDate(2026, 1, 1))).toBe('Πέμπτη, 1 Ιανουαρίου 2026');
    expect(el.fullDate(localDate(2026, 12, 31))).toBe('Πέμπτη, 31 Δεκεμβρίου 2026');
    expect(el.monthYear({ year: 1899, month: 12 })).toBe('Δεκέμβριος 1899');
  });

  it('writes the short month with its year, as the native `LLL yyyy` (ClickUp 1amndjnte66)', () => {
    expect(calendarFormats('el').monthYearShort({ year: 2026, month: 12 })).toBe('Δεκ 2026');
    expect(calendarFormats('el').monthYearShort({ year: 2026, month: 5 })).toBe('Μάι 2026');
    expect(calendarFormats('en').monthYearShort({ year: 2026, month: 9 })).toBe('Sep 2026');
    for (const language of ['el', 'en']) {
      const formats = calendarFormats(language);
      for (let month = 1; month <= 12; month++) {
        const shortLabel = formats.monthYearShort({ year: 2026, month });
        expect(shortLabel).toMatch(/ 2026$/);
        expect(shortLabel.length).toBeLessThanOrEqual(formats.monthYear({ year: 2026, month }).length);
      }
    }
  });
});
