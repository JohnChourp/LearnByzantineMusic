import { Injectable, inject } from '@angular/core';

import { type ChroaName, decodeModeChroa, encodeModeChroa } from '../logic/modes/chroai';
import { ExerciseBook } from '../logic/trainer/exercise-book';
import { type TrainerMelody, decodeMelodyString, encodeMelodyString } from '../logic/trainer/trainer-melody';
import { AppPrefStores } from '../prefs/pref-stores';
import type { KeyValueStore } from '../settings/app-language';

/** The native `AppPrefs` names, frozen: the move from the native app keeps them. */
export const TRAINER_LAST_MELODY_KEY = 'trainer_last_melody';
export const TRAINER_EXERCISES_KEY = 'trainer_exercises';
/** Ionic only (ClickUp 1amndjnu39n), registered in `native-prefs.json` as `TrainerChroa`; it never leaves the phone. */
export const TRAINER_CHROA_KEY = 'trainer_chroa';

/**
 * What the Melody Trainer keeps, ported from the native `TrainerExerciseStore` (ClickUp 1amndjntq9c): the last
 * melody, so it comes back when the page opens again, and «Οι ασκήσεις μου». A melody that cannot be read reads as
 * none, and the Trainer opens empty; what the exercises' list does with what it cannot read is `ExerciseBook`'s.
 */
@Injectable({ providedIn: 'root' })
export class TrainerPrefs {
  private store: KeyValueStore = inject(AppPrefStores).settings;

  /** For tests: read and write [store] instead of the device's preferences. */
  useStore(store: KeyValueStore): void {
    this.store = store;
  }

  async lastMelody(): Promise<TrainerMelody | null> {
    return decodeMelodyString((await this.store.get({ key: TRAINER_LAST_MELODY_KEY })).value);
  }

  async saveLastMelody(melody: TrainerMelody): Promise<void> {
    await this.store.set({ key: TRAINER_LAST_MELODY_KEY, value: encodeMelodyString(melody) });
  }

  /** The χρόα kept for the melody on [modeKey]; null for none, or one chosen for another mode. */
  async chroa(modeKey: string): Promise<ChroaName | null> {
    return decodeModeChroa((await this.store.get({ key: TRAINER_CHROA_KEY })).value, modeKey);
  }

  /** Keeps [chroa] with the mode it was chosen for; «Καμία» (null) is stored empty, as the 8 Ήχοι page stores it. */
  async saveChroa(modeKey: string | null, chroa: ChroaName | null): Promise<void> {
    await this.store.set({ key: TRAINER_CHROA_KEY, value: modeKey === null ? '' : encodeModeChroa(modeKey, chroa) });
  }

  async exercises(): Promise<ExerciseBook> {
    return ExerciseBook.decode((await this.store.get({ key: TRAINER_EXERCISES_KEY })).value);
  }

  /** Writes [book]; a list a newer app wrote is left exactly as it is. */
  async saveExercises(book: ExerciseBook): Promise<void> {
    if (book.isNewerFormat) return;
    await this.store.set({ key: TRAINER_EXERCISES_KEY, value: book.encode() });
  }
}
