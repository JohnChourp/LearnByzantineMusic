import { type Mode, MODES, modeOfToneIndex } from '../music/mode';

import { type LocalDate, compareDates, dayOfWeek, daysBetween, floorMod, plusDays } from './local-date';
import { paschaDate } from './pascha';

/**
 * The tone (ήχος) of any date, ported from the native `LiturgicalToneCycle` (ClickUp 1amndjntq97): what
 * the calendar shows and what the Anastasimatarion opens on. The cycle restarts every year from that
 * year's Pascha (offsets in days):
 *
 *     −7 … −1    Palm Sunday and Holy Week       no tone
 *      0 … +6    Bright Week                     a tone per DAY: Α΄ Β΄ Γ΄ Δ΄ Πλ.Α΄ Πλ.Β΄ Πλ.Δ΄ (Βαρύς skipped)
 *     +7         Thomas Sunday                   Α΄, the anchor of the weekly cycle
 *     +49 … +55  Pentecost and its week          no tone; the week still counts
 *     otherwise                                  one tone per Sunday–Saturday week from Thomas Sunday
 *
 * The native comment holds the full table and its history (ClickUp `869f5x26r`).
 */
export type LiturgicalToneKind = 'WEEKLY' | 'BRIGHT_WEEK_DAY' | 'HOLY_WEEK' | 'PENTECOST_WEEK';

export interface WeeklyToneResult {
  readonly selectedDate: LocalDate;
  readonly weekStart: LocalDate;
  readonly weekEnd: LocalDate;
  readonly kind: LiturgicalToneKind;
  /**
   * 0 = Α΄ … 7 = Πλ. Δ΄: the tone of the week, or the day's own tone in Bright Week. Null when [kind]
   * has no tone; never index a list of modes without checking.
   */
  readonly toneIndex: number | null;
  /** The mode of [toneIndex] (the native result carries its name's string resource); null with it. */
  readonly mode: Mode | null;
}

/** Pascha Sunday … Bright Saturday. Βαρύς (6) is skipped, so Saturday is Πλ. Δ΄ (7). */
const BRIGHT_WEEK_DAY_TONES: readonly number[] = [0, 1, 2, 3, 4, 5, 7];

export function resolveTone(date: LocalDate): WeeklyToneResult {
  const weekStart = startOfWeekSunday(date);
  // Every period that breaks the weekly cycle lies between late March and early July, so the Pascha of
  // the date's own year is the only one that can own it.
  const daysFromPascha = daysBetween(paschaDate(date.year), date);
  const kind: LiturgicalToneKind =
    daysFromPascha >= -7 && daysFromPascha <= -1
      ? 'HOLY_WEEK'
      : daysFromPascha >= 0 && daysFromPascha <= 6
        ? 'BRIGHT_WEEK_DAY'
        : daysFromPascha >= 49 && daysFromPascha <= 55
          ? 'PENTECOST_WEEK'
          : 'WEEKLY';
  const toneIndex =
    kind === 'WEEKLY'
      ? floorMod(Math.trunc(daysBetween(cycleStartForDate(date), weekStart) / 7), MODES.length)
      : kind === 'BRIGHT_WEEK_DAY'
        ? BRIGHT_WEEK_DAY_TONES[daysFromPascha]
        : null;
  return {
    selectedDate: date,
    weekStart,
    weekEnd: plusDays(weekStart, 6),
    kind,
    toneIndex,
    mode: toneIndex == null ? null : modeOfToneIndex(toneIndex),
  };
}

/** Thomas Sunday of the cycle [date] belongs to: this year's, or last year's before it. */
export function cycleStartForDate(date: LocalDate): LocalDate {
  const thisYear = cycleStartForYear(date.year);
  return compareDates(startOfWeekSunday(date), thisYear) >= 0 ? thisYear : cycleStartForYear(date.year - 1);
}

/** Thomas Sunday (Pascha + 7) of [year]: Α΄, the first week of that year's cycle. */
export function cycleStartForYear(year: number): LocalDate {
  return plusDays(paschaDate(year), 7);
}

export function startOfWeekSunday(date: LocalDate): LocalDate {
  return plusDays(date, -(dayOfWeek(date) % 7));
}
