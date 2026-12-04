/**
 * The lenient reads of `org.json` that the Kotlin code relies on, over a value from `JSON.parse`
 * (ClickUp 1amndjntq97). Android's `org.json` and the JVM's `org.json:json` (which writes the fixtures)
 * agree on everything here; they differ on duplicate keys, integers past 32 bits and non-standard JSON,
 * which no fixture uses.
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

/** `org.json` `optInt`: a number or numeric text, truncated toward zero like Java's `intValue()`. */
export function optInt(source: JsonObject, key: string, fallback: number): number {
  const value = source[key];
  const number = typeof value === 'number' ? value
    : typeof value === 'string' && /^-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?$/.test(value) ? Number(value)
      : Number.NaN;
  if (Number.isNaN(number)) {
    return fallback;
  }
  return Math.min(2 ** 31 - 1, Math.max(-(2 ** 31), Math.trunc(number)));
}
