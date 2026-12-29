/**
 * Recording file names, ported from the native `RecordingDocumentOps` and `RecordingFiles.baseNameFor`
 * (ClickUp 1amndjntq9a). A recording is named `recording_yyyyMMdd_HHmmss` in the phone's time zone, and
 * the manager reads its creation time back from that name.
 */
export interface ParsedFileName {
  readonly baseName: string;
  /** Null when the name has no extension: no dot, a leading dot only, or a trailing one. */
  readonly extension: string | null;
}

export function parseFileName(fullName: string): ParsedFileName {
  const dot = fullName.lastIndexOf('.');
  return dot <= 0 || dot >= fullName.length - 1
    ? { baseName: fullName, extension: null }
    : { baseName: fullName.substring(0, dot), extension: fullName.substring(dot + 1) };
}

/** A name the user typed, as a file name: trimmed, and a `/` cannot make a folder. */
export function sanitizeName(rawName: string): string {
  return rawName.trim().replace(/\//g, '_');
}

/**
 * [name], a name or a path in the folder at [uri], in the form the app keeps it (ClickUp 1amndjnuzj0). An address is
 * never put through this.
 *
 * The iPhone's folder, a `file:` address, hands back the names it makes with an accent apart from its letter (NFD),
 * where a keyboard types one character (NFC): the same on screen, another text to a comparison. They are composed.
 * Android's folder hands a name back as it was given, and can hold two that differ only in this: they stay as listed.
 */
export function keptName(name: string, uri: string): string {
  return uri.startsWith('file:') ? name.normalize('NFC') : name;
}

/** A date and time of day with no zone, as `java.time.LocalDateTime` holds one. */
export interface LocalDateTimeParts {
  readonly year: number;
  readonly month: number;
  readonly day: number;
  readonly hour: number;
  readonly minute: number;
  readonly second: number;
}

const RECORDING_NAME = /^recording_(\d{4})(\d{2})(\d{2})_(\d{2})(\d{2})(\d{2})\.[^.]+$/;

function isLeap(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

function monthLength(year: number, month: number): number {
  return month === 2 ? (isLeap(year) ? 29 : 28) : [4, 6, 9, 11].includes(month) ? 30 : 31;
}

/**
 * The time a `recording_yyyyMMdd_HHmmss.<ext>` name carries, or null for any other name. It is read as
 * `java.time` reads it by default (`ResolverStyle.SMART`): a day past the end of its month is the month's
 * last day, `24:00:00` is midnight of the next day, and any other field out of range is no time at all.
 */
export function recordingNameTime(fileName: string): LocalDateTimeParts | null {
  const match = RECORDING_NAME.exec(fileName);
  if (!match) {
    return null;
  }
  const [year, month, day, hour, minute, second] = match.slice(1).map(Number);
  if (year < 1 || month < 1 || month > 12 || day < 1 || day > 31 || minute > 59 || second > 59) {
    return null;
  }
  const clampedDay = Math.min(day, monthLength(year, month));
  if (hour === 24 && minute === 0 && second === 0) {
    return nextDay({ year, month, day: clampedDay, hour: 0, minute: 0, second: 0 });
  }
  return hour > 23 ? null : { year, month, day: clampedDay, hour, minute, second };
}

function nextDay(parts: LocalDateTimeParts): LocalDateTimeParts {
  if (parts.day < monthLength(parts.year, parts.month)) {
    return { ...parts, day: parts.day + 1 };
  }
  return parts.month < 12
    ? { ...parts, month: parts.month + 1, day: 1 }
    : { ...parts, year: parts.year + 1, month: 1, day: 1 };
}

/** The epoch milliseconds of [parts] in the phone's time zone. */
export function localMillis(parts: LocalDateTimeParts): number {
  const date = new Date(2000, 0, 1, 0, 0, 0, 0);
  date.setFullYear(parts.year, parts.month - 1, parts.day);
  date.setHours(parts.hour, parts.minute, parts.second, 0);
  return date.getTime();
}

/** The epoch milliseconds of [parts] in UTC. */
export function utcMillis(parts: LocalDateTimeParts): number {
  const date = new Date(0);
  date.setUTCFullYear(parts.year, parts.month - 1, parts.day);
  date.setUTCHours(parts.hour, parts.minute, parts.second, 0);
  return date.getTime();
}

/** The creation time a recording's name carries, in the phone's zone; null for any other name. */
export function creationTimeOfName(fileName: string): number | null {
  const parts = recordingNameTime(fileName);
  return parts === null ? null : localMillis(parts);
}

function pad(value: number, width: number): string {
  return String(value).padStart(width, '0');
}

/** `recording_yyyyMMdd_HHmmss` for [parts]. */
export function formatRecordingBaseName(parts: LocalDateTimeParts): string {
  return (
    `recording_${pad(parts.year, 4)}${pad(parts.month, 2)}${pad(parts.day, 2)}` +
    `_${pad(parts.hour, 2)}${pad(parts.minute, 2)}${pad(parts.second, 2)}`
  );
}

export function localPartsOf(millis: number): LocalDateTimeParts {
  const date = new Date(millis);
  return {
    year: date.getFullYear(),
    month: date.getMonth() + 1,
    day: date.getDate(),
    hour: date.getHours(),
    minute: date.getMinutes(),
    second: date.getSeconds(),
  };
}

export function utcPartsOf(millis: number): LocalDateTimeParts {
  const date = new Date(millis);
  return {
    year: date.getUTCFullYear(),
    month: date.getUTCMonth() + 1,
    day: date.getUTCDate(),
    hour: date.getUTCHours(),
    minute: date.getUTCMinutes(),
    second: date.getUTCSeconds(),
  };
}

/** The name a recording made at [millis] gets, in the phone's zone. */
export function baseNameFor(millis: number): string {
  return formatRecordingBaseName(localPartsOf(millis));
}
