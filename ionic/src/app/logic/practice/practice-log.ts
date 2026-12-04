import { type LocalDate, formatLocalDate, localDate } from '../calendar/local-date';

/**
 * The app's one record of practice, ported from the native `PracticeLog` (ClickUp 1amndjntq97): for each
 * calendar day, how many practice sessions were completed and the minutes they took. A day is the date on
 * the device's clock when the session was completed, never a UTC day or a 24-hour slice.
 *
 * Immutable: [recordPractice] returns a new log. Days are keyed by their ISO text (`formatLocalDate`).
 */
export interface PracticeDay {
  readonly sessions: number;
  readonly minutes: number;
}

export interface PracticeLog {
  readonly days: ReadonlyMap<string, PracticeDay>;
}

/** A session left open for an hour counts this much at most, so one forgotten screen cannot swamp the chart. */
export const MAX_SESSION_MINUTES = 30;

export const EMPTY_PRACTICE_LOG: PracticeLog = { days: new Map() };

/** The days with at least one completed session, as ISO text. */
export function practisedDays(log: PracticeLog): ReadonlySet<string> {
  return new Set([...log.days].filter(([, day]) => day.sessions > 0).map(([key]) => key));
}

/** One more completed session on [date], of [minutes] minutes. */
export function recordPractice(log: PracticeLog, date: LocalDate, minutes: number): PracticeLog {
  const key = formatLocalDate(date);
  const before = log.days.get(key) ?? { sessions: 0, minutes: 0 };
  const days = new Map(log.days);
  // Kotlin adds Ints: past 2147483647 a count wraps to negative, and the port wraps the same way.
  days.set(key, {
    sessions: (before.sessions + 1) | 0,
    minutes: (before.minutes + clamp(minutes, 0, MAX_SESSION_MINUTES)) | 0,
  });
  return { days };
}

/**
 * Whole minutes a session took, rounded up and at least 1: a completed session is never «0 λεπτά».
 * [elapsedMillis] may be negative (a clock set back); it counts as no time.
 */
export function sessionMinutes(elapsedMillis: number): number {
  const seconds = Math.floor(elapsedMillis / 1000);
  return clamp(Math.trunc((Math.max(seconds, 0) + 59) / 60), 1, MAX_SESSION_MINUTES);
}

/**
 * The native `PracticeCalendar.complete`: [log] with one more session that started at [startedAtMillis]
 * and ends at [nowMillis], counted for [today], the device's date at [nowMillis] ([localDateAt]).
 */
export function completeSession(
  log: PracticeLog,
  today: LocalDate,
  startedAtMillis: number,
  nowMillis: number,
): PracticeLog {
  return recordPractice(log, today, sessionMinutes(nowMillis - startedAtMillis));
}

/**
 * The calendar date at [epochMillis] in [timeZone] (an IANA name), or in the device's own zone when it is
 * absent: `LocalDate.now(clock)`. Read at every call, so after a flight the new zone applies from then on.
 */
export function localDateAt(epochMillis: number, timeZone?: string): LocalDate {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    era: 'short',
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
  }).formatToParts(new Date(epochMillis));
  const part = (type: Intl.DateTimeFormatPartTypes): number =>
    Number(parts.find((p) => p.type === type)?.value.replace(/\D/g, ''));
  const era = parts.find((p) => p.type === 'era')?.value;
  const year = part('year');
  return localDate(era === 'BC' || era === 'B' ? 1 - year : year, part('month'), part('day'));
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}
