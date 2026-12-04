import { Injectable, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { Capacitor } from '@capacitor/core';

import { Recorder, type FinishedSave, type RecorderPlugin } from '../audio/native/recorder';
import {
  OWNED_RECORDINGS_KEY,
  decodeOwnedRecordings,
  encodeOwnedRecordings,
  recentEntries,
  registerEntry,
  type OwnedRecordingEntry,
} from '../logic/recordings/owned-recordings';
import {
  DEFAULT_RECORDING_FORMAT,
  formatForRecording,
  type RecordingFormat,
  type RecordingFormatName,
} from '../logic/recordings/recording-format';
import { AppPrefStores } from '../prefs/pref-stores';
import type { KeyValueStore } from '../settings/app-language';

export const FOLDER_TREE_URI_KEY = 'recordings_folder_tree_uri';
export const OUTPUT_FORMAT_KEY = 'recordings_output_format';

/**
 * The recordings' keys in `lbm_device` (ClickUp 1amndjntq9a): the folder, the format and the «πρόσφατες» list,
 * under the native app's own names. TypeScript is their one writer; the native recorder only reads the folder and
 * the format, at save time.
 *
 * A save can end with no page to hear it (the app swiped away mid-recording), so the native side queues each
 * finished save; [start] takes the queue at launch and every save after, adds them to the list, and only then
 * acknowledges them, so a save is never lost between the two.
 */
@Injectable({ providedIn: 'root' })
export class AppRecordings {
  private store: KeyValueStore = inject(AppPrefStores).device;
  private readonly router = inject(Router);
  private recorder: RecorderPlugin = Recorder;
  private isNative = (): boolean => Capacitor.isNativePlatform();
  /** Drains run one after another, so two never read the list at once. */
  private draining: Promise<unknown> = Promise.resolve();
  private started = false;

  /** Grows each time the list changes, for the pages that show it. */
  readonly listVersion = signal(0);

  /** For tests: the store, the plugin and the platform. */
  useParts(parts: { store: KeyValueStore; recorder: RecorderPlugin; native: boolean }): void {
    this.store = parts.store;
    this.recorder = parts.recorder;
    this.isNative = () => parts.native;
  }

  /** Whether this device records: Android and the iPhone, not the browser. */
  get available(): boolean {
    return this.isNative();
  }

  get plugin(): RecorderPlugin {
    return this.recorder;
  }

  /** At launch, after the move of the native data: listen for saves, then take what was queued meanwhile. */
  async start(): Promise<void> {
    if (!this.available || this.started) return;
    this.started = true;
    try {
      await this.recorder.addListener('finishedSave', () => void this.drainFinishedSaves());
      // A tap on the «Ηχογράφηση…» notification opens the page.
      await this.recorder.addListener('openRecordings', () => void this.router.navigateByUrl('/recordings'));
    } catch (error) {
      console.error('The recorder cannot report its saves; they are taken at the next launch.', error);
    }
    await this.drainFinishedSaves();
  }

  /** Adds every queued save to the list, then acknowledges them. Never throws. */
  drainFinishedSaves(): Promise<void> {
    const run = this.draining.then(async () => {
      try {
        const { entries } = await this.recorder.takeFinishedSaves();
        if (entries.length === 0) return;
        let list = await this.ownedEntries();
        for (const save of entries) list = registerEntry(list, entryOfSave(save));
        await this.store.set({ key: OWNED_RECORDINGS_KEY, value: encodeOwnedRecordings(list) });
        await this.recorder.ackFinishedSaves({ ids: entries.map((save) => save.id) });
        this.listVersion.update((version) => version + 1);
      } catch (error) {
        console.error('Finished recordings could not be added to the list; they stay queued.', error);
      }
    });
    this.draining = run;
    return run;
  }

  /**
   * Changes the «πρόσφατες» list after the manager renamed, moved or deleted a recording, in turn with the drains,
   * so neither writes over the other. Never throws: the folder already changed, and the list only follows it.
   */
  updateOwned(transform: (entries: OwnedRecordingEntry[]) => OwnedRecordingEntry[]): Promise<void> {
    const run = this.draining.then(async () => {
      try {
        const list = transform(await this.ownedEntries());
        await this.store.set({ key: OWNED_RECORDINGS_KEY, value: encodeOwnedRecordings(list) });
        this.listVersion.update((version) => version + 1);
      } catch (error) {
        console.error('The recordings list could not follow the change in the folder.', error);
      }
    });
    this.draining = run;
    return run;
  }

  async ownedEntries(): Promise<OwnedRecordingEntry[]> {
    return decodeOwnedRecordings((await this.store.get({ key: OWNED_RECORDINGS_KEY })).value);
  }

  /** The last 10 recordings of mine in the folder now picked; none without a folder. */
  async recent(): Promise<OwnedRecordingEntry[]> {
    const root = await this.folderUri();
    return root === null ? [] : recentEntries(await this.ownedEntries(), root);
  }

  async folderUri(): Promise<string | null> {
    const value = (await this.store.get({ key: FOLDER_TREE_URI_KEY })).value;
    return value === null || value.trim() === '' ? null : value;
  }

  async setFolderUri(uri: string): Promise<void> {
    await this.store.set({ key: FOLDER_TREE_URI_KEY, value: uri });
    this.listVersion.update((version) => version + 1);
  }

  /** The stored format as recorded: FLAC by default, MP3 and opus as M4A. */
  async format(): Promise<RecordingFormat> {
    return formatForRecording((await this.store.get({ key: OUTPUT_FORMAT_KEY })).value ?? DEFAULT_RECORDING_FORMAT);
  }

  async setFormat(name: RecordingFormatName): Promise<void> {
    await this.store.set({ key: OUTPUT_FORMAT_KEY, value: name });
  }
}

function entryOfSave(save: FinishedSave): OwnedRecordingEntry {
  return {
    rootUri: save.rootUri,
    uri: save.uri,
    name: save.name,
    mimeType: save.mimeType ?? null,
    parentUri: save.parentUri,
    relativePath: save.relativePath,
    parentRelativePath: save.parentRelativePath,
    createdTs: save.createdTs,
    updatedTs: save.updatedTs,
  };
}
