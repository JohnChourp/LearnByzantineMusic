import { Injectable, inject, signal } from '@angular/core';

import {
  RecordingFiles,
  type DeleteOutcome,
  type RecordingFilesPlugin,
  type RenameOutcome,
} from '../audio/native/recording-files';
import { checkMove, type MoveCheck } from '../logic/recordings/move-guards';
import { removeEntry, updateIfTracked } from '../logic/recordings/owned-recordings';
import {
  type FolderPageRequest,
  type IndexRow,
  type ManagerListItem,
  type MoveTargetFolder,
  type SqlQuery,
  folderByPathQuery,
  folderPageQuery,
  indexRowsOf,
  itemOfRow,
  moveTargetsOf,
  moveTargetsQuery,
  parentPathOf,
} from '../logic/recordings/recordings-index';
import { AppDatabases, RECORDINGS_INDEX_SCHEMA } from '../storage/app-databases';

import { AppRecordings } from './app-recordings';

/** A scan started within this long of the last one is skipped, unless forced (the native `REINDEX_THROTTLE_MS`). */
export const REINDEX_THROTTLE_MS = 4_000;

/** The table the index lives in, replaceable in tests. */
export interface IndexTable {
  query(query: SqlQuery): Promise<Record<string, unknown>[]>;
  /** Replaces every row of [rootUri] with [rows], in one transaction. */
  replaceRoot(rootUri: string, rows: readonly IndexRow[]): Promise<void>;
}

export interface IndexOutcome {
  readable: boolean;
  rootDocUri: string;
  rootName: string | null;
  indexedItems: number;
  errors: number;
}

export type MoveOutcome = Exclude<MoveCheck, 'ALLOWED'> | 'SUCCESS' | 'FAILED';

/**
 * The recordings index and the manager's changes to the folder (ClickUp 1amndjntq9a, PR 3), from the native
 * `RecordingsRepository` and `RecordingsManagerViewModel`.
 *
 * One scan runs at a time. A scan asked for while one runs is queued once, and every later ask joins that queued
 * one: the native app enqueued a WorkManager job and ran a scan inline for the same ask, so two could write the
 * table at once. There is no background job here; the manager scans when it opens and after each change.
 */
@Injectable({ providedIn: 'root' })
export class AppRecordingsIndex {
  private readonly recordings = inject(AppRecordings);
  private readonly databases = inject(AppDatabases);
  private files: RecordingFilesPlugin = RecordingFiles;
  private table: IndexTable = {
    query: async ({ statement, values }) =>
      (await (await this.databases.connection(RECORDINGS_INDEX_SCHEMA)).query(statement, values)).values ?? [],
    replaceRoot: async (rootUri, rows) => {
      const db = await this.databases.connection(RECORDINGS_INDEX_SCHEMA);
      const columns = RECORDINGS_INDEX_SCHEMA.columns;
      const insert =
        `INSERT OR REPLACE INTO recordings_index (${columns.join(', ')}) ` +
        `VALUES (${columns.map(() => '?').join(', ')})`;
      await db.executeSet(
        [
          { statement: 'DELETE FROM recordings_index WHERE rootUri = ?', values: [rootUri] },
          ...rows.map((row) => ({
            statement: insert,
            values: columns.map((column) => row[column as keyof IndexRow]),
          })),
        ],
        true,
      );
    },
  };
  private now = (): number => Date.now();

  private running: Promise<unknown> = Promise.resolve();
  private queued: Promise<IndexOutcome> | null = null;
  private queuedRoot = '';
  private lastStartAt = Number.NEGATIVE_INFINITY;

  /** Grows after every scan that wrote the table, for the pages that read it. */
  readonly version = signal(0);
  /** A scan is running or queued. */
  readonly indexing = signal(false);

  /** For tests: the plugin, the table and the clock. */
  useParts(parts: { files: RecordingFilesPlugin; table: IndexTable; now?: () => number }): void {
    this.files = parts.files;
    this.table = parts.table;
    if (parts.now) this.now = parts.now;
  }

  /**
   * Scans [rootUri] into the index. Null when skipped: a scan started less than [REINDEX_THROTTLE_MS] ago and
   * [force] is false. Rejects only if the scan or the write failed; the table is then as it was.
   */
  reindex(rootUri: string, force = false): Promise<IndexOutcome | null> {
    if (!force && this.now() - this.lastStartAt < REINDEX_THROTTLE_MS) return Promise.resolve(null);
    this.queuedRoot = rootUri;
    if (this.queued) return this.queued;
    this.indexing.set(true);
    const run = this.running
      .catch(() => undefined)
      .then(() => {
        this.queued = null;
        this.lastStartAt = this.now();
        return this.scanOnce(this.queuedRoot);
      });
    this.queued = run;
    this.running = run;
    void run
      .catch(() => undefined)
      .then(() => {
        if (this.running === run) this.indexing.set(false);
      });
    return run;
  }

  private async scanOnce(rootUri: string): Promise<IndexOutcome> {
    const scan = await this.files.scan({ rootUri });
    const outcome = {
      readable: scan.readable,
      rootDocUri: scan.rootDocUri,
      rootName: scan.rootName,
      indexedItems: 0,
      errors: scan.errors,
    };
    // A folder that cannot be read now keeps its rows: they come back with the grant.
    if (!scan.readable) return outcome;
    const rows = indexRowsOf(rootUri, scan.entries);
    await this.table.replaceRoot(rootUri, rows);
    this.version.update((version) => version + 1);
    return { ...outcome, indexedItems: rows.length };
  }

  async folderPage(request: FolderPageRequest): Promise<ManagerListItem[]> {
    return (await this.table.query(folderPageQuery(request))).map((row) => itemOfRow(row as unknown as IndexRow));
  }

  async moveTargets(rootUri: string, rootDocUri: string): Promise<MoveTargetFolder[]> {
    const rows = await this.table.query(moveTargetsQuery(rootUri));
    return moveTargetsOf(
      rootDocUri,
      rows.map((row) => ({ docUri: String(row['docUri']), relativePath: String(row['relativePath']) })),
    );
  }

  /** The folder at [relativePath], for the way up; the root's own document for the root. */
  async folderUri(rootUri: string, rootDocUri: string, relativePath: string): Promise<string | null> {
    if (relativePath.trim() === '') return rootDocUri;
    const rows = await this.table.query(folderByPathQuery(rootUri, relativePath));
    return rows.length === 0 ? null : String(rows[0]['docUri']);
  }

  async createFolder(rootUri: string, parentUri: string, name: string): Promise<boolean> {
    const { created } = await this.files.createFolder({ rootUri, parentUri, name });
    await this.afterChange(rootUri);
    return created;
  }

  /** Renames [item] to [targetName]; a tracked recording follows to its new name, a vanished one leaves the list. */
  async rename(rootUri: string, item: ManagerListItem, targetName: string): Promise<RenameOutcome> {
    const answer = await this.files.rename({
      rootUri,
      uri: item.uri,
      parentUri: item.parentUri,
      name: targetName,
      isDirectory: item.type === 'FOLDER',
    });
    if (item.type === 'AUDIO_FILE') {
      if (answer.outcome === 'SUCCESS' && answer.uri !== undefined) {
        const parentPath = parentPathOf(item.relativePath);
        const newUri = answer.uri;
        await this.recordings.updateOwned((entries) =>
          updateIfTracked(entries, item.uri, {
            uri: newUri,
            name: targetName,
            mimeType: answer.mimeType ?? item.mimeType,
            parentUri: item.parentUri,
            relativePath: parentPath === '' ? targetName : `${parentPath}/${targetName}`,
            updatedTs: answer.lastModified ?? this.now(),
          }),
        );
      } else if (answer.outcome === 'REMOVED') {
        await this.recordings.updateOwned((entries) => removeEntry(entries, item.uri));
      }
    }
    await this.afterChange(rootUri);
    return answer.outcome;
  }

  /** Moves [item] into [target], after the native guards: not where it already is, not a folder into itself. */
  async move(rootUri: string, item: ManagerListItem, target: MoveTargetFolder): Promise<MoveOutcome> {
    const check = checkMove(
      { type: item.type, parentUri: item.parentUri, relativePath: item.relativePath },
      { uri: target.uri, relativePath: target.relativePath },
    );
    if (check !== 'ALLOWED') return check;
    const answer = await this.files.move({ rootUri, uri: item.uri, parentUri: item.parentUri, targetUri: target.uri });
    if (answer.moved && item.type === 'AUDIO_FILE' && answer.uri !== undefined) {
      const newUri = answer.uri;
      await this.recordings.updateOwned((entries) =>
        updateIfTracked(entries, item.uri, {
          uri: newUri,
          name: item.name,
          mimeType: answer.mimeType ?? item.mimeType,
          parentUri: target.uri,
          relativePath: target.relativePath.trim() === '' ? item.name : `${target.relativePath}/${item.name}`,
          updatedTs: answer.lastModified ?? this.now(),
        }),
      );
    }
    await this.afterChange(rootUri);
    return answer.moved ? 'SUCCESS' : 'FAILED';
  }

  /** Deletes [item]; a recording that is gone, by this or before it, leaves the list. */
  async delete(rootUri: string, item: ManagerListItem): Promise<DeleteOutcome> {
    const { outcome } = await this.files.delete({ rootUri, uri: item.uri });
    if (item.type === 'AUDIO_FILE' && outcome !== 'FAILED') {
      await this.recordings.updateOwned((entries) => removeEntry(entries, item.uri));
    }
    await this.afterChange(rootUri);
    return outcome;
  }

  /** Every change is followed by a scan, as the native view model forced one; its failure is not the change's. */
  private async afterChange(rootUri: string): Promise<void> {
    try {
      await this.reindex(rootUri, true);
    } catch (error) {
      console.error('The recordings index could not be rebuilt after the change.', error);
    }
  }
}
