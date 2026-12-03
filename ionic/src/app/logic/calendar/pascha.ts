import { type LocalDate, localDate, plusDays } from './local-date';

/**
 * Orthodox Pascha of [year] on the Gregorian calendar, ported from the native
 * `OrthodoxPaschaCalculator` (ClickUp 1amndjntq97): Meeus's Julian algorithm, then the Julian →
 * Gregorian shift of that century. Years before 1583 have no Gregorian date and throw.
 */
export function paschaDate(year: number): LocalDate {
  if (!Number.isInteger(year) || year < 1583) {
    throw new RangeError('Year must be >= 1583');
  }
  const a = year % 4;
  const b = year % 7;
  const c = year % 19;
  const d = (19 * c + 15) % 30;
  const e = (2 * a + 4 * b - d + 34) % 7;
  const julian = localDate(year, Math.trunc((d + e + 114) / 31), ((d + e + 114) % 31) + 1);
  return plusDays(julian, Math.trunc(year / 100) - Math.trunc(year / 400) - 2);
}
