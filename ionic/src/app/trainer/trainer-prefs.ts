import { Injectable, inject } from '@angular/core';

import { ExerciseBook } from '../logic/trainer/exercise-book';
import { type TrainerMelody, decodeMelodyString, encodeMelodyString } from '../logic/trainer/trainer-melody';
import { AppPrefStores } from '../prefs/pref-stores';
import type { KeyValueStore } from '../settings/app-language';

/** The native `AppPrefs` names, frozen: the move from the native app keeps them. */
export const TRAINER_LAST_MELODY_KEY = 'trainer_last_melody';
export const TRAINER_EXERCISES_KEY = 'trainer_exercises';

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

  async exercises(): Promise<ExerciseBook> {
    return ExerciseBook.decode((await this.store.get({ key: TRAINER_EXERCISES_KEY })).value);
  }

  /** Writes [book]; a list a newer app wrote is left exactly as it is. */
  async saveExercises(book: ExerciseBook): Promise<void> {
    if (book.isNewerFormat) return;
    await this.store.set({ key: TRAINER_EXERCISES_KEY, value: book.encode() });
  }
}
