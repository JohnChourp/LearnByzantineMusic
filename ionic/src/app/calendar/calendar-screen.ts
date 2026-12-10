import type { CalendarCelebrationType, CalendarReadingText, CalendarRepository } from '../logic/calendar/celebrations';
import {
  type LocalDate,
  type YearMonth,
  compareDates,
  dayOfWeek,
  floorMod,
  lengthOfMonth,
  parseLocalDate,
  yearMonthOf,
} from '../logic/calendar/local-date';
import type { CalendarSelection } from '../logic/calendar/opening-selection';

/**
 * What the native `WeeklyModeCalendarActivity` works out between a press and the screen (ClickUp 1amndjntq9d): where
 * the selection goes, the month's grid, and the notice of a month the dataset does not cover fully.
 */

/** The years the month and year picker steps through. The arrows of the month row go past them, as natively. */
export const MIN_PICKER_YEAR = 1900;
export const MAX_PICKER_YEAR = 2100;

/** Where a reading of the calendar opens: `?id=` the reading, `?date=` its day, as the native extras. */
export const READING_TEXT_ROUTE = '/calendar/reading';

/** One day of the grid. The selection is not here: the screen applies it. */
export interface DayCell {
  readonly day: number;
  readonly isToday: boolean;
  /** The first of the day's celebrations, by priority, that is not a normal day; null draws no dot. */
  readonly markerType: CalendarCelebrationType | null;
}

export interface MonthGrid {
  /** `year × 12 + (month − 1)`: which way a change of month slides. */
  readonly monthKey: number;
  /** Rows of seven, Sunday first; null fills the row before the 1st and after the last day. */
  readonly weeks: readonly (readonly (DayCell | null)[])[];
}

/** `moveMonth`: the month [deltaMonths] away, on the same day of the month or its last day. */
export function moveMonth(selection: CalendarSelection, deltaMonths: number): CalendarSelection {
  const index = selection.month.year * 12 + (selection.month.month - 1) + deltaMonths;
  return inMonth({ year: Math.floor(index / 12), month: floorMod(index, 12) + 1 }, selection.date.day);
}

/** `pickMonth`: the picker's month, on the same day of the month or its last day. */
export function pickMonth(selection: CalendarSelection, year: number, month: number): CalendarSelection {
  return inMonth({ year, month }, selection.date.day);
}

/** `selectDay`: a day of the visible month. */
export function selectDay(selection: CalendarSelection, day: number): CalendarSelection {
  return inMonth(selection.month, Math.max(day, 1));
}

/** `jumpToToday`. */
export function selectToday(today: LocalDate): CalendarSelection {
  return { date: today, month: yearMonthOf(today) };
}

function inMonth(month: YearMonth, day: number): CalendarSelection {
  return { date: { ...month, day: Math.min(day, lengthOfMonth(month.year, month.month)) }, month };
}

/** `buildMonthGrid`: the days of [month]; their dots come once [repository] is loaded. */
export function buildMonthGrid(month: YearMonth, today: LocalDate, repository: CalendarRepository | null): MonthGrid {
  const cells: (DayCell | null)[] = [];
  const leadingEmptyCells = dayOfWeek({ ...month, day: 1 }) % 7;
  for (let i = 0; i < leadingEmptyCells; i++) cells.push(null);
  for (let day = 1; day <= lengthOfMonth(month.year, month.month); day++) {
    const date = { ...month, day };
    cells.push({
      day,
      isToday: compareDates(date, today) === 0,
      markerType: repository?.celebrations(date).find((c) => c.type !== 'normal_day')?.type ?? null,
    });
  }
  while (cells.length % 7 !== 0) cells.push(null);
  const weeks: (DayCell | null)[][] = [];
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
  return { monthKey: month.year * 12 + (month.month - 1), weeks };
}

/**
 * `coverageNoticeRes`: the string key of the notice for [month], or null when the dataset covers it fully. Without
 * it an empty day in a month that is not filled in looks like an ordinary day in one that is.
 */
export function coverageNoticeKey(repository: CalendarRepository, month: YearMonth): string | null {
  switch (repository.monthCoverage(month)) {
    case 'COMPLETE':
      return repository.readingsCoverage(month) === 'COMPLETE'
        ? null
        : 'weekly_mode_calendar_coverage_readings_missing';
    case 'PARTIAL':
      return 'weekly_mode_calendar_coverage_partial';
    case 'NONE':
      return 'weekly_mode_calendar_coverage_none';
  }
}

/** `typeLabelRes`: the name of a kind of day, as the legend, the badges and the days' descriptions say it. */
export function celebrationTypeKey(type: CalendarCelebrationType): string {
  return `weekly_mode_calendar_type_${type}`;
}

/**
 * The reading «Κείμενο αναγνώσματος» shows, as the native `ReadingTextActivity.loadReadingFromIntent` finds it: none
 * for a blank id or date, or for a date `LocalDate.parse` refuses.
 */
export function findReading(
  repository: CalendarRepository,
  id: string | undefined,
  date: string | undefined,
): CalendarReadingText | null {
  const readingId = id?.trim() ?? '';
  const rawDate = date?.trim() ?? '';
  if (readingId === '' || rawDate === '') {
    return null;
  }
  const day = parseLocalDate(rawDate);
  return day && repository.readingById(day, readingId);
}

/** What the month row shows: the title, and whether «Σήμερα» is icon-only to make room. */
export interface MonthTitleFit {
  readonly title: string;
  readonly compactToday: boolean;
}

/**
 * The native `fitMonthTitle` (ClickUp 1amndjnte66): the month title for a slot of `slotWithTodayText` px, the room
 * while «Σήμερα» shows its text. `full` («Δεκέμβριος 2026») when it fits, else `short` («Δεκ 2026»); when even that
 * does not fit, «Σήμερα» turns icon-only so the year stays. An empty `short` keeps `full`.
 */
export function fitMonthTitle(
  full: string,
  short: string,
  fullWidth: number,
  shortWidth: number,
  slotWithTodayText: number,
): MonthTitleFit {
  if (fullWidth <= slotWithTodayText) return { title: full, compactToday: false };
  if (short !== '' && shortWidth <= slotWithTodayText) return { title: short, compactToday: false };
  return { title: short || full, compactToday: true };
}

/**
 * The room «Σήμερα» takes back from the title when its text returns (ClickUp 1amndjnte66): its width with the text,
 * less its icon-only width. Both are at least `minWidth`, the 48 px to touch, so the text costs less than its width.
 */
export function todayTextRoom(textWidth: number, iconOnlyWidth: number, gap: number, minWidth: number): number {
  return Math.max(minWidth, iconOnlyWidth + gap + textWidth) - Math.max(minWidth, iconOnlyWidth);
}

/**
 * The room the title is judged by (ClickUp 1amndjnte66): its `slot` while «Σήμερα» shows its text, whatever it shows
 * now. Icon-only, the slot is `textRoom` wider than that, so the choice does not flip back and forth; 1 px to spare
 * before the text comes back, against the rounding of the layout.
 */
export function monthTitleSlot(slot: number, compactToday: boolean, textRoom: number): number {
  return compactToday ? slot - textRoom - 1 : slot;
}

/**
 * What the month button is called: `description` («Επιλογή μήνα και έτους. Τρέχον: Δεκέμβριος 2026»), which holds the
 * `full` month. When the `title` shown is the short one, it comes first, so voice control finds the button by what it
 * shows (WCAG 2.5.3 Label in Name, ClickUp 1amndjnte66), as the native `monthButtonDescription`.
 */
export function monthButtonName(description: string, title: string, full: string): string {
  return title === full ? description : `${title}. ${description}`;
}
