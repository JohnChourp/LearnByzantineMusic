import { Injectable, inject } from '@angular/core';

import { localDateAt } from '../logic/practice/practice-log';
import { decodePracticeLog } from '../logic/practice/practice-log-codec';
import { type PracticeSummary, practiceSummary } from '../logic/practice/practice-summary';
import { AppPrefStores } from '../prefs/pref-stores';
import type { KeyValueStore } from '../settings/app-language';

/** The native `AppPrefs.PracticeLogJson`. */
export const PRACTICE_LOG_KEY = 'practice_log';

/**
 * The practice history, ported from the native `PracticeLogStore` (ClickUp 1amndjntq9b): the home and «Ιστορικό
 * εξάσκησης» read its summary here; the daily session that writes it comes with its own screen.
 */
@Injectable({ providedIn: 'root' })
export class PracticeLogStore {
  private store: KeyValueStore = inject(AppPrefStores).settings;

  /** For tests: read [store] instead of the device's preferences. */
  useStore(store: KeyValueStore): void {
    this.store = store;
  }

  /** The summary for the device's today at [now]. */
  async summary(now: number = Date.now()): Promise<PracticeSummary> {
    const { value } = await this.store.get({ key: PRACTICE_LOG_KEY });
    return practiceSummary(decodePracticeLog(value), localDateAt(now));
  }
}
