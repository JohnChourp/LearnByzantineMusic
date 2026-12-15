import { registerPlugin } from '@capacitor/core';

import type { ScannedEntry } from '../../logic/recordings/recordings-index';

/**
 * The recordings folder for the manager (ClickUp 1amndjntq9a, PR 3): on Android through SAF
 * (`android/.../files/RecordingFilesPlugin.kt`), on the iPhone through `FileManager` inside the folder's
 * security-scoped bookmark (`ios/App/App/RecordingFilesPlugin.swift`). Every call names the picked folder,
 * [rootUri], which is what the iPhone opens its access with.
 *
 * The plugin only lists the folder and changes it; the index and the owned list are TypeScript's.
 */
export type RenameOutcome = 'SUCCESS' | 'NAME_EXISTS' | 'REMOVED' | 'FAILED';
export type DeleteOutcome = 'SUCCESS' | 'REMOVED' | 'FAILED';

/** Where a renamed or moved document is now. */
export interface DocumentPlace {
  uri?: string;
  mimeType?: string | null;
  lastModified?: number;
}

export interface FolderScan {
  /** False when the folder cannot be read now (gone, or its grant lost): the index is left as it is. */
  readable: boolean;
  /** The folder itself as a document: the `parentUri` of what sits directly in it. */
  rootDocUri: string;
  rootName: string | null;
  entries: ScannedEntry[];
  /** Folders that could not be listed. */
  errors: number;
}

export interface RecordingFilesPlugin {
  scan(options: { rootUri: string }): Promise<FolderScan>;
  createFolder(options: { rootUri: string; parentUri: string; name: string }): Promise<{ created: boolean }>;
  rename(options: {
    rootUri: string;
    uri: string;
    parentUri: string;
    name: string;
    isDirectory: boolean;
  }): Promise<{ outcome: RenameOutcome } & DocumentPlace>;
  move(options: {
    rootUri: string;
    uri: string;
    parentUri: string;
    targetUri: string;
  }): Promise<{ moved: boolean } & DocumentPlace>;
  delete(options: { rootUri: string; uri: string }): Promise<{ outcome: DeleteOutcome }>;
  /** Whether the recording is still in the folder: one deleted or moved outside the app is not (`checkRecordingExists`). */
  exists(options: { rootUri: string; uri: string }): Promise<{ exists: boolean }>;
  /**
   * Another app opens the recording (PR 4a): Android's chooser, the iPhone's share sheet with a copy. [title] is the
   * chooser's. False when no app took it.
   */
  openExternally(options: {
    rootUri: string;
    uri: string;
    name: string;
    mimeType: string | null;
    title: string;
  }): Promise<{ opened: boolean }>;
  /** The share sheet with a copy of the recording in the app's cache, never the folder's own uri (PR 4a). */
  share(options: {
    rootUri: string;
    uri: string;
    name: string;
    mimeType: string | null;
    title: string;
  }): Promise<{ shared: boolean }>;
}

export const RecordingFiles = registerPlugin<RecordingFilesPlugin>('RecordingFiles');
