import { type JsonObject, isJsonObject, optArray, optObject, optString, parseOrgJson } from '../json/org-json';
import { kotlinTrim } from '../text/kotlin-text';

/**
 * The written schema of `calendar_celebrations_v1.json` and the validator that enforces it, ported from the native
 * test source `CalendarDatasetSchema` (ClickUp 1amndjntq9d): a broken dataset fails the build, not the user.
 *
 * It lives with the tests, as natively: the app's own parser (`parseCalendarDataset`) stays lenient, so a user
 * with a slightly odd dataset still gets a calendar. Strict here, forgiving there.
 *
 * The `_vN` of the file name is part of the contract: a new required field, a removed, renamed or retyped field, a
 * narrower set of values, or a value that means something else, each needs a new `_vN` and a new file. The file's
 * own `version` mirrors it.
 *
 * ```
 * {
 *   "version":       string,  required, the _vN of the file name
 *   "country_scope": string,  required, not blank
 *   "language":      string,  required, not blank
 *   "days": {                 required
 *     "<YYYY-MM-DD>": [       at least one entry
 *       { "title": string (not blank), "type": one of TYPES, "is_official_non_working": boolean,
 *         "is_half_day": boolean, "description": string, "priority": int }
 *     ]
 *   },
 *   "readings": {             optional
 *     "<YYYY-MM-DD>": { "apostle": [ Reading ], "gospel": [ Reading ] }     each optional
 *   }
 * }
 * Reading = { "id": "<date>-<section>-…", unique in the file, "reference", "text_ancient", "text_modern" }, none blank
 * ```
 *
 * No provenance anywhere: no object carries a key of [FORBIDDEN_KEYS], and the file holds no `http(s)://`.
 *
 * One difference from the native validator: JavaScript reads `1.0` as the integer 1, so a `priority` written with
 * a decimal point passes here and fails there. The native test still runs on the same file.
 */
export const ASSET_NAME = 'calendar_celebrations_v1.json';

/** The `_vN` of [ASSET_NAME], which the file's own `version` must match. */
export const VERSION_FROM_FILENAME = /_v(\d+)\.json$/.exec(ASSET_NAME)![1];

export const TYPES = ['public_holiday', 'half_holiday', 'religious_observance', 'normal_day'];

/** Provenance fields, allowed on no object of the file. */
export const FORBIDDEN_KEYS = ['source', 'source_url', 'source_label', 'url', 'domain'];

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const URL = /https?:\/\//;

type FieldType = 'string' | 'boolean' | 'int';

const DAY_FIELDS: readonly (readonly [string, FieldType])[] = [
  ['title', 'string'],
  ['type', 'string'],
  ['is_official_non_working', 'boolean'],
  ['is_half_day', 'boolean'],
  ['description', 'string'],
  ['priority', 'int'],
];

const READING_FIELDS = ['id', 'reference', 'text_ancient', 'text_modern'];

const isBlank = (text: string) => kotlinTrim(text).length === 0;

/** Every problem found, not only the first: a broken dataset usually repeats its mistake. */
export function validateCalendarDataset(rawJson: string): string[] {
  let root: unknown;
  try {
    root = parseOrgJson(rawJson);
  } catch (error) {
    return [`the file is not a JSON object: ${(error as Error).message}`];
  }
  if (!isJsonObject(root)) {
    return ['the file is not a JSON object: its top value is not an object'];
  }
  const problems: string[] = [];

  const version = optString(root, 'version', '');
  if (isBlank(version)) {
    problems.push('missing required field: version');
  } else if (version !== VERSION_FROM_FILENAME) {
    problems.push(
      `version is "${version}" but the file name says v${VERSION_FROM_FILENAME} ` +
        '— one of the two was hand-edited, so neither can be trusted',
    );
  }
  for (const field of ['country_scope', 'language']) {
    if (isBlank(optString(root, field, ''))) problems.push(`missing required field: ${field}`);
  }

  const days = optObject(root, 'days');
  if (days === null) {
    problems.push('missing required field: days');
  } else {
    for (const dateKey of Object.keys(days)) {
      if (!ISO_DATE.test(dateKey)) problems.push(`days: "${dateKey}" is not a YYYY-MM-DD date`);
      const entries = optArray(days, dateKey);
      if (entries === null) {
        problems.push(`days[${dateKey}] is not an array`);
      } else if (entries.length === 0) {
        problems.push(`days[${dateKey}] is empty — a listed day must carry at least one entry`);
      } else {
        validateDayEntries(dateKey, entries, problems);
      }
    }
  }

  const readings = optObject(root, 'readings');
  if (readings !== null) {
    const seenIds = new Set<string>();
    for (const dateKey of Object.keys(readings)) {
      if (!ISO_DATE.test(dateKey)) problems.push(`readings: "${dateKey}" is not a YYYY-MM-DD date`);
      if (days !== null && !Object.hasOwn(days, dateKey)) {
        problems.push(`readings[${dateKey}] has no matching entry in days`);
      }
      const day = optObject(readings, dateKey);
      if (day === null) {
        problems.push(`readings[${dateKey}] is not an object`);
        continue;
      }
      checkForbidden(`readings[${dateKey}]`, day, problems);
      for (const section of ['apostle', 'gospel']) {
        const entries = optArray(day, section);
        if (entries !== null) validateReadingEntries(dateKey, section, entries, seenIds, problems);
      }
    }
  }

  if (URL.test(rawJson)) {
    problems.push('the dataset contains a URL — no provenance may ship inside an app asset');
  }
  return problems;
}

function validateDayEntries(dateKey: string, entries: readonly unknown[], problems: string[]): void {
  entries.forEach((entry, index) => {
    const where = `days[${dateKey}][${index}]`;
    if (!isJsonObject(entry)) {
      problems.push(`${where} is not an object`);
      return;
    }
    checkForbidden(where, entry, problems);
    for (const [field, type] of DAY_FIELDS) {
      if (!Object.hasOwn(entry, field)) {
        problems.push(`${where} is missing required field: ${field}`);
      } else if (!isOfType(entry[field], type)) {
        problems.push(`${where}.${field} should be ${type} but is ${kotlinClassName(entry[field])}`);
      }
    }
    if (isBlank(optString(entry, 'title', ''))) problems.push(`${where}.title is blank`);
    const type = optString(entry, 'type', '');
    if (type.length > 0 && !TYPES.includes(type)) {
      // The app's parser reads this as a normal day: right for a user, wrong for a build, where a typo would
      // quietly demote a feast.
      problems.push(`${where}.type is "${type}", not one of [${TYPES.join(', ')}]`);
    }
  });
}

function validateReadingEntries(
  dateKey: string,
  section: string,
  entries: readonly unknown[],
  seenIds: Set<string>,
  problems: string[],
): void {
  entries.forEach((entry, index) => {
    const where = `readings[${dateKey}].${section}[${index}]`;
    if (!isJsonObject(entry)) {
      problems.push(`${where} is not an object`);
      return;
    }
    checkForbidden(where, entry, problems);
    for (const field of READING_FIELDS) {
      if (isBlank(optString(entry, field, ''))) problems.push(`${where} is missing or blank: ${field}`);
    }
    const id = optString(entry, 'id', '');
    if (isBlank(id)) return;
    if (seenIds.has(id)) problems.push(`${where}.id "${id}" is not unique — ids address a single reading`);
    seenIds.add(id);
    const expectedPrefix = `${dateKey}-${section}-`;
    if (!id.startsWith(expectedPrefix)) problems.push(`${where}.id "${id}" should start with "${expectedPrefix}"`);
  });
}

function checkForbidden(where: string, object: JsonObject, problems: string[]): void {
  for (const key of FORBIDDEN_KEYS) {
    if (Object.hasOwn(object, key)) problems.push(`${where} carries forbidden provenance field "${key}"`);
  }
}

function isOfType(value: unknown, type: FieldType): boolean {
  if (type === 'int') return typeof value === 'number' && Number.isInteger(value) && Math.abs(value) < 2 ** 31;
  return typeof value === type;
}

/** The class `org.json` gives a value, as the native message names it. */
function kotlinClassName(value: unknown): string {
  if (value === null) return 'Null';
  if (Array.isArray(value)) return 'JSONArray';
  switch (typeof value) {
    case 'string':
      return 'String';
    case 'boolean':
      return 'Boolean';
    case 'number':
      return Number.isInteger(value) ? (Math.abs(value) < 2 ** 31 ? 'Int' : 'Long') : 'Double';
    default:
      return 'JSONObject';
  }
}
