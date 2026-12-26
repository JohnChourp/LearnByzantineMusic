import { Injectable, inject } from '@angular/core';

import {
  DEFAULT_EAR_TRAINER_LEVEL,
  type EarTrainerLevel,
  earTrainerLevelFromKey,
} from '../logic/eartrainer/ear-trainer';
import { type ChroaScores, decodeChroaScores, encodeChroaScores } from '../logic/eartrainer/ear-trainer-chroa';
import {
  type EarTrainerScores,
  decodeEarTrainerScores,
  encodeEarTrainerScores,
} from '../logic/eartrainer/ear-trainer-scores';
import { AppPrefStores } from '../prefs/pref-stores';
import type { KeyValueStore } from '../settings/app-language';

/** The native `AppPrefs` names, frozen: the move from the native app keeps them. */
export const EAR_TRAINER_SCORES_KEY = 'ear_trainer_scores';
export const EAR_TRAINER_LEVEL_KEY = 'ear_trainer_level';
/** Ionic only (ClickUp 1amndjnu39p), registered in `native-prefs.json` as `EarTrainerChroaScoresJson`; it never leaves the phone. */
export const EAR_TRAINER_CHROA_SCORES_KEY = 'ear_trainer_chroa_scores';

/**
 * What «Μάντεψε τον ήχο» keeps, ported from the native `EarTrainerStore` (ClickUp 1amndjntq9c): the scores of each
 * ήχος and the level last chosen. A missing or unknown level reads as the first one.
 */
@Injectable({ providedIn: 'root' })
export class EarTrainerPrefs {
  private store: KeyValueStore = inject(AppPrefStores).settings;

  /** For tests: read and write [store] instead of the device's preferences. */
  useStore(store: KeyValueStore): void {
    this.store = store;
  }

  async level(): Promise<EarTrainerLevel> {
    return (
      earTrainerLevelFromKey((await this.store.get({ key: EAR_TRAINER_LEVEL_KEY })).value) ?? DEFAULT_EAR_TRAINER_LEVEL
    );
  }

  async saveLevel(level: EarTrainerLevel): Promise<void> {
    await this.store.set({ key: EAR_TRAINER_LEVEL_KEY, value: level.key });
  }

  async scores(): Promise<EarTrainerScores> {
    return decodeEarTrainerScores((await this.store.get({ key: EAR_TRAINER_SCORES_KEY })).value);
  }

  async saveScores(scores: EarTrainerScores): Promise<void> {
    await this.store.set({ key: EAR_TRAINER_SCORES_KEY, value: encodeEarTrainerScores(scores) });
  }

  /** The scores of «Ποια χρόα ακούς;». */
  async chroaScores(): Promise<ChroaScores> {
    return decodeChroaScores((await this.store.get({ key: EAR_TRAINER_CHROA_SCORES_KEY })).value);
  }

  async saveChroaScores(scores: ChroaScores): Promise<void> {
    await this.store.set({ key: EAR_TRAINER_CHROA_SCORES_KEY, value: encodeChroaScores(scores) });
  }
}
