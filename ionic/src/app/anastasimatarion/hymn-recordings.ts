import { Injectable, type Signal, inject } from '@angular/core';

import type { HymnMode } from '../logic/anastasimatarion/catalog';
import { recordingCounts } from '../logic/anastasimatarion/hymn-folders';
import { AppRecordings } from '../recordings/app-recordings';
import { AppRecordingsIndex } from '../recordings/app-recordings-index';

/**
 * The hymn folders in the recordings folder the user picked on «Ηχογραφήσεις», as the native
 * `HymnRecordingsRepository` reads them for the Anastasimatarion (ClickUp 1amndjntq9d).
 *
 * The native app lists the mode's folders through the document provider each time; here the counts come from the
 * recordings index, at once, and a scan then brings the index up to date. Nothing is created: a hymn's folder
 * appears when its first recording is saved.
 */
@Injectable({ providedIn: 'root' })
export class HymnRecordings {
  private readonly recordings = inject(AppRecordings);
  private readonly index = inject(AppRecordingsIndex);

  /** Rises after each scan that wrote the index: counts read before it may be out of date. */
  readonly version: Signal<number> = this.index.version.asReadonly();

  /** `rootFolder()`: the picked folder, or null with none or one the app can no longer use. The browser has none. */
  async folder(): Promise<string | null> {
    if (!this.recordings.available) return null;
    try {
      const uri = await this.recordings.folderUri();
      return uri !== null && (await this.recordings.plugin.folderStatus()).usable ? uri : null;
    } catch (error) {
      console.error('The recordings folder could not be checked.', error);
      return null;
    }
  }

  /**
   * Scans [folder] again, at most once in `REINDEX_THROTTLE_MS`. False when the folder cannot be read now; a scan
   * that fails for another reason leaves the index, and so the counts, as they were.
   */
  async scan(folder: string): Promise<boolean> {
    try {
      const outcome = await this.index.reindex(folder);
      return outcome === null || outcome.readable;
    } catch (error) {
      console.error('The recordings folder could not be scanned.', error);
      return true;
    }
  }

  /** `countsForMode`: recordings per hymn code, as the last scan saw [folder]; hymns with none are left out. */
  async countsForMode(folder: string, mode: HymnMode): Promise<ReadonlyMap<string, number>> {
    try {
      return recordingCounts(mode, await this.index.audioPaths(folder));
    } catch (error) {
      console.error('The recordings of the hymns could not be counted.', error);
      return new Map();
    }
  }
}
