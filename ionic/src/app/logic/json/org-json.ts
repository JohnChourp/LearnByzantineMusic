/**
 * The lenient reads of `org.json` that the Kotlin code relies on, over a value from [parseOrgJson]
 * (ClickUp 1amndjntq97). Where Android's `org.json` and the JVM's `org.json:json` (which writes the
 * fixtures) differ, this follows Android, the library the app runs on: a leading byte-order mark is
 * skipped, text numbers are read with Java's `Double.parseDouble`, and of a key given twice the last
 * value wins. Integers past 32 bits and non-standard JSON (single quotes, comments) are still read
 * differently; no stored value uses them.
 */
export type JsonObject = Record<string, unknown>;

export function isJsonObject(value: unknown): value is JsonObject {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function optObject(source: JsonObject, key: string): JsonObject | null {
  const value = source[key];
  return isJsonObject(value) ? value : null;
}

export function optArray(source: JsonObject, key: string): readonly unknown[] | null {
  const value = source[key];
  return Array.isArray(value) ? value : null;
}

/** `org.json` `optString`: the fallback for an absent or null value, any other value as text. */
export function optString(source: JsonObject, key: string, fallback: string): string {
  const value = source[key];
  if (value == null) {
    return fallback;
  }
  return typeof value === 'string' ? value : typeof value === 'object' ? JSON.stringify(value) : String(value);
}

/** `org.json` `optBoolean`: a boolean, or the text `true` / `false` in any case. */
export function optBoolean(source: JsonObject, key: string, fallback: boolean): boolean {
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

/**
 * `org.json` `optInt` as Android has it: a number cast to `int` (truncated, saturating), or text read by
 * Java's `Double.parseDouble` and cast the same way, so `" 3"`, `"+5"`, `".5"` and `"5d"` count and
 * `"NaN"` is 0. Anything else is [fallback].
 */
export function optInt(source: JsonObject, key: string, fallback: number): number {
  const value = source[key];
  const number = typeof value === 'number' ? value : typeof value === 'string' ? javaParseDouble(value) : null;
  if (number == null) {
    return fallback;
  }
  return Number.isNaN(number) ? 0 : Math.min(2 ** 31 - 1, Math.max(-(2 ** 31), Math.trunc(number)));
}

/** `new JSONObject(text)` on Android: one leading byte-order mark is skipped, then the text is parsed. */
export function parseOrgJson(text: string): unknown {
  return JSON.parse(text.startsWith('\uFEFF') ? text.slice(1) : text);
}

const JAVA_DECIMAL = /^([+-]?)(?:(NaN)|(Infinity)|((?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?)[fFdD]?)$/;
const JAVA_HEX = /^([+-]?)0[xX]([0-9a-fA-F]*)(?:\.([0-9a-fA-F]*))?[pP]([+-]?\d+)[fFdD]?$/;

/** Java's `Double.parseDouble`: the value of [text], or null where Java throws `NumberFormatException`. */
export function javaParseDouble(text: string): number | null {
  const trimmed = javaTrim(text);
  const decimal = JAVA_DECIMAL.exec(trimmed);
  if (decimal != null) {
    const sign = decimal[1] === '-' ? -1 : 1;
    return decimal[2] != null ? Number.NaN : decimal[3] != null ? sign * Infinity : sign * Number(decimal[4]);
  }
  const hex = JAVA_HEX.exec(trimmed);
  if (hex != null && (hex[2] + (hex[3] ?? '')).length > 0) {
    const digits = hex[2] + (hex[3] ?? '');
    const mantissa = digits.split('').reduce((total, digit) => total * 16 + parseInt(digit, 16), 0);
    return (hex[1] === '-' ? -1 : 1) * mantissa * 2 ** (Number(hex[4]) - 4 * (hex[3] ?? '').length);
  }
  return null;
}

/** Java's `String.trim()`: every character up to U+0020 off both ends. */
function javaTrim(text: string): string {
  let start = 0;
  let end = text.length;
  while (start < end && text.charCodeAt(start) <= 0x20) {
    start++;
  }
  while (end > start && text.charCodeAt(end - 1) <= 0x20) {
    end--;
  }
  return text.slice(start, end);
}
