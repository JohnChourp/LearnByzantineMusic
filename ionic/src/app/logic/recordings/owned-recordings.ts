import { optString } from './recording-files';
import { keptName } from './recording-names';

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

/**
 * One stored entry, or null when it lacks what the native store requires (as `toOwnedRecordingEntry`). Its name and
 * paths are read as the index keeps them ([keptName]), so the list follows a folder by its path.
 */
export function entryOf(raw: unknown): OwnedRecordingEntry | null {
  if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const item = raw as Record<string, unknown>;
  const rootUri = optString(item['rootUri']);
  const entry: OwnedRecordingEntry = {
    rootUri,
    uri: optString(item['uri']),
    name: keptName(optString(item['name']), rootUri),
    mimeType: optString(item['mimeType']).trim() === '' ? null : optString(item['mimeType']),
    parentUri: optString(item['parentUri']),
    relativePath: keptName(optString(item['relativePath']), rootUri),
    parentRelativePath: keptName(optString(item['parentRelativePath']), rootUri),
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

/** `remove`: the list without [uri]. */
export function removeEntry(entries: readonly OwnedRecordingEntry[], uri: string): OwnedRecordingEntry[] {
  return entries.filter((entry) => entry.uri !== uri);
}

/** Where a tracked recording is after a rename or a move. */
export interface MovedRecording {
  uri: string;
  name: string;
  mimeType: string | null;
  parentUri: string;
  relativePath: string;
  updatedTs: number;
}

/**
 * `updateIfTracked`: the entry of [sourceUri], if the list has one, takes the recording's new place; one already at
 * the new uri gives way to it. A recording the list does not track leaves the list as it is.
 */
export function updateIfTracked(
  entries: readonly OwnedRecordingEntry[],
  sourceUri: string,
  moved: MovedRecording,
): OwnedRecordingEntry[] {
  const current = entries.find((entry) => entry.uri === sourceUri);
  if (current === undefined) return [...entries];
  const slash = moved.relativePath.lastIndexOf('/');
  const parentRelativePath = slash < 0 ? '' : moved.relativePath.slice(0, slash);
  const replacement: OwnedRecordingEntry = {
    ...current,
    uri: moved.uri,
    name: moved.name,
    mimeType: moved.mimeType,
    parentUri: moved.parentUri,
    relativePath: moved.relativePath,
    parentRelativePath: parentRelativePath.trim() === '' ? '/' : `/${parentRelativePath}`,
    updatedTs: moved.updatedTs,
  };
  const others = entries.filter((entry) => entry.uri !== sourceUri && entry.uri !== replacement.uri);
  return newestFirst([replacement, ...others]).slice(0, MAX_OWNED_ENTRIES);
}

function isUnder(entry: OwnedRecordingEntry, rootUri: string, folderPath: string): boolean {
  return entry.rootUri === rootUri && entry.relativePath.startsWith(`${folderPath}/`);
}

/** The list without the recordings of the folder [folderPath] of [rootUri], at any depth: the folder is gone. */
export function removeUnderFolder(
  entries: readonly OwnedRecordingEntry[],
  rootUri: string,
  folderPath: string,
): OwnedRecordingEntry[] {
  return entries.filter((entry) => !isUnder(entry, rootUri, folderPath));
}

/** Where a recording is in the index after its folder was renamed or moved. */
export interface IndexedPlace {
  uri: string;
  parentUri: string;
  updatedTs: number;
}

/**
 * The recordings of the folder [oldPath] after the folder became [newPath] (a rename or a move): each one takes the
 * place the index now has at its new path. One the index does not have (the scan failed) is left as it was. The
 * native app left them all at their old place, so their uris no longer opened anything (review of PR 3).
 */
export function relinkUnderFolder(
  entries: readonly OwnedRecordingEntry[],
  rootUri: string,
  oldPath: string,
  newPath: string,
  placeOf: (relativePath: string) => IndexedPlace | undefined,
): OwnedRecordingEntry[] {
  let list = [...entries];
  for (const entry of entries) {
    if (!isUnder(entry, rootUri, oldPath)) continue;
    const rest = entry.relativePath.slice(oldPath.length + 1);
    const relativePath = newPath === '' ? rest : `${newPath}/${rest}`;
    const place = placeOf(relativePath);
    if (place === undefined) continue;
    list = updateIfTracked(list, entry.uri, {
      uri: place.uri,
      name: entry.name,
      mimeType: entry.mimeType,
      parentUri: place.parentUri,
      relativePath,
      updatedTs: place.updatedTs,
    });
  }
  return list;
}
