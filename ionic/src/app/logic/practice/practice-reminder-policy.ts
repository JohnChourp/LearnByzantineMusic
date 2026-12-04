/**
 * The daily practice reminder's rules, ported from the native `PracticeReminderPolicy` (ClickUp
 * 1amndjntq97). The reminder is opt-in and local, and fires only on a day with no completed session yet.
 *
 * The native `nextReminderAt` (the next moment at a local time, across daylight-saving changes) is not
 * ported here: it schedules Android's WorkManager, and the Ionic app's scheduling comes with the
 * notifications plugin, together with the screen that turns the reminder on.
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
