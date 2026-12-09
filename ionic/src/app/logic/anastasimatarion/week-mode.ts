import { type WeeklyToneResult, resolveTone } from '../calendar/liturgical-tone';
import { type LocalDate, localDate } from '../calendar/local-date';
import { toneAnnouncementAt } from '../calendar/tone-announcement';
import { modeOfToneIndex } from '../music/mode';

import { MODE_ORDER } from './labels';

/**
 * The mode the Anastasimatarion opens on, and the badge that names it, ported from the native
 * `AnastasimatarionWeekMode.kt` (ClickUp 1amndjntq9d).
 *
 * It follows the tone cycle: the tone of the week in an ordinary week, the day's own tone in Bright Week, and null in
 * the weeks with no tone (Holy Week, the week of Pentecost), which keeps the page's fallback: the first mode, with no
 * badge. [currentMode] adds the time of day through the home card's announcement: from its vespers hour on, the page
 * opens on the tone tonight's vespers begins when that is another one. The badge says which of the three it is:
 * «Ήχος της εβδομάδας», «Ήχος της ημέρας» (Bright Week), «Από τον εσπερινό απόψε».
 *
 * A tone index becomes a mode key through `modeOfToneIndex`, the mode whose number is the index plus one; the 8 Ήχοι
 * page lists the modes by genus, where the same index names another mode.
 */

/** A mode key, and the badge template that names it (formatted with the mode's name). */
export interface CurrentMode {
  readonly modeKey: string;
  readonly badgeKey: string;
}

export const WEEK_MODE_BADGE = 'anastasimatarion_week_mode_template';
export const DAY_MODE_BADGE = 'anastasimatarion_day_mode_template';
export const VESPERS_MODE_BADGE = 'anastasimatarion_vespers_mode_template';

/** The mode of [date]'s tone, for a whole day; null in a week with no tone. */
export function weekModeKey(date: LocalDate): string | null {
  return modeKeyOf(resolveTone(date));
}

/** The mode key of a resolved tone; null in a week with no tone. The calendar's tone card opens it. */
export function modeKeyOf(tone: WeeklyToneResult): string | null {
  return tone.toneIndex == null ? null : modeOfToneIndex(tone.toneIndex).key;
}

/** The mode at [secondOfDay] (seconds after local midnight) of [date], and its badge; null with no tone. */
export function currentMode(date: LocalDate, secondOfDay: number): CurrentMode | null {
  const now = toneAnnouncementAt(date, secondOfDay);
  const fromVespers = now.fromVespers?.toneIndex;
  if (fromVespers != null) return { modeKey: modeOfToneIndex(fromVespers).key, badgeKey: VESPERS_MODE_BADGE };
  const today = now.today.toneIndex;
  if (today == null) return null;
  return {
    modeKey: modeOfToneIndex(today).key,
    badgeKey: now.today.kind === 'BRIGHT_WEEK_DAY' ? DAY_MODE_BADGE : WEEK_MODE_BADGE,
  };
}

/** [currentMode] now, from the device's clock and time zone at every call. */
export function currentModeNow(now: Date = new Date()): CurrentMode | null {
  const date = localDate(now.getFullYear(), now.getMonth() + 1, now.getDate());
  const second = now.getHours() * 3600 + now.getMinutes() * 60 + now.getSeconds() + now.getMilliseconds() / 1000;
  return currentMode(date, second);
}

/**
 * The mode the page opens on, before [currentMode]: the mode that was on screen before the page was made again, else
 * the mode the caller asked for (the calendar asks for the selected week's). Only one of the eight keys counts; null
 * keeps [currentMode].
 */
export function openingModeKey(
  savedModeKey: string | null | undefined,
  requestedModeKey: string | null | undefined,
): string | null {
  return [savedModeKey, requestedModeKey].find((key) => key != null && MODE_ORDER.includes(key)) ?? null;
}

/** True when the page shows a mode other than the one its badge names, so it must say which one is on screen. */
export function showsOtherMode(selectedModeKey: string, current: CurrentMode | null): boolean {
  return current !== null && current.modeKey !== selectedModeKey;
}
