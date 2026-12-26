import { Injectable, inject } from '@angular/core';

import type { ChroaName } from '../../logic/modes/chroai';
import type { PhthongName } from '../../logic/music/phthong';
import { encodeAnalysisChroa } from '../../logic/recordings/analysis/analysis-settings';
import {
  decodePhthong,
  decodePhthongList,
  encodePhthong,
  encodePhthongList,
} from '../../logic/recordings/analysis/stored-phthongs';
import { ExerciseBook } from '../../logic/trainer/exercise-book';
import { AppPrefStores } from '../../prefs/pref-stores';

/** The stored names, frozen: they are on users' phones (`AppPrefs.kt`, `native-prefs.json`). */
const EXPECTED_SUFFIX = '|expected';
const MODE_SUFFIX = '|mode';
const START_SUFFIX = '|start';
/** Ionic only (ClickUp 1amndjnu39m), registered in `native-prefs.json` as `AnalysisChroa`; it never leaves the phone. */
const CHROA_SUFFIX = '|chroa';
const TRAINER_EXERCISES = 'trainer_exercises';

/**
 * What each analysis context remembers, ported from the native `AnalysisSettingsStore.kt` (ClickUp 1amndjntq9a,
 * PR 4b): the expected melody, and the mode and starting φθόγγος chosen. A context is a hymn, shared by all its
 * recordings, or one recording (`analysis-settings.ts`). They live in the settings file, which backups keep, as the
 * native `recording_analysis_settings` did; the move from the native app carries them over under the same names.
 */
@Injectable({ providedIn: 'root' })
export class AnalysisSettingsStore {
  private readonly store = inject(AppPrefStores).settings;

  async expected(context: string): Promise<PhthongName[]> {
    return decodePhthongList(await this.get(context + EXPECTED_SUFFIX));
  }

  async saveExpected(context: string, phthongs: readonly PhthongName[]): Promise<void> {
    await this.store.set({ key: context + EXPECTED_SUFFIX, value: encodePhthongList(phthongs) });
  }

  modeKey(context: string): Promise<string | null> {
    return this.get(context + MODE_SUFFIX);
  }

  async startPhthong(context: string): Promise<PhthongName | null> {
    return decodePhthong(await this.get(context + START_SUFFIX));
  }

  /** The χρόα stored for [context] as written, `<modeKey>:<CHROA>` or empty; `decodeAnalysisChroa` reads it. */
  chroa(context: string): Promise<string | null> {
    return this.get(context + CHROA_SUFFIX);
  }

  async saveScale(context: string, modeKey: string, start: PhthongName, chroa: ChroaName | null): Promise<void> {
    await this.store.set({ key: context + MODE_SUFFIX, value: modeKey });
    await this.store.set({ key: context + START_SUFFIX, value: encodePhthong(start) });
    // «Καμία» is stored empty, as the 8 Ήχοι page stores it.
    await this.store.set({ key: context + CHROA_SUFFIX, value: encodeAnalysisChroa(modeKey, chroa) });
  }

  /** «Οι ασκήσεις μου» of the Melody Trainer, read afresh: the analysis only reads them. */
  async exercises(): Promise<ExerciseBook> {
    return ExerciseBook.decode(await this.get(TRAINER_EXERCISES));
  }

  private async get(key: string): Promise<string | null> {
    return (await this.store.get({ key })).value;
  }
}
