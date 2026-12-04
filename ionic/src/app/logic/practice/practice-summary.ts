import { type LocalDate, formatLocalDate, parseLocalDate, plusDays, toEpochDay } from '../calendar/local-date';

import { type PracticeLog, practisedDays } from './practice-log';

/**
 * The streak, the weekly chart and the summary of practice, ported from the native `PracticeStreak`,
 * `PracticeWeek` and `PracticeSummary` (ClickUp 1amndjntq97). Days are calendar dates (ISO text), never
 * 24-hour spans, so a daylight-saving change cannot break or double a streak.
 */

/** Days in a row ending today, or ending yesterday while today has no completed session yet. */
export function currentStreak(practised: ReadonlySet<string>, today: LocalDate): number {
  let day = practised.has(formatLocalDate(today)) ? today : plusDays(today, -1);
  let count = 0;
  while (practised.has(formatLocalDate(day))) {
    count++;
    day = plusDays(day, -1);
  }
  return count;
}

export function practisedToday(practised: ReadonlySet<string>, today: LocalDate): boolean {
  return practised.has(formatLocalDate(today));
}

/** The longest run of consecutive days there has ever been. */
export function bestStreak(practised: ReadonlySet<string>): number {
  const days = [...practised]
    .flatMap((key) => {
      const date = parseLocalDate(key);
      return date == null ? [] : [toEpochDay(date)];
    })
    .sort((a, b) => a - b);
  let best = 0;
  let run = 0;
  let previous: number | null = null;
  for (const day of days) {
    run = previous !== null && previous + 1 === day ? run + 1 : 1;
    best = Math.max(best, run);
    previous = day;
  }
  return best;
}

/** One bar of the weekly chart in «Ιστορικό εξάσκησης». */
export interface PracticeDayBar {
  readonly date: LocalDate;
  readonly minutes: number;
  readonly sessions: number;
}

export const PRACTICE_WEEK_DAYS = 7;

/** The last seven days ending today, oldest first, so today is always the last bar. */
export function weekBars(log: PracticeLog, today: LocalDate): PracticeDayBar[] {
  return Array.from({ length: PRACTICE_WEEK_DAYS }, (_, i) => {
    const date = plusDays(today, i - (PRACTICE_WEEK_DAYS - 1));
    const day = log.days.get(formatLocalDate(date));
    return { date, minutes: day?.minutes ?? 0, sessions: day?.sessions ?? 0 };
  });
}

export function weekTotalMinutes(bars: readonly PracticeDayBar[]): number {
  return bars.reduce((total, bar) => total + bar.minutes, 0);
}

export function weekDaysPractised(bars: readonly PracticeDayBar[]): number {
  return bars.filter((bar) => bar.sessions > 0).length;
}

/** What the home card and «Ιστορικό εξάσκησης» show about practice, for one day. */
export interface PracticeSummary {
  readonly streak: number;
  readonly practisedToday: boolean;
  readonly bestStreak: number;
  readonly week: readonly PracticeDayBar[];
}

export function practiceSummary(log: PracticeLog, today: LocalDate): PracticeSummary {
  const days = practisedDays(log);
  return {
    streak: currentStreak(days, today),
    practisedToday: practisedToday(days, today),
    bestStreak: bestStreak(days),
    week: weekBars(log, today),
  };
}
