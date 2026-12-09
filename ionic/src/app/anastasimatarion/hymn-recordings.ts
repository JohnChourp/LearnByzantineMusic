import { Injectable, inject } from '@angular/core';

import type { HymnMode } from '../logic/anastasimatarion/catalog';
import { HYMN_FOLDERS_ROOT, modeFolder, recordingCounts } from '../logic/anastasimatarion/hymn-folders';
import { AppRecordings } from '../recordings/app-recordings';
import { AppRecordingsIndex } from '../recordings/app-recordings-index';

/** What the page shows of a mode's recordings. */
export interface ModeRecordings {
  /** False with no recordings folder, or one the app can no longer use: the page then says to choose one. */
  readonly hasFolder: boolean;
  /** Recordings per hymn code; hymns with none are left out. */
  readonly counts: ReadonlyMap<string, number>;
}

/**
 * The hymn folders in the recordings folder the user picked on «Ηχογραφήσεις», as the native
 * `HymnRecordingsRepository` reads them for the Anastasimatarion (ClickUp 1amndjntq9d).
 *
 * The native app lists the mode's folders through the document provider each time; here the recordings index is
 * scanned again (at most once in `REINDEX_THROTTLE_MS`), then read with one query. Nothing is created: a hymn's
 * folder appears when its first recording is saved.
 */
@Injectable({ providedIn: 'root' })
export class HymnRecordings {
  private readonly recordings = inject(AppRecordings);
  private readonly index = inject(AppRecordingsIndex);

  /** `rootFolder() != null`: a folder is picked and the app can still use it. The browser has none. */
  async hasFolder(): Promise<boolean> {
    if (!this.recordings.available || (await this.recordings.folderUri()) === null) return false;
    return (await this.recordings.plugin.folderStatus()).usable;
  }

  /** `countsForMode`: no counts when there is no folder, or when the folder cannot be read now. */
  async countsForMode(mode: HymnMode): Promise<ModeRecordings> {
    const none = new Map<string, number>();
    let hasFolder = false;
    try {
      hasFolder = await this.hasFolder();
    } catch (error) {
      console.error('The recordings folder could not be checked.', error);
    }
    const root = hasFolder ? await this.recordings.folderUri() : null;
    if (root === null) return { hasFolder: false, counts: none };
    try {
      await this.index.reindex(root);
      const paths = await this.index.audioPathsUnder(root, `${HYMN_FOLDERS_ROOT}/${modeFolder(mode.key)}`);
      return { hasFolder, counts: recordingCounts(mode, paths) };
    } catch (error) {
      console.error('The recordings of the hymns could not be counted.', error);
      return { hasFolder, counts: none };
    }
  }
}
