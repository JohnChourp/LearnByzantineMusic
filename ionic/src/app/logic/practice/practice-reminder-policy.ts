import { type LocalDate, localDate } from '../calendar/local-date';

import { type PracticeLog, practisedDays } from './practice-log';
import { currentStreak, practisedToday } from './practice-summary';

/**
 * The daily practice reminder's rules, ported from the native `PracticeReminderPolicy` (ClickUp
 * 1amndjntq97). The reminder is opt-in and local, and fires only on a day with no completed session yet.
 *
 * The native app decides at the reminder's time, in Android's WorkManager. Here the notifications are set ahead
 * ([reminderPlan], ClickUp 1amndjntq9c): one a day, and each says what the native one would say then, if nothing
 * else is practised before it. The app sets them again whenever that can change.
 */
export interface ReminderTime {
  readonly hour: number;
  readonly minute: number;
}

/** The time offered when the reminder is first switched on. */
export const DEFAULT_REMINDER_TIME: ReminderTime = { hour: 19, minute: 0 };

/** Notify only when the reminder is on and today has no completed practice yet. */
export function shouldNotifyPractice(enabled: boolean, practisedToday: boolean): boolean {
  return enabled && !practisedToday;
}

/** The minutes of a day: a stored time of day is a minute in [0, MINUTES_PER_DAY). */
export const MINUTES_PER_DAY = 24 * 60;

/** How many days of reminders are set ahead. Past them, the reminders stop until the app is opened again. */
export const REMINDER_DAYS = 30;

/** The stored minute after local midnight, or the default when it is missing or out of range, as the native one. */
export function reminderTimeOf(stored: number | null): ReminderTime {
  if (stored === null || !Number.isInteger(stored) || stored < 0 || stored >= MINUTES_PER_DAY) {
    return DEFAULT_REMINDER_TIME;
  }
  return { hour: Math.trunc(stored / 60), minute: stored % 60 };
}

/**
 * The next moment at [time] after [now], in the device's time zone: today if it is still ahead, else tomorrow. As
 * the native `nextReminderAt`: a time that the clocks skip moves later by the gap, and a time that happens twice
 * fires at its first occurrence. JavaScript's `Date` resolves local times that way.
 */
export function nextReminderAt(now: Date, time: ReminderTime): Date {
  const today = atTime(now, 0, time);
  return today > now ? today : atTime(now, 1, time);
}

/** One reminder set ahead: when, and the streak its text names. */
export interface PlannedReminder {
  readonly at: Date;
  readonly streak: number;
}

/**
 * The reminders of the next [days] days from [now], at [time]. A day already practised has none. Each carries the
 * streak the native app would read at that time: with no session before it, the run that ends the day before.
 */
export function reminderPlan(log: PracticeLog, now: Date, time: ReminderTime, days = REMINDER_DAYS): PlannedReminder[] {
  const practised = practisedDays(log);
  const first = nextReminderAt(now, time);
  const plan: PlannedReminder[] = [];
  for (let i = 0; i < days; i++) {
    const at = atTime(first, i, time);
    const day = localDateOf(at);
    if (shouldNotifyPractice(true, practisedToday(practised, day))) {
      plan.push({ at, streak: currentStreak(practised, day) });
    }
  }
  return plan;
}

/** [time] on the day [plusDays] after [date]'s, both in the device's time zone. */
function atTime(date: Date, plusDays: number, time: ReminderTime): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + plusDays, time.hour, time.minute);
}

function localDateOf(date: Date): LocalDate {
  return localDate(date.getFullYear(), date.getMonth() + 1, date.getDate());
}
