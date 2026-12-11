import { Injectable, inject, signal } from '@angular/core';

import { encodeSnapshot, snapshotFileName } from '../logic/notes/notes-backup-codec';
import type { Note } from '../logic/notes/notes-editor-sync';
import { AppPrefStores } from '../prefs/pref-stores';
import type { KeyValueStore } from '../settings/app-language';

import { type BackupRun, NotesBackupFiles, type NotesBackupPlugin } from './notes-backup-plugin';

export const NOTES_FOLDER_KEY = 'notes_folder_tree_uri';
export const LAST_SYNC_KEY = 'notes_last_sync_epoch_ms';
export const LAST_SYNC_ERROR_KEY = 'notes_last_sync_error';

/** What the backup card shows: the native `NotesSyncState`. */
export interface NotesSyncState {
  readonly folderUri: string | null;
  /** Null without a folder, and when the folder is gone or cannot be written. */
  readonly folderName: string | null;
  readonly pending: number;
  readonly lastSyncEpochMs: number | null;
  readonly lastSyncError: string | null;
}

const NO_SYNC: NotesSyncState = {
  folderUri: null,
  folderName: null,
  pending: 0,
  lastSyncEpochMs: null,
  lastSyncError: null,
};

/** Everything is in the folder; only older snapshots still wait; or this change's own does. */
export type BackupResult = 'done' | 'partial' | 'failed';
export type ResyncResult = 'done' | 'nothing' | 'failed';
export type FolderChoice = 'chosen' | 'cancelled' | 'denied' | 'failed';

/**
 * The notes' backup in the user's folder, from the native `NotesBackupManager` and `NotesPrefs` (ClickUp 1amndjntq9e,
 * PR 2): a snapshot of every note per change, under the native app's own keys and file names. The notes are in the
 * database before any of this starts, so nothing here can lose one, and nothing here throws.
 */
@Injectable({ providedIn: 'root' })
export class NotesBackup {
  private store: KeyValueStore = inject(AppPrefStores).device;
  private files: NotesBackupPlugin = NotesBackupFiles;
  private now = (): number => Date.now();
  private last: Promise<unknown> = Promise.resolve();
  private readonly current = signal<NotesSyncState>(NO_SYNC);

  readonly state = this.current.asReadonly();

  /** For tests: the store, the plugin and the clock. */
  useParts(parts: { store: KeyValueStore; files: NotesBackupPlugin; now?: () => number }): void {
    this.store = parts.store;
    this.files = parts.files;
    if (parts.now) this.now = parts.now;
  }

  /** Reads what is stored and looks at the folder. True when there is one the app may still use. */
  refresh(): Promise<boolean> {
    return this.inTurn(async () => {
      const lastSync = Number(await this.stored(LAST_SYNC_KEY));
      const folderUri = await this.stored(NOTES_FOLDER_KEY);
      const read = {
        folderUri,
        lastSyncEpochMs: lastSync > 0 ? lastSync : null,
        lastSyncError: await this.stored(LAST_SYNC_ERROR_KEY),
      };
      this.current.update((state) => ({ ...state, ...read }));
      const { name, granted, pending } = await this.files.status(optionsOf(folderUri));
      this.current.update((state) => ({ ...state, folderName: name, pending }));
      return folderUri !== null && granted;
    }, false);
  }

  /** The system's folder picker; the folder chosen is kept for every later backup. */
  async chooseFolder(): Promise<FolderChoice> {
    try {
      // Not in turn: a backup that is still running does not hold the picker back, nor the picker a backup.
      const picked = await this.files.pickFolder(optionsOf(this.current().folderUri));
      if (picked.cancelled) return 'cancelled';
      await this.store.set({ key: NOTES_FOLDER_KEY, value: picked.uri });
      this.current.update((state) => ({ ...state, folderUri: picked.uri, folderName: picked.name }));
      return 'chosen';
    } catch (error) {
      console.error('The backup folder could not be kept.', error);
      return (error as { code?: string }).code === 'FOLDER_PERMISSION' ? 'denied' : 'failed';
    }
  }

  /** A snapshot of [notes], and then whatever waited. */
  backUp(notes: readonly Note[]): Promise<BackupResult> {
    return this.inTurn(async () => {
      const at = this.now();
      const snapshot = { name: snapshotFileName(at), text: encodeSnapshot(notes, at) };
      const run = await this.run((folder) => this.files.backUp({ ...folder, ...snapshot }));
      if (run.error === null) return 'done';
      return run.written ? 'partial' : 'failed';
    }, 'failed');
  }

  /** «Επανασυγχρονισμός». */
  syncPending(): Promise<ResyncResult> {
    return this.inTurn(async () => {
      const run = await this.run((folder) => this.files.syncPending(folder));
      if (run.error !== null) return 'failed';
      return run.synced > 0 ? 'done' : 'nothing';
    }, 'failed');
  }

  /** The text of a file the user picks; null when they pick none. Rejects when it cannot be read. */
  async pickBackup(): Promise<string | null> {
    const picked = await this.files.pickBackup();
    return picked.cancelled ? null : picked.text;
  }

  /** Runs [work] on the folder, and keeps when the last write was and why one failed. */
  private async run(work: (folder: { uri?: string }) => Promise<BackupRun>): Promise<BackupRun> {
    const folderUri = await this.stored(NOTES_FOLDER_KEY);
    const run = await work(optionsOf(folderUri));
    this.current.update((state) => ({
      ...state,
      folderUri,
      folderName: run.name,
      pending: run.pending,
      lastSyncError: run.error,
    }));
    if (run.written || run.synced > 0) {
      const at = this.now();
      this.current.update((state) => ({ ...state, lastSyncEpochMs: at }));
      await this.store.set({ key: LAST_SYNC_KEY, value: String(at) });
    }
    await this.store.set({ key: LAST_SYNC_ERROR_KEY, value: run.error ?? '' });
    return run;
  }

  private async stored(key: string): Promise<string | null> {
    const value = (await this.store.get({ key })).value?.trim() ?? '';
    return value === '' ? null : value;
  }

  /** Runs [work] after everything asked for before it; [otherwise] when the phone did not answer it. */
  private inTurn<T>(work: () => Promise<T>, otherwise: T): Promise<T> {
    const run = this.last.then(work).catch((error: unknown) => {
      console.error('The notes backup did not run.', error);
      return otherwise;
    });
    this.last = run;
    return run;
  }
}

function optionsOf(uri: string | null): { uri?: string } {
  return uri === null ? {} : { uri };
}
