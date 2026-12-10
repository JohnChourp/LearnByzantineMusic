import { type CalendarCelebration, CalendarRepository } from '../logic/calendar/celebrations';
import { type LocalDate, lengthOfMonth, localDate } from '../logic/calendar/local-date';

import {
  buildMonthGrid,
  celebrationTypeKey,
  coverageNoticeKey,
  findReading,
  fitMonthTitle,
  monthButtonName,
  monthTitleSlot,
  moveMonth,
  pickMonth,
  selectDay,
  selectToday,
  todayTextRoom,
} from './calendar-screen';

function celebration(type: CalendarCelebration['type'], priority: number): CalendarCelebration {
  return { title: type, type, isOfficialNonWorking: false, isHalfDay: false, description: '', priority };
}

/** A repository with an entry on each of [dates]. */
function repositoryOf(
  dates: readonly LocalDate[],
  entries: (date: LocalDate) => CalendarCelebration[] = () => [celebration('normal_day', 100)],
  readings: readonly LocalDate[] = [],
): CalendarRepository {
  return CalendarRepository.of(
    dates.map((date) => [date, entries(date)] as const),
    readings.map((date) => [date, { apostle: [], gospel: [] }] as const),
  );
}

function wholeMonth(year: number, month: number): LocalDate[] {
  return Array.from({ length: lengthOfMonth(year, month) }, (_, i) => localDate(year, month, i + 1));
}

/** The native `WeeklyModeCalendarActivity`: `moveMonth`, `pickMonth`, `selectDay`, `jumpToToday`. */
describe('the calendar’s selection', () => {
  const end = { date: localDate(2026, 1, 31), month: { year: 2026, month: 1 } };

  it('keeps the day of the month when the month changes, or takes the month’s last day', () => {
    expect(moveMonth(end, 1)).toEqual({ date: localDate(2026, 2, 28), month: { year: 2026, month: 2 } });
    expect(moveMonth(end, 2)).toEqual({ date: localDate(2026, 3, 31), month: { year: 2026, month: 3 } });
    expect(pickMonth(end, 2028, 2)).toEqual({ date: localDate(2028, 2, 29), month: { year: 2028, month: 2 } });
  });

  it('crosses the year both ways', () => {
    expect(moveMonth(end, -1).month).toEqual({ year: 2025, month: 12 });
    expect(moveMonth({ date: localDate(2026, 12, 9), month: { year: 2026, month: 12 } }, 1)).toEqual({
      date: localDate(2027, 1, 9),
      month: { year: 2027, month: 1 },
    });
  });

  it('selects a day of the visible month only', () => {
    const february = { date: localDate(2026, 2, 3), month: { year: 2026, month: 2 } };

    expect(selectDay(february, 14).date).toEqual(localDate(2026, 2, 14));
    expect(selectDay(february, 31).date).toEqual(localDate(2026, 2, 28));
    expect(selectDay(february, 0).date).toEqual(localDate(2026, 2, 1));
  });

  it('jumps to today and its month', () => {
    expect(selectToday(localDate(2026, 12, 9))).toEqual({
      date: localDate(2026, 12, 9),
      month: { year: 2026, month: 12 },
    });
  });
});

/** The native `buildMonthGrid`. */
describe('buildMonthGrid', () => {
  it('starts the week on Sunday and fills the first and last rows', () => {
    // December 2026 starts on a Tuesday and has 31 days: two empty cells, then five rows.
    const grid = buildMonthGrid({ year: 2026, month: 12 }, localDate(2026, 12, 9), null);

    expect(grid.monthKey).toBe(2026 * 12 + 11);
    expect(grid.weeks).toHaveLength(5);
    expect(grid.weeks.every((week) => week.length === 7)).toBe(true);
    expect(grid.weeks[0].map((cell) => cell?.day ?? null)).toEqual([null, null, 1, 2, 3, 4, 5]);
    expect(grid.weeks[4].map((cell) => cell?.day ?? null)).toEqual([27, 28, 29, 30, 31, null, null]);
  });

  it('has no empty cell before a month that starts on Sunday, and six rows when it needs them', () => {
    // February 2026 starts on a Sunday and has exactly four weeks.
    const february = buildMonthGrid({ year: 2026, month: 2 }, localDate(2026, 12, 9), null);
    expect(february.weeks).toHaveLength(4);
    expect(february.weeks[0][0]?.day).toBe(1);
    // August 2026 starts on a Saturday: six rows.
    const august = buildMonthGrid({ year: 2026, month: 8 }, localDate(2026, 12, 9), null);
    expect(august.weeks).toHaveLength(6);
    expect(august.weeks[0].map((cell) => cell?.day ?? null)).toEqual([null, null, null, null, null, null, 1]);
  });

  it('marks today, in its own month only', () => {
    const today = localDate(2026, 12, 9);
    const days = (month: number) =>
      buildMonthGrid({ year: 2026, month }, today, null)
        .weeks.flat()
        .filter((cell) => cell?.isToday)
        .map((cell) => cell?.day);

    expect(days(12)).toEqual([9]);
    expect(days(11)).toEqual([]);
  });

  it('draws no dot before the dataset is loaded, then the first special celebration by priority', () => {
    const month = { year: 2026, month: 1 };
    const repository = repositoryOf([localDate(2026, 1, 1), localDate(2026, 1, 6), localDate(2026, 1, 7)], (date) =>
      date.day === 1
        ? [celebration('religious_observance', 20), celebration('public_holiday', 10)]
        : date.day === 6
          ? [celebration('normal_day', 1), celebration('half_holiday', 50)]
          : [celebration('normal_day', 100)],
    );
    const marker = (grid: ReturnType<typeof buildMonthGrid>, day: number) =>
      grid.weeks.flat().find((cell) => cell?.day === day)?.markerType;

    const before = buildMonthGrid(month, localDate(2026, 12, 9), null);
    expect([1, 6, 7].map((day) => marker(before, day))).toEqual([null, null, null]);

    const loaded = buildMonthGrid(month, localDate(2026, 12, 9), repository);
    expect(marker(loaded, 1)).toBe('public_holiday');
    expect(marker(loaded, 6)).toBe('half_holiday');
    // An ordinary day and a day with no entry draw none.
    expect(marker(loaded, 7)).toBeNull();
    expect(marker(loaded, 8)).toBeNull();
  });
});

/** The native `coverageNoticeRes`. */
describe('coverageNoticeKey', () => {
  const march = { year: 2026, month: 3 };

  it('says nothing for a month with every day and every day’s readings', () => {
    expect(coverageNoticeKey(repositoryOf(wholeMonth(2026, 3), undefined, wholeMonth(2026, 3)), march)).toBeNull();
  });

  it('says the readings are missing when only the celebrations are complete', () => {
    const repository = repositoryOf(wholeMonth(2026, 3), undefined, [localDate(2026, 3, 1)]);

    expect(coverageNoticeKey(repository, march)).toBe('weekly_mode_calendar_coverage_readings_missing');
    expect(coverageNoticeKey(repositoryOf(wholeMonth(2026, 3)), march)).toBe(
      'weekly_mode_calendar_coverage_readings_missing',
    );
  });

  it('says a month holds only the fixed feasts, or nothing', () => {
    const repository = repositoryOf([localDate(2026, 3, 25)]);

    expect(coverageNoticeKey(repository, march)).toBe('weekly_mode_calendar_coverage_partial');
    expect(coverageNoticeKey(repository, { year: 2026, month: 4 })).toBe('weekly_mode_calendar_coverage_none');
  });
});

describe('celebrationTypeKey', () => {
  it('names each kind of day by its native string', () => {
    expect(
      (['public_holiday', 'half_holiday', 'religious_observance', 'normal_day'] as const).map(celebrationTypeKey),
    ).toEqual([
      'weekly_mode_calendar_type_public_holiday',
      'weekly_mode_calendar_type_half_holiday',
      'weekly_mode_calendar_type_religious_observance',
      'weekly_mode_calendar_type_normal_day',
    ]);
  });
});

/** The native `ReadingTextActivity.loadReadingFromIntent`. */
describe('findReading', () => {
  const apostle = { id: 'a-1', reference: 'Προς Γαλάτας', textAncient: 'αρχαίο', textModern: 'νέο' };
  const gospel = { id: 'g-1', reference: 'Κατά Λουκάν', textAncient: 'αρχαίο Ε', textModern: 'νέο Ε' };
  const repository = CalendarRepository.of([], [[localDate(2026, 12, 9), { apostle: [apostle], gospel: [gospel] }]]);

  it('finds the day’s reading by its id, the Apostle’s or the Gospel’s, with the extras trimmed', () => {
    expect(findReading(repository, 'a-1', '2026-12-09')).toEqual(apostle);
    expect(findReading(repository, ' g-1 ', ' 2026-12-09\n')).toEqual(gospel);
  });

  it('finds none for a blank id or date, a date LocalDate.parse refuses, another day or another id', () => {
    const misses: [string | undefined, string | undefined][] = [
      [undefined, '2026-12-09'],
      ['a-1', undefined],
      [' ', '2026-12-09'],
      ['a-1', ''],
      ['a-1', '2026-12-9'],
      ['a-1', '2026-02-30'],
      ['a-1', '2026-12-10'],
      ['missing', '2026-12-09'],
    ];
    for (const [id, date] of misses) {
      expect(findReading(repository, id, date)).toBeNull();
    }
  });
});

/**
 * The native `fitMonthTitle` and its `MonthTitleChoiceTest` (ClickUp 1amndjnte66): at large letters the month title
 * showed «Δεκέμβριος» with the year cut off.
 */
describe('fitMonthTitle', () => {
  const full = 'Δεκέμβριος 2026';
  const short = 'Δεκ 2026';

  it('keeps the full label when it fits', () => {
    expect(fitMonthTitle(full, short, 150, 80, 150)).toEqual({ title: full, compactToday: false });
  });

  it('uses the short label when the full one does not fit', () => {
    expect(fitMonthTitle(full, short, 150, 80, 100)).toEqual({ title: short, compactToday: false });
  });

  it('turns «Σήμερα» icon-only when even the short label does not fit', () => {
    expect(fitMonthTitle(full, short, 150, 80, 45)).toEqual({ title: short, compactToday: true });
  });

  it('keeps the full label when there is no short one', () => {
    expect(fitMonthTitle(full, '', 150, 0, 150)).toEqual({ title: full, compactToday: false });
    expect(fitMonthTitle(full, '', 150, 0, 100)).toEqual({ title: full, compactToday: true });
  });
});

/** «Σήμερα» stays 48 px wide when it is icon-only, so its text takes back only what it adds beyond that. */
describe('todayTextRoom', () => {
  it('counts the text and the gap when the pill is wider than 48 px either way', () => {
    expect(todayTextRoom(52, 50, 4, 48)).toBe(56);
  });

  it('counts only what the text adds beyond the 48 px of the icon-only pill', () => {
    // 12 + 18 + 12 = 42 px icon-only, drawn 48 px wide; with «Σήμερα» (52 px) and its 4 px gap, 98 px.
    expect(todayTextRoom(52, 42, 4, 48)).toBe(50);
    expect(todayTextRoom(2, 42, 4, 48)).toBe(0);
  });

  it('is the text and the gap with no least width', () => {
    expect(todayTextRoom(52, 42, 4, 0)).toBe(56);
  });
});

describe('monthTitleSlot', () => {
  // The row's room for the title and «Σήμερα» together. «Σήμερα» is 42 px icon-only, drawn 48 px wide.
  const pill = (compact: boolean, textWidth: number) => Math.max(48, compact ? 42 : 42 + 4 + textWidth);

  it('judges the title by its room with «Σήμερα»’s text, so the choice settles at once and never flips back', () => {
    for (const textWidth of [2, 52, 90]) {
      const room = todayTextRoom(textWidth, 42, 4, 48);
      for (let row = 0; row <= 300; row++) {
        const withText = fitMonthTitle('Δεκέμβριος 2026', 'Δεκ 2026', 150, 80, row - pill(false, textWidth));
        let compact = false;
        const shown = [1, 2, 3].map(() => {
          const fit = fitMonthTitle(
            'Δεκέμβριος 2026',
            'Δεκ 2026',
            150,
            80,
            monthTitleSlot(row - pill(compact, textWidth), compact, room),
          );
          compact = fit.compactToday;
          return fit;
        });
        expect(shown, `text ${textWidth}, row ${row}`).toEqual([withText, withText, withText]);
      }
    }
  });

  it('keeps «Σήμερα» icon-only at the very edge: 1 px to spare against the rounding', () => {
    expect(monthTitleSlot(200, false, 50)).toBe(200);
    expect(monthTitleSlot(200, true, 50)).toBe(149);
  });
});

describe('monthButtonName', () => {
  const description = 'Επιλογή μήνα και έτους. Τρέχον: Δεκέμβριος 2026';

  it('is the description when the full month shows', () => {
    expect(monthButtonName(description, 'Δεκέμβριος 2026', 'Δεκέμβριος 2026')).toBe(description);
  });

  it('begins with the short month when that is what shows', () => {
    expect(monthButtonName(description, 'Δεκ 2026', 'Δεκέμβριος 2026')).toBe(`Δεκ 2026. ${description}`);
  });
});
