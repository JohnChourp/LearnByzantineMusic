import { optString } from './recording-files';

/**
 * The «πρόσφατες» list, ported from the native `OwnedRecordingsStore` (ClickUp 1amndjntq9a): the recordings this app
 * saved into the user's folder, stored as a JSON array under `owned_recordings` in `lbm_device`. The keys of an
 * entry are a stored format and are never renamed; the native app wrote them, and its data moved over in 05.
 */
export interface OwnedRecordingEntry {
  rootUri: string;
  uri: string;
  name: string;
  mimeType: string | null;
  parentUri: string;
  relativePath: string;
  parentRelativePath: string;
  createdTs: number;
  updatedTs: number;
}

export const OWNED_RECORDINGS_KEY = 'owned_recordings';
export const MAX_OWNED_ENTRIES = 300;
export const RECENT_LIMIT = 10;

/** `optLong`: a number, or a numeric string, truncated; anything else 0. */
function wholeNumber(value: unknown): number {
  const parsed = typeof value === 'number' ? value : typeof value === 'string' ? Number(value) : NaN;
  return Number.isFinite(parsed) ? Math.trunc(parsed) : 0;
}

/** One stored entry, or null when it lacks what the native store requires (as `toOwnedRecordingEntry`). */
export function entryOf(raw: unknown): OwnedRecordingEntry | null {
  if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const item = raw as Record<string, unknown>;
  const entry: OwnedRecordingEntry = {
    rootUri: optString(item['rootUri']),
    uri: optString(item['uri']),
    name: optString(item['name']),
    mimeType: optString(item['mimeType']).trim() === '' ? null : optString(item['mimeType']),
    parentUri: optString(item['parentUri']),
    relativePath: optString(item['relativePath']),
    parentRelativePath: optString(item['parentRelativePath']),
    createdTs: wholeNumber(item['createdTs']),
    updatedTs: wholeNumber(item['updatedTs']),
  };
  const required = [entry.rootUri, entry.uri, entry.name, entry.parentUri, entry.relativePath];
  return required.some((value) => value.trim() === '') ? null : entry;
}

/** The stored list; unreadable JSON is an empty list, and unusable entries are skipped, as natively. */
export function decodeOwnedRecordings(raw: string | null | undefined): OwnedRecordingEntry[] {
  if (raw === null || raw === undefined) return [];
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return [];
  }
  if (!Array.isArray(parsed)) return [];
  return parsed.map(entryOf).filter((entry): entry is OwnedRecordingEntry => entry !== null);
}

/** As the native `saveEntries`; a null mimeType is left out, as `org.json`'s `put` leaves it out. */
export function encodeOwnedRecordings(entries: readonly OwnedRecordingEntry[]): string {
  return JSON.stringify(
    entries.map((entry) => ({
      rootUri: entry.rootUri,
      uri: entry.uri,
      name: entry.name,
      ...(entry.mimeType === null ? {} : { mimeType: entry.mimeType }),
      parentUri: entry.parentUri,
      relativePath: entry.relativePath,
      parentRelativePath: entry.parentRelativePath,
      createdTs: entry.createdTs,
      updatedTs: entry.updatedTs,
    })),
  );
}

function newestFirst(entries: OwnedRecordingEntry[]): OwnedRecordingEntry[] {
  // Stable, as Kotlin's sortedByDescending: equal times keep their order.
  return entries.sort((a, b) => b.createdTs - a.createdTs);
}

/** `register`: [entry] replaces one with the same uri, then newest first, at most [MAX_OWNED_ENTRIES]. */
export function registerEntry(
  entries: readonly OwnedRecordingEntry[],
  entry: OwnedRecordingEntry,
): OwnedRecordingEntry[] {
  const others = entries.filter((existing) => existing.uri !== entry.uri);
  return newestFirst([entry, ...others]).slice(0, MAX_OWNED_ENTRIES);
}

/** `observeRecent`: the newest [limit] entries saved into the folder [rootUri]. */
export function recentEntries(
  entries: readonly OwnedRecordingEntry[],
  rootUri: string,
  limit: number = RECENT_LIMIT,
): OwnedRecordingEntry[] {
  return newestFirst(entries.filter((entry) => entry.rootUri === rootUri)).slice(0, Math.max(1, limit));
}
