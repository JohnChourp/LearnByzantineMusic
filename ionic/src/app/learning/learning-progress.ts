import { Injectable, inject } from '@angular/core';

import { isLearningPathStep } from '../logic/learning/learning-path';
import { AppPrefStores } from '../prefs/pref-stores';
import { readStringSet, writeStringSet } from '../prefs/string-set';
import type { KeyValueStore } from '../settings/app-language';

/** The native `AppPrefs.LearningCompletedStepIds`. */
export const LEARNING_COMPLETED_STEP_IDS_KEY = 'learning_completed_step_ids';

/**
 * Which «Από το μηδέν» steps were opened, ported from the native `LearningProgress` (ClickUp 1amndjntq9b): opening a
 * step is what counts it as done. On this device only, in the settings file that backups keep.
 */
@Injectable({ providedIn: 'root' })
export class LearningProgress {
  private store: KeyValueStore = inject(AppPrefStores).settings;

  /** For tests: read and write [store] instead of the device's preferences. */
  useStore(store: KeyValueStore): void {
    this.store = store;
  }

  completedSteps(): Promise<Set<string>> {
    return readStringSet(this.store, LEARNING_COMPLETED_STEP_IDS_KEY);
  }

  /** Records [stepId] as done and gives the steps done; an id not on the path is ignored, as natively. */
  async markCompleted(stepId: string): Promise<Set<string>> {
    const completed = await this.completedSteps();
    if (!isLearningPathStep(stepId) || completed.has(stepId)) return completed;
    completed.add(stepId);
    await writeStringSet(this.store, LEARNING_COMPLETED_STEP_IDS_KEY, completed);
    return completed;
  }
}
