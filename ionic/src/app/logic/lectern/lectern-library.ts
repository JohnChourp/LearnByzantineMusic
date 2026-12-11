/** One PDF in the lectern's library: this phone's access to it, and where the reader left it. */
export interface LibraryEntry {
  readonly uri: string;
  readonly title: string;
  readonly lastPageIndex: number;
  readonly openedAtEpochMs: number;
}

/**
 * The lectern's library: the user's own PDFs, the last opened first. Ported from the native `LecternLibrary.kt` with
 * its stored form (ClickUp 1amndjntq9e, PR 3), so the list of the native app is read as it is.
 */
export type LecternLibrary = readonly LibraryEntry[];

/**
 * Far below Android's 128 lasting grants of an app, past which it silently drops the oldest: that could be the
 * recordings' or the notes' folder.
 */
export const MAX_LIBRARY_ENTRIES = 100;

const SCHEMA_VERSION = 1;
const MAX_INT = 2_147_483_647;

/** `full`: nothing was added. `not_kept`: its provider gives no lasting access. Both PDFs open this time only. */
export type Added = 'added' | 'already_there' | 'full' | 'not_kept';

/**
 * Adds [uri] at the top. [keep] takes the phone's lasting access to it, only for a PDF that the library will hold; for
 * one already here too, unlike natively: its access may be lost, or on the iPhone still follow a file that this one
 * replaced.
 */
export async function addToLibrary(
  library: LecternLibrary,
  pdf: { uri: string; title: string },
  nowEpochMs: number,
  keep: (uri: string) => Promise<boolean>,
): Promise<{ library: LecternLibrary; outcome: Added }> {
  const { uri, title } = pdf;
  if (library.some((entry) => entry.uri === uri)) {
    await keep(uri);
    return { library: openedInLibrary(library, uri, nowEpochMs), outcome: 'already_there' };
  }
  if (library.length >= MAX_LIBRARY_ENTRIES) return { library, outcome: 'full' };
  if (!(await keep(uri))) return { library, outcome: 'not_kept' };
  return { library: [{ uri, title, lastPageIndex: 0, openedAtEpochMs: nowEpochMs }, ...library], outcome: 'added' };
}

/** [uri] opened now: first in the list. */
export function openedInLibrary(library: LecternLibrary, uri: string, nowEpochMs: number): LecternLibrary {
  const found = library.find((entry) => entry.uri === uri);
  if (!found) return library;
  return [{ ...found, openedAtEpochMs: nowEpochMs }, ...library.filter((entry) => entry !== found)];
}

/** The page the reader reopens [uri] on. */
export function withLastPage(library: LecternLibrary, uri: string, pageIndex: number): LecternLibrary {
  return library.map((entry) => (entry.uri === uri ? { ...entry, lastPageIndex: Math.max(pageIndex, 0) } : entry));
}

export function encodeLibrary(library: LecternLibrary): string {
  const entries = library.map(({ uri, title, lastPageIndex, openedAtEpochMs }) => ({
    uri,
    title,
    lastPageIndex,
    openedAt: openedAtEpochMs,
  }));
  return JSON.stringify({ schemaVersion: SCHEMA_VERSION, entries });
}

/** The stored library; what cannot be read is left out, never guessed. A damaged entry costs that entry only. */
export function decodeLibrary(stored: string | null): LecternLibrary {
  const root = record(parse(stored));
  if (root?.['schemaVersion'] !== SCHEMA_VERSION || !Array.isArray(root['entries'])) return [];
  const entries = new Map<string, LibraryEntry>();
  for (const item of root['entries']) {
    const entry = entryOf(record(item));
    if (entry && !entries.has(entry.uri)) entries.set(entry.uri, entry);
  }
  return [...entries.values()].slice(0, MAX_LIBRARY_ENTRIES);
}

function entryOf(item: Record<string, unknown> | null): LibraryEntry | null {
  const uri = item?.['uri'];
  const title = item?.['title'];
  if (typeof uri !== 'string' || uri.trim() === '' || typeof title !== 'string') return null;
  const page = item?.['lastPageIndex'];
  const openedAt = item?.['openedAt'];
  const isPage = typeof page === 'number' && Number.isInteger(page) && page >= 0 && page <= MAX_INT;
  return {
    uri,
    title,
    lastPageIndex: isPage ? page : 0,
    openedAtEpochMs: typeof openedAt === 'number' ? Math.trunc(openedAt) : 0,
  };
}

function parse(stored: string | null): unknown {
  if (stored === null) return null;
  try {
    return JSON.parse(stored);
  } catch {
    return null;
  }
}

function record(value: unknown): Record<string, unknown> | null {
  return typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : null;
}
