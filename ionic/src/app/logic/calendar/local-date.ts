/**
 * The small part of `java.time` the calendar needs (ClickUp 1amndjntq97): a date with no time zone, its
 * month, ISO text in and out, and day arithmetic, on the proleptic Gregorian calendar as `LocalDate`
 * has it. JavaScript's `Date` is not used, so no time zone or daylight-saving change can move a day.
 *
 * Parsing follows `LocalDate.parse` / `YearMonth.parse` exactly, including the year's sign rule:
 * four digits unsigned, more only with `+`, a `-` for years before 0000. Formatting follows their
 * `toString`, where a `LocalDate` past 9999 gets a `+` and a `YearMonth` does not.
 */
export interface LocalDate {
  readonly year: number;
  readonly month: number;
  readonly day: number;
}

export interface YearMonth {
  readonly year: number;
  readonly month: number;
}

const MAX_YEAR = 999_999_999;
const DAYS_0000_TO_1970 = 719_528;
const DAYS_PER_CYCLE = 146_097;

const YEAR = String.raw`(?:([+-])(\d{4,10})|(\d{4}))`;
const DATE_TEXT = new RegExp(String.raw`^${YEAR}-(\d{2})-(\d{2})$`);
const MONTH_TEXT = new RegExp(String.raw`^${YEAR}-(\d{2})$`);

export function isLeapYear(year: number): boolean {
  return (year & 3) === 0 && (year % 100 !== 0 || year % 400 === 0);
}

export function lengthOfMonth(year: number, month: number): number {
  return month === 2 ? (isLeapYear(year) ? 29 : 28) : [4, 6, 9, 11].includes(month) ? 30 : 31;
}

export function lengthOfYear(year: number): number {
  return isLeapYear(year) ? 366 : 365;
}

/** A date the code builds itself: an impossible one is a bug, so it throws. */
export function localDate(year: number, month: number, day: number): LocalDate {
  if (!isValidDate(year, month, day)) {
    throw new RangeError(`${year}-${month}-${day} is not a date`);
  }
  return { year, month, day };
}

/** `LocalDate.parse`: the date, or null where Java throws `DateTimeParseException`. */
export function parseLocalDate(text: string): LocalDate | null {
  const match = DATE_TEXT.exec(text);
  const year = match && parsedYear(match);
  if (match == null || year == null) {
    return null;
  }
  const month = Number(match[4]);
  const day = Number(match[5]);
  return isValidDate(year, month, day) ? { year, month, day } : null;
}

/** `YearMonth.parse`: the month, or null where Java throws. */
export function parseYearMonth(text: string): YearMonth | null {
  const match = MONTH_TEXT.exec(text);
  const year = match && parsedYear(match);
  if (match == null || year == null) {
    return null;
  }
  const month = Number(match[4]);
  return month >= 1 && month <= 12 ? { year, month } : null;
}

/** `LocalDate.toString()`. */
export function formatLocalDate(date: LocalDate): string {
  return `${formatYear(date.year, true)}-${pad2(date.month)}-${pad2(date.day)}`;
}

/** `YearMonth.toString()`. */
export function formatYearMonth(month: YearMonth): string {
  return `${formatYear(month.year, false)}-${pad2(month.month)}`;
}

export function yearMonthOf(date: LocalDate): YearMonth {
  return { year: date.year, month: date.month };
}

export function sameYearMonth(a: YearMonth, b: YearMonth): boolean {
  return a.year === b.year && a.month === b.month;
}

/** `LocalDate.toEpochDay()`: days since 1970-01-01. */
export function toEpochDay(date: LocalDate): number {
  const { year: y, month: m } = date;
  let total = 365 * y;
  total += y >= 0 ? div(y + 3, 4) - div(y + 99, 100) + div(y + 399, 400) : -(div(y, -4) - div(y, -100) + div(y, -400));
  total += div(367 * m - 362, 12) + date.day - 1;
  if (m > 2) {
    total -= isLeapYear(y) ? 1 : 2;
  }
  return total - DAYS_0000_TO_1970;
}

/** `LocalDate.ofEpochDay`. */
export function fromEpochDay(epochDay: number): LocalDate {
  let zeroDay = epochDay + DAYS_0000_TO_1970 - 60;
  let adjust = 0;
  if (zeroDay < 0) {
    const adjustCycles = div(zeroDay + 1, DAYS_PER_CYCLE) - 1;
    adjust = adjustCycles * 400;
    zeroDay += -adjustCycles * DAYS_PER_CYCLE;
  }
  let yearEst = div(400 * zeroDay + 591, DAYS_PER_CYCLE);
  const startOf = (y: number): number => 365 * y + div(y, 4) - div(y, 100) + div(y, 400);
  let doyEst = zeroDay - startOf(yearEst);
  if (doyEst < 0) {
    yearEst--;
    doyEst = zeroDay - startOf(yearEst);
  }
  const marchMonth0 = div(doyEst * 5 + 2, 153);
  return {
    year: yearEst + adjust + div(marchMonth0, 10),
    month: ((marchMonth0 + 2) % 12) + 1,
    day: doyEst - div(marchMonth0 * 306 + 5, 10) + 1,
  };
}

export function plusDays(date: LocalDate, days: number): LocalDate {
  return days === 0 ? date : fromEpochDay(toEpochDay(date) + days);
}

/** Days from [from] to [to], negative when [to] is earlier (`ChronoUnit.DAYS.between`). */
export function daysBetween(from: LocalDate, to: LocalDate): number {
  return toEpochDay(to) - toEpochDay(from);
}

/** ISO day of the week: 1 = Monday … 7 = Sunday (`DayOfWeek.getValue()`). */
export function dayOfWeek(date: LocalDate): number {
  return floorMod(toEpochDay(date) + 3, 7) + 1;
}

export function compareDates(a: LocalDate, b: LocalDate): number {
  return a.year - b.year || a.month - b.month || a.day - b.day;
}

export function floorMod(value: number, divisor: number): number {
  return ((value % divisor) + divisor) % divisor;
}

function isValidDate(year: number, month: number, day: number): boolean {
  return (
    Number.isInteger(year) &&
    Math.abs(year) <= MAX_YEAR &&
    Number.isInteger(month) &&
    month >= 1 &&
    month <= 12 &&
    Number.isInteger(day) &&
    day >= 1 &&
    day <= lengthOfMonth(year, month)
  );
}

/** The year of a match, or null where Java's strict sign rule or range refuses it. */
function parsedYear(match: RegExpExecArray): number | null {
  const [, sign, signedDigits, plainDigits] = match;
  if (plainDigits !== undefined) {
    return Number(plainDigits);
  }
  const value = Number(signedDigits);
  if (value > MAX_YEAR || (sign === '+' && signedDigits.length <= 4) || (sign === '-' && value === 0)) {
    return null;
  }
  return sign === '-' ? -value : value;
}

function formatYear(year: number, plusPastFourDigits: boolean): string {
  const abs = Math.abs(year);
  if (abs < 1000) {
    return (year < 0 ? '-' : '') + String(abs).padStart(4, '0');
  }
  return (plusPastFourDigits && year > 9999 ? '+' : '') + String(year);
}

function pad2(value: number): string {
  return String(value).padStart(2, '0');
}

/** Java's integer division, which truncates toward zero. */
function div(a: number, b: number): number {
  return Math.trunc(a / b);
}
