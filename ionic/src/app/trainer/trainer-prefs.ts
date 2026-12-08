import { Injectable, inject } from '@angular/core';

import { type TrainerMelody, decodeMelodyString, encodeMelodyString } from '../logic/trainer/trainer-melody';
import { AppPrefStores } from '../prefs/pref-stores';
import type { KeyValueStore } from '../settings/app-language';

/** The native `AppPrefs` name, frozen: the move from the native app keeps it. */
export const TRAINER_LAST_MELODY_KEY = 'trainer_last_melody';

/**
 * What the Melody Trainer keeps, ported from the native `TrainerExerciseStore` (ClickUp 1amndjntq9c): the last
 * melody, so it comes back when the page opens again. A melody that cannot be read reads as none, and the Trainer
 * opens empty. «Οι ασκήσεις μου» come with the next part of the port.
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
}
