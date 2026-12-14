import { Injectable, inject } from '@angular/core';
import { App } from '@capacitor/app';

import { LEARNING_COMPLETED_STEP_IDS_KEY } from '../learning/learning-progress';
import { footerVersion } from '../pages/home/footer-version';
import { groupOfStore, SETTINGS_GROUP } from '../prefs/app-prefs';
import {
  type LearningChanges,
  type LearningDataResult,
  decodeLearningData,
  encodeLearningData,
  suggestedLearningDataFileName,
  toStoredString,
} from '../prefs/learning-data-file';
import { AppPrefStores } from '../prefs/pref-stores';
import nativeApp from '../theme/native-app.json';

import { LearningDataFiles, type LearningDataFilesPlugin } from './learning-data-files';

/** The notes' backup folder (`learn_byzantine_music_notes`, this phone only): where the native pickers open. */
const NOTES_FOLDER_KEY = 'notes_folder_tree_uri';

/** The plugin's code for a chosen file it could not read. */
const READ_FAILED = 'READ_FAILED';

export type LearningDataExport = 'done' | 'failed' | 'cancelled';
export type LearningDataPick = LearningDataResult | { cancelled: true } | { readFailed: true };

/**
 * The «Δεδομένα μάθησης» around the file (`learning-data-file.ts`), as the native `SettingsActivity` and
 * `LearningDataPrefs` do it (ClickUp 1amndjntq9f, PR 3): every preference read for an export, an accepted import
 * written key by key, and «Μηδενισμός προόδου».
 */
@Injectable({ providedIn: 'root' })
export class LearningData {
  private readonly prefs = inject(AppPrefStores);
  private files: LearningDataFilesPlugin = LearningDataFiles;
  private now: () => Date = () => new Date();

  /** For tests: [files] in place of the system pickers, and a fixed clock. */
  useFiles(files: LearningDataFilesPlugin, now?: () => Date): void {
    this.files = files;
    if (now) this.now = now;
  }

  /** «Εξαγωγή»: the file, saved where the learner chooses. */
  /** Anything that goes wrong, reading the preferences included, is 'failed': the native toast says so. */
  async export(): Promise<LearningDataExport> {
    const now = this.now();
    try {
      const [stored, folder, appVersion] = await Promise.all([
        this.prefs.snapshot(),
        this.folder(),
        App.getInfo().then(
          (info) => info.version,
          () => null,
        ),
      ]);
      const text = encodeLearningData(stored, now.getTime(), footerVersion(nativeApp.versionName, appVersion));
      const saved = await this.files.save({ fileName: suggestedLearningDataFileName(localDate(now)), text, folder });
      return saved.cancelled ? 'cancelled' : saved.written ? 'done' : 'failed';
    } catch (error) {
      console.error('The learning data were not exported.', error);
      return 'failed';
    }
  }

  /**
   * «Εισαγωγή»: the file the learner chooses, checked whole; nothing is written yet. Only a chosen file that could
   * not be read is `readFailed`; a picker that did not open (none on the phone, or another screen in front) is as if
   * closed, which the native app, ending instead, never shows.
   */
  async pick(): Promise<LearningDataPick> {
    try {
      const picked = await this.files.open({ folder: await this.folder() });
      return picked.cancelled ? picked : decodeLearningData(picked.text);
    } catch (error) {
      if ((error as { code?: unknown } | null)?.code === READ_FAILED) return { readFailed: true };
      console.error('The learning data file was not opened.', error);
      return { cancelled: true };
    }
  }

  /**
   * Writes [changes], an accepted file's, and nothing else. Every key is attempted even if one fails; true only when
   * all of them were written.
   */
  async write(changes: LearningChanges): Promise<boolean> {
    let written = true;
    for (const [store, values] of changes) {
      const file = groupOfStore(store) === SETTINGS_GROUP ? this.prefs.settings : this.prefs.device;
      for (const [key, value] of values) {
        try {
          await file.set({ key, value: toStoredString(value) });
        } catch {
          written = false;
        }
      }
    }
    return written;
  }

  /** «Μηδενισμός προόδου»: the «Από το μηδέν» path starts over, as the native `LearningProgress.reset`; false if not. */
  async resetProgress(): Promise<boolean> {
    try {
      await this.prefs.removeSetting(LEARNING_COMPLETED_STEP_IDS_KEY);
      return true;
    } catch (error) {
      console.error('The progress was not reset.', error);
      return false;
    }
  }

  private async folder(): Promise<string | undefined> {
    const { value } = await this.prefs.device.get({ key: NOTES_FOLDER_KEY });
    return value ?? undefined;
  }
}

/** The native `LocalDate.now()`: the phone's own date, `yyyy-mm-dd`. */
function localDate(now: Date): string {
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}
