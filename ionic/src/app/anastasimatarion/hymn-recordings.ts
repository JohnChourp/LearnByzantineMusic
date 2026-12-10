import { Injectable, type Signal, inject } from '@angular/core';

import type { Hymn, HymnMode } from '../logic/anastasimatarion/catalog';
import { type HymnFolderContents, hymnFolderContents, recordingCounts } from '../logic/anastasimatarion/hymn-folders';
import { AppRecordings } from '../recordings/app-recordings';
import { AppRecordingsIndex } from '../recordings/app-recordings-index';

/**
 * The hymn folders in the recordings folder the user picked on «Ηχογραφήσεις», as the native
 * `HymnRecordingsRepository` reads them for the Anastasimatarion (ClickUp 1amndjntq9d).
 *
 * The native app lists the mode's folders through the document provider each time; here the recordings come from the
 * recordings index, at once, and a scan then brings the index up to date. Nothing is created: a hymn's folder
 * appears when its first recording is saved.
 */
@Injectable({ providedIn: 'root' })
export class HymnRecordings {
  private readonly recordings = inject(AppRecordings);
  private readonly index = inject(AppRecordingsIndex);

  /** Rises after each scan that wrote the index: what was read before it may be out of date. */
  readonly version: Signal<number> = this.index.version.asReadonly();

  /** The folder the last scan could not read. */
  private unreadable: string | null = null;
  /** The paths last read from the index, for the next mode: read again once a scan has written it. */
  private paths: { folder: string; version: number; read: Promise<readonly string[]> } | null = null;

  /**
   * `rootFolder()`: the picked folder, or null with none or one the app can no longer use. The browser has none.
   * Undefined when it could not be checked: there may well be one.
   */
  async folder(): Promise<string | null | undefined> {
    if (!this.recordings.available) return null;
    try {
      const uri = await this.recordings.folderUri();
      return uri !== null && (await this.recordings.plugin.folderStatus()).usable ? uri : null;
    } catch (error) {
      console.error('The recordings folder could not be checked.', error);
      return undefined;
    }
  }

  /** False for a folder the last scan could not read, until a scan reads it. */
  readable(folder: string): boolean {
    return folder !== this.unreadable;
  }

  /**
   * Scans [folder] again, every time, as the native app lists it every time; [readable] then has its answer. A scan
   * that fails for another reason leaves that answer and the index, and so the counts, as they were.
   */
  async scan(folder: string): Promise<void> {
    try {
      const outcome = await this.index.reindex(folder, true);
      if (outcome !== null) this.unreadable = outcome.readable ? null : folder;
    } catch (error) {
      console.error('The recordings folder could not be scanned.', error);
    }
  }

  /** `countsForMode`: recordings per hymn code, as the last scan saw [folder]; hymns with none are left out. */
  async countsForMode(folder: string, mode: HymnMode): Promise<ReadonlyMap<string, number>> {
    try {
      return recordingCounts(mode, await this.audioPaths(folder));
    } catch (error) {
      console.error('The recordings of the hymns could not be counted.', error);
      return new Map();
    }
  }

  /**
   * `recordingsFor`: the hymn's recordings and the folder of the next one, as the last scan saw [folder]. Null when
   * the index has nothing of it: no scan may have seen it yet.
   */
  async recordingsFor(folder: string, modeKey: string, hymn: Hymn): Promise<HymnFolderContents | null> {
    try {
      const items = await this.index.items(folder);
      return items.length === 0 ? null : hymnFolderContents(modeKey, hymn, items);
    } catch (error) {
      console.error('The recordings of the hymn could not be read.', error);
      return null;
    }
  }

  private audioPaths(folder: string): Promise<readonly string[]> {
    const version = this.version();
    if (this.paths?.folder === folder && this.paths.version === version) return this.paths.read;
    const paths = { folder, version, read: this.index.audioPaths(folder) };
    this.paths = paths;
    // A failed read is tried again by the next mode.
    paths.read.catch(() => {
      if (this.paths === paths) this.paths = null;
    });
    return paths.read;
  }
}
