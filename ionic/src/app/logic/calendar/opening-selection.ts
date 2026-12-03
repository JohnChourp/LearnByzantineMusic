import {
  type LocalDate,
  type YearMonth,
  parseLocalDate,
  parseYearMonth,
  sameYearMonth,
  yearMonthOf,
} from './local-date';

/**
 * Which date and month the calendar shows when it opens, ported from the native
 * `CalendarOpeningSelection` (ClickUp 1amndjntq97, rule from `1amndjnkc88`): a saved, readable date
 * wins; otherwise the calendar opens on [today]. The selected date always lies inside the visible
 * month, so a saved month that does not hold the date is replaced by the date's own month.
 */
export interface CalendarSelection {
  readonly date: LocalDate;
  readonly month: YearMonth;
}

export function resolveCalendarOpening(
  savedDate: string | null | undefined,
  savedMonth: string | null | undefined,
  today: LocalDate,
): CalendarSelection {
  const date = savedDate == null ? null : parseLocalDate(savedDate);
  if (date == null) {
    return { date: today, month: yearMonthOf(today) };
  }
  const month = savedMonth == null ? null : parseYearMonth(savedMonth);
  return { date, month: month != null && sameYearMonth(month, yearMonthOf(date)) ? month : yearMonthOf(date) };
}
