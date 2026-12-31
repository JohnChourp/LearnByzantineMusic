import { type WeeklyToneResult, resolveTone } from './liturgical-tone';
import { type LocalDate, localDate, plusDays } from './local-date';
import { millisUntilNextDay } from './next-day';

/**
 * «Which tone now?» for the home card and the Anastasimatarion, ported from the native
 * `WeeklyToneAnnouncement` (ClickUp 1amndjntq97, rule from `869f5x24r`): today's tone, and from
 * [VESPERS_SECOND_OF_DAY] on, the tone that tonight's vespers begins when it is a different one.
 *
 * A tone begins at the vespers of the evening before, so after the vespers hour the app names
 * tomorrow's tone when tomorrow has one and it is not today's. Nothing is announced when tomorrow has
 * no tone (Lazarus Saturday, the Saturday before Pentecost). The tone comes from [resolveTone] only.
 */
export interface ToneAnnouncement {
  /** Today's date resolved by the cycle: its kind, and its tone (null in a week without one). */
  readonly today: WeeklyToneResult;
  /** Tomorrow, when tonight's vespers begins a tone that is not today's; otherwise null. */
  readonly fromVespers: WeeklyToneResult | null;
  /** Tonight's tone once announced, otherwise today's; null in Holy Week and the week of Pentecost. */
  readonly currentToneIndex: number | null;
}

/**
 * 12:00 local time, in seconds after midnight: the hour from which tonight's tone is announced. An
 * advance-notice hour chosen by the owner, not the time of the service; the only place it lives.
 */
export const VESPERS_SECOND_OF_DAY = 12 * 3600;

/**
 * The announcement at [secondOfDay] (seconds after local midnight, fractions allowed) of [date]. A value
 * outside one day is a bug in the caller, so it throws, as no `LocalDateTime` could carry it.
 */
export function toneAnnouncementAt(date: LocalDate, secondOfDay: number): ToneAnnouncement {
  if (!(secondOfDay >= 0 && secondOfDay < 24 * 3600)) {
    throw new RangeError(`${secondOfDay} is not a second of the day (0 … 86399.999…)`);
  }
  const today = resolveTone(date);
  let fromVespers: WeeklyToneResult | null = null;
  if (secondOfDay >= VESPERS_SECOND_OF_DAY) {
    const tomorrow = resolveTone(plusDays(date, 1));
    if (tomorrow.toneIndex != null && tomorrow.toneIndex !== today.toneIndex) {
      fromVespers = tomorrow;
    }
  }
  return { today, fromVespers, currentToneIndex: fromVespers?.toneIndex ?? today.toneIndex };
}

/** The announcement now, read from the device's clock and time zone at every call. */
export function toneAnnouncementNow(now: Date = new Date()): ToneAnnouncement {
  const date = localDate(now.getFullYear(), now.getMonth() + 1, now.getDate());
  const secondOfDay = now.getHours() * 3600 + now.getMinutes() * 60 + now.getSeconds() + now.getMilliseconds() / 1000;
  return toneAnnouncementAt(date, secondOfDay);
}

/**
 * Milliseconds from [now] until the announcement can next change, on the device's own clock: the vespers hour, then
 * midnight. A page left open waits this long and asks again (ClickUp 1amndjnx99e).
 */
export function millisUntilToneChange(now: Date): number {
  const vespers = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, VESPERS_SECOND_OF_DAY);
  const wait = vespers.getTime() - now.getTime();
  return wait > 0 ? wait : millisUntilNextDay(now);
}
