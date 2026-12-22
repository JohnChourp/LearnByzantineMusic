import type { LocalDate, YearMonth } from '../logic/calendar/local-date';

/**
 * The calendar's dates as text, in the app's language (ClickUp 1amndjntq9d): the six `DateTimeFormatter` patterns of
 * the native `WeeklyModeCalendarActivity`, put together here part by part, because `Intl` orders a date by the
 * language's own habit (English: «June 28, 2026»).
 *
 * Beside a day a month's full name takes the form Greek gives it there: «Τρίτη, 9 Ιουνίου 2026» (ClickUp 1amndjnuyf7).
 * Its short name stays the one it has on its own, «7 Ιούν 2026», as on the native app: the `java.time` that app
 * carries writes `MMM` as `LLL`.
 */
export interface CalendarFormats {
  /** `LLLL yyyy`, capitalised: «Ιούνιος 2026». */
  monthYear(month: YearMonth): string;
  /** `LLL yyyy`, capitalised: «Δεκ 2026», the month row's title when the long one does not fit (ClickUp 1amndjnte66). */
  monthYearShort(month: YearMonth): string;
  /** `LLLL` of the twelve months, capitalised: «Ιανουάριος» … */
  readonly monthNames: readonly string[];
  /** `LLL` of the twelve months, capitalised: «Ιαν» … */
  readonly monthShortNames: readonly string[];
  /** `EEEE, d MMMM yyyy`, capitalised: «Κυριακή, 28 Ιουνίου 2026». */
  fullDate(date: LocalDate): string;
  /** `d MMM yyyy`: «28 Ιούν 2026». */
  shortDate(date: LocalDate): string;
  /** `d MMMM yyyy`: «28 Ιουνίου 2026». */
  longDate(date: LocalDate): string;
}

/**
 * The short names the Greek months have on their own, as the native picker shows them. `Intl` gives only the ones
 * they have beside a day, which lack the accent («Μαρ», «Ιουν»), and has no way to ask for these.
 */
const GREEK_SHORT_MONTHS: readonly string[] = [
  'Ιαν',
  'Φεβ',
  'Μάρ',
  'Απρ',
  'Μάι',
  'Ιούν',
  'Ιούλ',
  'Αύγ',
  'Σεπ',
  'Οκτ',
  'Νοέ',
  'Δεκ',
];

export function calendarFormats(language: string): CalendarFormats {
  const format = (options: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat(language, { ...options, timeZone: 'UTC' });
  const instant = (date: LocalDate) => Date.UTC(date.year, date.month - 1, date.day);
  const weekday = format({ weekday: 'long' });
  // Beside its year alone, `Intl` gives a month the name it has on its own; beside a day, and with nothing beside it,
  // Greek gets «Ιουνίου».
  const names = (options: Intl.DateTimeFormatOptions) => {
    const formatter = format(options);
    return Array.from({ length: 12 }, (_, month) => {
      const parts = formatter.formatToParts(Date.UTC(2000, month, 1));
      return capitalize(parts.find((part) => part.type === 'month')?.value ?? '');
    });
  };
  const monthNames = names({ month: 'long', year: 'numeric' });
  const monthNamesBesideDay = names({ month: 'long', day: 'numeric' });
  const monthShortNames = language === 'el' ? GREEK_SHORT_MONTHS : names({ month: 'short', year: 'numeric' });
  const longDate = (date: LocalDate) => `${date.day} ${monthNamesBesideDay[date.month - 1]} ${year(date.year)}`;

  return {
    monthYear: (date) => `${monthNames[date.month - 1]} ${year(date.year)}`,
    monthYearShort: (date) => `${monthShortNames[date.month - 1]} ${year(date.year)}`,
    monthNames,
    monthShortNames,
    fullDate: (date) => capitalize(`${weekday.format(instant(date))}, ${longDate(date)}`),
    shortDate: (date) => `${date.day} ${monthShortNames[date.month - 1]} ${year(date.year)}`,
    longDate,
  };
}

/** `yyyy`: at least four digits. */
function year(value: number): string {
  return String(value).padStart(4, '0');
}

/**
 * The native `capitalizeLabel`: the first letter in capitals. `toUpperCase` keeps the accent of a Greek capital
 * («ά» → «Ά»), where `toLocaleUpperCase` drops it («Α»). No month or day name starts with an accented letter, so
 * both give the same labels; which of the two Kotlin's `titlecase` follows on Android was not measured.
 */
function capitalize(value: string): string {
  const first = value === '' ? '' : String.fromCodePoint(value.codePointAt(0) ?? 0);
  return first.toUpperCase() + value.slice(first.length);
}
