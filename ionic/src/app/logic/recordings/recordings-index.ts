import { normalizeSearchText } from '../search/search-normalizer';

import { checkMove, type ManagerEntryType } from './move-guards';
import { supportsFileName } from './recording-format';
import { composedName, creationTimeOfName, parseFileName, sanitizeName } from './recording-names';

/**
 * The manager's index (ClickUp 1amndjntq9a, PR 3), from the native `RecordingsIndexer`, `RecordingIndexDao` and
 * `RecordingsManagerViewModel`. The rows go into the `recordings_index` table of `app-databases.ts`, the Room v1
 * schema column for column, so the rows moved from the native app in 05 read the same as the ones written here.
 */

/** A document of the folder as the native scan lists it (`RecordingFiles.scan`). */
export interface ScannedEntry {
  uri: string;
  parentUri: string;
  relativePath: string;
  name: string;
  isDirectory: boolean;
  mimeType: string | null;
  lastModified: number;
}

/** A row of `recordings_index`, under its column names. */
export interface IndexRow {
  docUri: string;
  rootUri: string;
  parentUri: string;
  relativePath: string;
  name: string;
  nameNormalized: string;
  isDirectory: number;
  isAudio: number;
  mimeType: string | null;
  createdTs: number;
  updatedTs: number;
  fileExtension: string | null;
}

/**
 * The rows of a scan, as `RecordingsIndexer.reindex` builds them: folders and the audio files the app knows,
 * nothing else; a file's creation time from its `recording_yyyyMMdd_HHmmss` name, else its last change.
 *
 * Names and paths are kept composed ([composedName]), and are searched and sorted by the app's one search rule, so
 * accents and case never hide a name (ClickUp 1amndjnuzj0; the native index only lower-cased it). When two paths
 * differ only in how their accents are stored, which Android allows, one stays as listed: the table takes a path once.
 */
export function indexRowsOf(rootUri: string, entries: readonly ScannedEntry[]): IndexRow[] {
  const rows: IndexRow[] = [];
  const paths = new Set(entries.map((entry) => entry.relativePath));
  for (const entry of entries) {
    const isAudio = !entry.isDirectory && supportsFileName(entry.name);
    if (!entry.isDirectory && !isAudio) continue;
    const updatedTs = entry.lastModified;
    const composedPath = composedName(entry.relativePath);
    const relativePath = paths.has(composedPath) ? entry.relativePath : composedPath;
    paths.add(relativePath);
    rows.push({
      docUri: entry.uri,
      rootUri,
      parentUri: entry.parentUri,
      relativePath,
      name: composedName(entry.name),
      nameNormalized: normalizeSearchText(entry.name),
      isDirectory: entry.isDirectory ? 1 : 0,
      isAudio: isAudio ? 1 : 0,
      mimeType: entry.mimeType,
      createdTs: entry.isDirectory ? updatedTs : (creationTimeOfName(entry.name) ?? updatedTs),
      updatedTs,
      fileExtension: entry.isDirectory ? null : extensionOf(entry.name),
    });
  }
  return rows;
}

/** `substringAfterLast('.', "")`, lower-cased: empty for a name with no dot. */
function extensionOf(name: string): string {
  const dot = name.lastIndexOf('.');
  return dot < 0 ? '' : name.slice(dot + 1).toLowerCase();
}

export type ManagerSort = 'NAME' | 'CREATED' | 'UPDATED';
export type ManagerFilter = 'ALL' | 'FOLDERS' | 'AUDIO';

export const MANAGER_SORTS: readonly { value: ManagerSort; key: string }[] = [
  { value: 'NAME', key: 'recordings_sort_option_name' },
  { value: 'CREATED', key: 'recordings_sort_option_created' },
  { value: 'UPDATED', key: 'recordings_sort_option_updated' },
];

export const MANAGER_FILTERS: readonly { value: ManagerFilter; key: string }[] = [
  { value: 'ALL', key: 'recordings_filter_all' },
  { value: 'FOLDERS', key: 'recordings_filter_folders' },
  { value: 'AUDIO', key: 'recordings_filter_audio' },
];

/**
 * `toSearchPattern`: every name for a blank search, else the names that contain it. `%`, `_` and the backslash are
 * escaped (with `ESCAPE` in the query), so they match only themselves; the native pattern let them match any text.
 */
export function searchPattern(query: string): string {
  const normalized = normalizeSearchText(query);
  return normalized === '' ? '%' : `%${normalized.replace(/[\\%_]/g, (char) => `\\${char}`)}%`;
}

const ORDER_BY: Record<ManagerSort, string> = {
  NAME: 'isDirectory DESC, nameNormalized COLLATE NOCASE ASC, relativePath COLLATE NOCASE ASC',
  CREATED: 'isDirectory DESC, createdTs DESC, nameNormalized COLLATE NOCASE ASC',
  UPDATED: 'isDirectory DESC, updatedTs DESC, nameNormalized COLLATE NOCASE ASC',
};

const TYPE_FILTER: Record<ManagerFilter, number> = { ALL: 0, FOLDERS: 1, AUDIO: 2 };

export interface SqlQuery {
  statement: string;
  values: (string | number)[];
}

export interface FolderPageRequest {
  rootUri: string;
  parentUri: string;
  search: string;
  sort: ManagerSort;
  filter: ManagerFilter;
  limit: number;
  offset: number;
}

/** One page of a folder, as the DAO's `managerBy{Name,Created,Updated}` with Paging3's limit and offset. */
export function folderPageQuery(request: FolderPageRequest): SqlQuery {
  const filter = TYPE_FILTER[request.filter];
  return {
    statement:
      "SELECT * FROM recordings_index WHERE rootUri = ? AND parentUri = ? AND nameNormalized LIKE ? ESCAPE '\\' " +
      'AND (? = 0 OR (? = 1 AND isDirectory = 1) OR (? = 2 AND isAudio = 1)) ' +
      `ORDER BY ${ORDER_BY[request.sort]} LIMIT ? OFFSET ?`,
    values: [
      request.rootUri,
      request.parentUri,
      searchPattern(request.search),
      filter,
      filter,
      filter,
      request.limit,
      request.offset,
    ],
  };
}

/** `findMoveTargets`: every folder of the index, by path. */
export function moveTargetsQuery(rootUri: string): SqlQuery {
  return {
    statement:
      'SELECT docUri, relativePath, name FROM recordings_index WHERE rootUri = ? AND isDirectory = 1 ' +
      'ORDER BY relativePath COLLATE NOCASE ASC',
    values: [rootUri],
  };
}

/** `findDirectoryByRelativePath`: the folder at [relativePath], for the way up. */
export function folderByPathQuery(rootUri: string, relativePath: string): SqlQuery {
  return {
    statement: 'SELECT docUri FROM recordings_index WHERE rootUri = ? AND isDirectory = 1 AND relativePath = ? LIMIT 1',
    values: [rootUri, relativePath],
  };
}

/** The relative path of every recording of [rootUri]. */
export function audioPathsQuery(rootUri: string): SqlQuery {
  return {
    statement: 'SELECT relativePath FROM recordings_index WHERE rootUri = ? AND isAudio = 1',
    values: [rootUri],
  };
}

/** A folder or a recording, as the index lists it. */
export interface IndexedItem {
  readonly uri: string;
  readonly name: string;
  readonly relativePath: string;
  readonly isDirectory: boolean;
  readonly mimeType: string | null;
  /** Its last change, in milliseconds; 0 when the folder does not say. */
  readonly updatedTs: number;
}

/**
 * Every folder and recording of [rootUri] in the order the scan saw them, which is the order the folder lists them
 * in: a scan writes all its rows anew, one after another.
 */
export function itemsQuery(rootUri: string): SqlQuery {
  return {
    statement:
      'SELECT docUri, relativePath, name, isDirectory, mimeType, updatedTs FROM recordings_index ' +
      'WHERE rootUri = ? ORDER BY rowid',
    values: [rootUri],
  };
}

/** The recordings below the folder at [folderPath], at any depth, for the list of own recordings to follow it. */
export function audioUnderPathQuery(rootUri: string, folderPath: string): SqlQuery {
  const prefix = `${folderPath}/`;
  return {
    statement:
      'SELECT docUri, parentUri, relativePath, updatedTs FROM recordings_index ' +
      'WHERE rootUri = ? AND isAudio = 1 AND substr(relativePath, 1, ?) = ?',
    values: [rootUri, prefix.length, prefix],
  };
}

export interface ManagerListItem {
  type: ManagerEntryType;
  name: string;
  uri: string;
  parentUri: string;
  mimeType: string | null;
  relativePath: string;
  createdTs: number;
  updatedTs: number;
}

/** A row as the list shows it; SQLite hands booleans back as numbers. */
export function itemOfRow(row: IndexRow): ManagerListItem {
  return {
    type: Number(row.isDirectory) === 1 ? 'FOLDER' : 'AUDIO_FILE',
    name: row.name,
    uri: row.docUri,
    parentUri: row.parentUri,
    mimeType: row.mimeType ?? null,
    relativePath: row.relativePath,
    createdTs: Number(row.createdTs),
    updatedTs: Number(row.updatedTs),
  };
}

export interface MoveTargetFolder {
  uri: string;
  relativePath: string;
  displayPath: string;
}

/** `/` for the root, else `/` and the path, as the native `toDisplayPath`. */
export function displayPath(relativePath: string): string {
  return relativePath.trim() === '' ? '/' : `/${relativePath}`;
}

/** The root first, then every folder of the index (`observeMoveTargets`), in the order of the manager's own list. */
export function moveTargetsOf(
  rootDocUri: string,
  rows: readonly { docUri: string; relativePath: string }[],
): MoveTargetFolder[] {
  const folders = rows
    .filter((row) => row.relativePath.trim() !== '')
    .map(({ docUri, relativePath }) => ({
      key: normalizeSearchText(relativePath),
      target: { uri: docUri, relativePath, displayPath: displayPath(relativePath) },
    }))
    .sort((one, other) => (one.key < other.key ? -1 : one.key > other.key ? 1 : 0))
    .map(({ target }) => target);
  return [{ uri: rootDocUri, relativePath: '', displayPath: '/' }, ...folders];
}

/** The targets the move dialog offers for [item]: the search, and none it could not be moved to. */
export function moveCandidates(
  targets: readonly MoveTargetFolder[],
  item: ManagerListItem,
  search: string,
): MoveTargetFolder[] {
  const query = normalizeSearchText(search);
  return targets.filter(
    (target) =>
      (query === '' || normalizeSearchText(target.displayPath).includes(query)) &&
      checkMove({ type: item.type, parentUri: item.parentUri, relativePath: item.relativePath }, target) === 'ALLOWED',
  );
}

/** The parent of a folder path: `a/b` → `a`, `a` → the root. */
export function parentPathOf(relativePath: string): string {
  const slash = relativePath.lastIndexOf('/');
  return slash < 0 ? '' : relativePath.slice(0, slash);
}

/** What the rename box starts with: a recording's name without its extension, a folder's whole name. */
export function renameStartText(item: ManagerListItem): string {
  return item.type === 'AUDIO_FILE' ? parseFileName(item.name).baseName : item.name;
}

/**
 * The name typed into the rename box as the new full name (`showRenameEntryDialog`): sanitized and composed, with a
 * recording's own extension put back; null when blank. The same name as now is returned as it is: the caller does
 * nothing.
 */
export function renameTarget(item: ManagerListItem, typed: string): string | null {
  const base = composedName(sanitizeName(typed));
  if (base === '') return null;
  const extension = item.type === 'AUDIO_FILE' ? parseFileName(item.name).extension : null;
  return extension === null ? base : `${base}.${extension}`;
}
