import { registerPlugin, type PluginListenerHandle } from '@capacitor/core';

import type { OwnedRecordingEntry } from '../../logic/recordings/owned-recordings';

/**
 * The native recorder (ClickUp 1amndjntq9a): on Android the native app's own recording session, foreground service
 * and saver (`android/.../recorder/RecorderPlugin.kt`); on iOS `ios/App/App/RecorderPlugin.swift` over the same
 * session in Swift (`RecorderCore.swift`). The recording belongs to the app's
 * process, not to a page: leaving the page or reloading the WebView neither stops nor deletes it.
 */
export type RecorderPhase = 'IDLE' | 'RECORDING' | 'PAUSED' | 'SAVING' | 'ERROR';

/** What a recording is for: hymn sub-folders below the picked folder, the prefix of a renamed one, and a label. */
export interface RecorderTarget {
  folderSegments: string[];
  matchPrefix: string | null;
  label: string | null;
}

/** How the last recording, or the last save of a pending one, ended. */
export type RecorderEvent =
  | { kind: 'saved'; fileName: string; fellBackFrom: string | null }
  | { kind: 'keptInApp'; name: string }
  | { kind: 'saveFailed' }
  | { kind: 'startFailed' };

/** A recording kept in the app because the folder could not take it. */
export interface PendingRecording {
  id: string;
  baseName: string;
  durationMs: number;
  recordedAt: number;
  label: string | null;
  /** A save or delete of it is running. */
  busy: boolean;
}

export interface RecorderState {
  phase: RecorderPhase;
  /** Recorded time when the state was sent; it grows while [running]. */
  elapsedMs: number;
  running: boolean;
  target: RecorderTarget | null;
  lastEvent: RecorderEvent | null;
  pending: PendingRecording[];
}

export interface FolderInfo {
  uri?: string;
  name?: string | null;
  usable: boolean;
}

/** A finished save as the native queue holds it: the «πρόσφατες» entry and the id to acknowledge it with. */
export type FinishedSave = OwnedRecordingEntry & { id: string };

export interface RecorderPlugin {
  getState(): Promise<RecorderState>;
  /** Rejected with code `MIC_DENIED` when the microphone is refused. */
  start(options: {
    folderSegments?: string[];
    matchPrefix?: string | null;
    label?: string | null;
  }): Promise<{ started: boolean; foregroundService: boolean }>;
  pause(): Promise<void>;
  resume(): Promise<void>;
  /** Stops and saves; the outcome arrives as the `state` event's lastEvent. */
  stop(): Promise<{ stopping: boolean }>;
  /** Throws the recording in progress away: only after the user confirmed. */
  discard(): Promise<{ discarded: boolean }>;
  savePending(options: { id: string }): Promise<{ accepted: boolean }>;
  deletePending(options: { id: string }): Promise<{ accepted: boolean }>;
  /** The system folder picker, with a persisted read and write grant. */
  pickFolder(): Promise<FolderInfo & { cancelled: boolean }>;
  /** The folder stored in `lbm_device`, as a save would find it now. */
  folderStatus(): Promise<FolderInfo>;
  /**
   * «Άνοιγμα φακέλου»: the stored folder in another app, as natively (Android: a chooser over the folder, then the
   * system picker opened at it), or the Files app at it on the iPhone. [title] is Android's chooser title. False when
   * no folder is stored, it is no longer usable (as `folderStatus` judges it) or nothing opened it.
   */
  openFolder(options: { title: string }): Promise<{ opened: boolean }>;
  takeFinishedSaves(): Promise<{ entries: FinishedSave[] }>;
  ackFinishedSaves(options: { ids: string[] }): Promise<void>;
  addListener(event: 'state', listener: (state: RecorderState) => void): Promise<PluginListenerHandle>;
  addListener(event: 'finishedSave', listener: (save: FinishedSave) => void): Promise<PluginListenerHandle>;
  addListener(event: 'openRecordings', listener: () => void): Promise<PluginListenerHandle>;
}

export const Recorder = registerPlugin<RecorderPlugin>('Recorder');
