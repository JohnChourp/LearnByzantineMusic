import {
  type LocalDate,
  type YearMonth,
  compareDates,
  formatLocalDate,
  lengthOfMonth,
  parseLocalDate,
  yearMonthOf,
} from './local-date';

/**
 * The offline εορτολόγιο dataset (`calendar_celebrations_v1.json`), ported from the native
 * `CalendarCelebrationsRepository` (ClickUp 1amndjntq97).
 *
 * The parser is as lenient as the native one, which reads the asset with `org.json`: an unknown type
 * is a normal day, absent fields default, numbers and booleans may come as text, and a missing
 * `readings` section is empty. It refuses what the native one refuses, with the same messages. The
 * one policy rule is provenance: a source or URL field in the readings is an error.
 *
 * Values of the wrong JSON type beyond those the fixtures cover (a fractional number as a title, a
 * duplicate key) follow `org.json` only roughly; the dataset's build-time schema check rejects them.
 */
export type CalendarCelebrationType = 'public_holiday' | 'half_holiday' | 'religious_observance' | 'normal_day';

export type CalendarMonthCoverage = 'COMPLETE' | 'PARTIAL' | 'NONE';

export interface CalendarCelebration {
  readonly title: string;
  readonly type: CalendarCelebrationType;
  readonly isOfficialNonWorking: boolean;
  readonly isHalfDay: boolean;
  readonly description: string;
  readonly priority: number;
}

export interface CalendarReadingText {
  readonly id: string;
  readonly reference: string;
  readonly textAncient: string;
  readonly textModern: string;
}

export interface CalendarDayReadings {
  readonly apostle: readonly CalendarReadingText[];
  readonly gospel: readonly CalendarReadingText[];
}

/** What [parseCalendarDataset] returns; build a repository from dates with `CalendarRepository.of` instead. */
export interface ParsedCalendarDataset {
  /** Keyed by `formatLocalDate`, in date order. */
  readonly celebrationsByDate: ReadonlyMap<string, readonly CalendarCelebration[]>;
  readonly readingsByDate: ReadonlyMap<string, CalendarDayReadings>;
}

/** A dataset the native parser refuses with `IllegalArgumentException`; the message is the same. */
export class CalendarDatasetError extends Error {
  override readonly name = 'CalendarDatasetError';
}

/** Text that is not a JSON object, where `org.json` throws `JSONException`. */
export class CalendarDatasetJsonError extends Error {
  override readonly name = 'CalendarDatasetJsonError';
}

const TYPES: readonly CalendarCelebrationType[] = ['public_holiday', 'half_holiday', 'religious_observance', 'normal_day'];
const FORBIDDEN_READING_KEYS: readonly string[] = ['source', 'source_url', 'source_label', 'url', 'domain'];

const UNICODE_SPACE = /^[\p{Zs}\p{Zl}\p{Zp}]$/u;

export const DEFAULT_NORMAL_DAY_CELEBRATION: CalendarCelebration = {
  title: 'Δεν υπάρχει καταχωρημένη εορτή',
  type: 'normal_day',
  isOfficialNonWorking: false,
  isHalfDay: false,
  description: 'Δεν βρέθηκε ειδική αργία ή βασική θρησκευτική εορτή για αυτή την ημέρα.',
  priority: 1000,
};

/**
 * Answers per-day and per-month questions about a dataset. It is keyed internally by `formatLocalDate`,
 * so it is built only from dates: by the parser ([fromDataset]) or from date-keyed entries ([of]).
 */
export class CalendarRepository {
  private constructor(
    private readonly celebrationsByDate: ReadonlyMap<string, readonly CalendarCelebration[]>,
    private readonly readingsByDate: ReadonlyMap<string, CalendarDayReadings>,
  ) {}

  static fromDataset(dataset: ParsedCalendarDataset): CalendarRepository {
    return new CalendarRepository(dataset.celebrationsByDate, dataset.readingsByDate);
  }

  /** A repository of the given days, as the native tests build one by hand. */
  static of(
    celebrations: Iterable<readonly [LocalDate, readonly CalendarCelebration[]]>,
    readings: Iterable<readonly [LocalDate, CalendarDayReadings]> = [],
  ): CalendarRepository {
    const byDate = <T>(entries: Iterable<readonly [LocalDate, T]>) =>
      new Map([...entries].map(([date, value]) => [formatLocalDate(date), value] as const));
    return new CalendarRepository(byDate(celebrations), byDate(readings));
  }

  /** The day's entries by priority, or the one «no entry» celebration. */
  celebrations(date: LocalDate): CalendarCelebration[] {
    const entries = this.celebrationsByDate.get(formatLocalDate(date)) ?? [];
    return entries.length > 0 ? sortByPriority(entries) : [DEFAULT_NORMAL_DAY_CELEBRATION];
  }

  hasSpecialCelebration(date: LocalDate): boolean {
    return (this.celebrationsByDate.get(formatLocalDate(date)) ?? []).some((c) => c.type !== 'normal_day');
  }

  dayReadings(date: LocalDate): CalendarDayReadings {
    return this.readingsByDate.get(formatLocalDate(date)) ?? { apostle: [], gospel: [] };
  }

  /**
   * How much of [month] the dataset covers, counted from the dataset itself. Outside the filled range it
   * still holds the seeded immovable feasts, so a day with no entry there means "unknown".
   */
  monthCoverage(month: YearMonth): CalendarMonthCoverage {
    return coverage(month, this.celebrationsByDate);
  }

  /** Coverage of the daily readings, which are filled separately from the celebrations. */
  readingsCoverage(month: YearMonth): CalendarMonthCoverage {
    return coverage(month, this.readingsByDate);
  }

  /** True when an absent celebration may be reported as an ordinary day: the month is fully covered. */
  isOrdinaryDayKnown(date: LocalDate): boolean {
    return this.monthCoverage(yearMonthOf(date)) === 'COMPLETE';
  }

  readingById(date: LocalDate, readingId: string): CalendarReadingText | null {
    const day = this.dayReadings(date);
    return [...day.apostle, ...day.gospel].find((r) => r.id === readingId) ?? null;
  }
}

export function parseCalendarDataset(rawJson: string): ParsedCalendarDataset {
  let root: unknown;
  try {
    root = JSON.parse(rawJson);
  } catch (error) {
    throw new CalendarDatasetJsonError(error instanceof Error ? error.message : String(error));
  }
  if (!isObject(root)) {
    throw new CalendarDatasetJsonError('the dataset is not a JSON object');
  }
  return { celebrationsByDate: parseCelebrations(root), readingsByDate: parseReadings(root) };
}

type JsonObject = Record<string, unknown>;

function parseCelebrations(root: JsonObject): Map<string, readonly CalendarCelebration[]> {
  const days = optObject(root, 'days');
  if (days == null) {
    throw new CalendarDatasetError('Missing required field: days');
  }
  return sortedByDate(Object.entries(days).map(([key, value]) => {
    const date = parseDateKey(key);
    if (!Array.isArray(value)) {
      throw new CalendarDatasetError(`Day ${key} must contain a JSON array.`);
    }
    return [date, parseCelebrationEntries(value)] as const;
  }));
}

function parseReadings(root: JsonObject): Map<string, CalendarDayReadings> {
  const readings = optObject(root, 'readings');
  if (readings == null) {
    return new Map();
  }
  return sortedByDate(Object.entries(readings).map(([key, value]) => {
    const date = parseDateKey(key);
    if (!isObject(value)) {
      throw new CalendarDatasetError(`Readings for ${key} must be an object.`);
    }
    validateForbiddenReadingFields(value);
    const day: CalendarDayReadings = {
      apostle: parseReadingEntries(optArray(value, 'apostle')),
      gospel: parseReadingEntries(optArray(value, 'gospel')),
    };
    return [date, day] as const;
  }));
}

function parseCelebrationEntries(entries: readonly unknown[]): CalendarCelebration[] {
  const result = entries.map((entry, index): CalendarCelebration => {
    if (!isObject(entry)) {
      throw new CalendarDatasetError(`Entry at index ${index} is not a JSON object.`);
    }
    const title = kotlinTrim(optString(entry, 'title', ''));
    if (title === '') {
      throw new CalendarDatasetError(`Entry at index ${index} has empty title.`);
    }
    const wire = optString(entry, 'type', 'normal_day');
    return {
      title,
      type: TYPES.find((t) => t === wire) ?? 'normal_day',
      isOfficialNonWorking: optBoolean(entry, 'is_official_non_working', false),
      isHalfDay: optBoolean(entry, 'is_half_day', false),
      description: kotlinTrim(optString(entry, 'description', '')),
      priority: optInt(entry, 'priority', 100),
    };
  });
  if (result.length === 0) {
    throw new CalendarDatasetError('Day entries list cannot be empty.');
  }
  return sortByPriority(result);
}

function parseReadingEntries(entries: readonly unknown[] | null): CalendarReadingText[] {
  return (entries ?? []).map((entry, index) => {
    if (!isObject(entry)) {
      throw new CalendarDatasetError(`Reading entry at index ${index} is not a JSON object.`);
    }
    validateForbiddenReadingFields(entry);
    const reading: CalendarReadingText = {
      id: kotlinTrim(optString(entry, 'id', '')),
      reference: kotlinTrim(optString(entry, 'reference', '')),
      textAncient: kotlinTrim(optString(entry, 'text_ancient', '')),
      textModern: kotlinTrim(optString(entry, 'text_modern', '')),
    };
    if (Object.values(reading).some((field) => field === '')) {
      throw new CalendarDatasetError(`Reading entry at index ${index} is missing required fields.`);
    }
    return reading;
  });
}

function validateForbiddenReadingFields(value: JsonObject): void {
  const key = FORBIDDEN_READING_KEYS.find((k) => Object.hasOwn(value, k));
  if (key !== undefined) {
    throw new CalendarDatasetError(`Forbidden field '${key}' is not allowed in readings dataset.`);
  }
}

function parseDateKey(value: string): LocalDate {
  const date = parseLocalDate(value);
  if (date == null) {
    throw new CalendarDatasetError(`Invalid date key in celebrations dataset: ${value}`);
  }
  return date;
}

function sortedByDate<T>(entries: readonly (readonly [LocalDate, T])[]): Map<string, T> {
  return new Map([...entries].sort(([a], [b]) => compareDates(a, b)).map(([date, value]) => [formatLocalDate(date), value]));
}

/** Kotlin's `sortedBy`: stable, so entries of equal priority keep their order. */
function sortByPriority(entries: readonly CalendarCelebration[]): CalendarCelebration[] {
  return [...entries].sort((a, b) => a.priority - b.priority);
}

function coverage(month: YearMonth, byDate: ReadonlyMap<string, unknown>): CalendarMonthCoverage {
  const days = lengthOfMonth(month.year, month.month);
  let covered = 0;
  for (let day = 1; day <= days; day++) {
    if (byDate.has(formatLocalDate({ year: month.year, month: month.month, day }))) {
      covered++;
    }
  }
  return covered === 0 ? 'NONE' : covered >= days ? 'COMPLETE' : 'PARTIAL';
}

/** Kotlin's `String.trim()`: Unicode space separators, line and paragraph separators, and ASCII 9–13, 28–31. */
function kotlinTrim(value: string): string {
  const chars = [...value];
  let start = 0;
  let end = chars.length;
  while (start < end && isKotlinWhitespace(chars[start])) {
    start++;
  }
  while (end > start && isKotlinWhitespace(chars[end - 1])) {
    end--;
  }
  return chars.slice(start, end).join('');
}

function isKotlinWhitespace(char: string): boolean {
  const code = char.charCodeAt(0);
  return (code >= 9 && code <= 13) || (code >= 28 && code <= 31) || UNICODE_SPACE.test(char);
}

function isObject(value: unknown): value is JsonObject {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function optObject(source: JsonObject, key: string): JsonObject | null {
  const value = source[key];
  return isObject(value) ? value : null;
}

function optArray(source: JsonObject, key: string): readonly unknown[] | null {
  const value = source[key];
  return Array.isArray(value) ? value : null;
}

/** `org.json` `optString`: the fallback for an absent or null value, any other value as text. */
function optString(source: JsonObject, key: string, fallback: string): string {
  const value = source[key];
  if (value == null) {
    return fallback;
  }
  return typeof value === 'string' ? value : typeof value === 'object' ? JSON.stringify(value) : String(value);
}

/** `org.json` `optBoolean`: a boolean, or the text `true` / `false` in any case. */
function optBoolean(source: JsonObject, key: string, fallback: boolean): boolean {
  const value = source[key];
  if (typeof value === 'boolean') {
    return value;
  }
  if (typeof value === 'string') {
    const lower = value.toLowerCase();
    return lower === 'true' ? true : lower === 'false' ? false : fallback;
  }
  return fallback;
}

/** `org.json` `optInt`: a number or numeric text, truncated toward zero like Java's `intValue()`. */
function optInt(source: JsonObject, key: string, fallback: number): number {
  const value = source[key];
  const number = typeof value === 'number' ? value
    : typeof value === 'string' && /^-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?$/.test(value) ? Number(value)
      : Number.NaN;
  if (Number.isNaN(number)) {
    return fallback;
  }
  return Math.min(2 ** 31 - 1, Math.max(-(2 ** 31), Math.trunc(number)));
}
