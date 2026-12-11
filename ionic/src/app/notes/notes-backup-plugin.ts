import { registerPlugin } from '@capacitor/core';

/** The picked folder as it is now. */
export interface BackupFolder {
  uri: string;
  /** Null when the folder is gone or cannot be written. */
  name: string | null;
  /** The app may still read and write it: the native `hasPersistedReadWriteAccess`. */
  granted: boolean;
}

/** One run of the backup; the native error names are those of `notes_last_sync_error`. */
export interface BackupRun {
  /** This run's snapshot is in the folder, or waits in the app. */
  written: boolean;
  queued: boolean;
  /** Snapshots that waited and reached the folder now. */
  synced: number;
  error: string | null;
  /** Snapshots that still wait. */
  pending: number;
  /** The folder's, as in [BackupFolder]. */
  name: string | null;
}

/**
 * The folder of the notes' backups and the files in it (ClickUp 1amndjntq9e, PR 2), from the native
 * `NotesBackupManager`: `android/.../notes/NotesBackupPlugin.kt` and `ios/App/App/NotesBackupPlugin.swift`. A snapshot
 * that cannot be written waits in the app, and every later run tries it again.
 */
export interface NotesBackupPlugin {
  /**
   * The system folder picker. Rejects with `FOLDER_PERMISSION` when the folder's permission cannot be kept. On the
   * iPhone either picker rejects with `PICKER_OPEN` while one is open.
   */
  pickFolder(options: { uri?: string }): Promise<({ cancelled: false } & BackupFolder) | { cancelled: true }>;
  status(options: { uri?: string }): Promise<{ name: string | null; granted: boolean; pending: number }>;
  backUp(options: { uri?: string; name: string; text: string }): Promise<BackupRun>;
  syncPending(options: { uri?: string }): Promise<BackupRun>;
  /** The system file picker, and the text of the file chosen. Rejects with `READ_FAILED`. */
  pickBackup(): Promise<{ cancelled: false; text: string } | { cancelled: true }>;
}

export const NotesBackupFiles = registerPlugin<NotesBackupPlugin>('NotesBackup');
