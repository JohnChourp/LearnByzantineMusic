import { compareDates, formatLocalDate, parseLocalDate } from '../calendar/local-date';
import { isJsonObject, optArray, optInt, optString, parseOrgJson } from '../json/org-json';
import { kotlinTrim } from '../text/kotlin-text';

import { EMPTY_PRACTICE_LOG, type PracticeDay, type PracticeLog } from './practice-log';

/**
 * [PracticeLog] ↔ the JSON stored on the device, ported from the native `PracticeLogCodec` (ClickUp
 * 1amndjntq97):
 *
 *     {"schemaVersion":1,"days":[{"date":"2026-09-25","sessions":1,"minutes":5}, …]}
 *
 * Oldest day first, keys in this order, as Android's `org.json` writes them: the «Δεδομένα μάθησης» file
 * carries this text and imports it only in the exact form [encodePracticeLog] writes, so the text must
 * match the native app's byte for byte. Add fields, never rename one.
 *
 * Reading never throws. What it cannot read it skips (a bad date, a negative count); text that is not a
 * JSON object reads as an empty log. The same day twice is added up.
 */
export const PRACTICE_LOG_SCHEMA_VERSION = 1;

export function encodePracticeLog(log: PracticeLog): string {
  const days = [...log.days]
    .flatMap(([key, day]) => {
      const date = parseLocalDate(key);
      return date == null ? [] : [{ date, day }];
    })
    .sort((a, b) => compareDates(a.date, b.date))
    .map(({ date, day }) => ({ date: formatLocalDate(date), sessions: day.sessions, minutes: day.minutes }));
  return JSON.stringify({ schemaVersion: PRACTICE_LOG_SCHEMA_VERSION, days });
}

export function decodePracticeLog(text: string | null | undefined): PracticeLog {
  if (text == null || kotlinTrim(text) === '') {
    return EMPTY_PRACTICE_LOG;
  }
  let root: unknown;
  try {
    root = parseOrgJson(text);
  } catch {
    return EMPTY_PRACTICE_LOG;
  }
  const entries = isJsonObject(root) ? optArray(root, 'days') : null;
  if (entries == null) {
    return EMPTY_PRACTICE_LOG;
  }
  const days = new Map<string, PracticeDay>();
  for (const entry of entries) {
    if (!isJsonObject(entry)) {
      continue;
    }
    const date = parseLocalDate(optString(entry, 'date', ''));
    const sessions = optInt(entry, 'sessions', -1);
    const minutes = optInt(entry, 'minutes', -1);
    if (date == null || sessions < 0 || minutes < 0) {
      continue;
    }
    const key = formatLocalDate(date);
    const before = days.get(key);
    days.set(
      key,
      before == null
        ? { sessions, minutes }
        : { sessions: (before.sessions + sessions) | 0, minutes: (before.minutes + minutes) | 0 },
    ); // Kotlin's Int sum
  }
  return { days };
}
