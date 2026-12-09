import { Injectable, inject } from '@angular/core';

import { type PracticeLog, completeSession, localDateAt } from '../logic/practice/practice-log';
import { decodePracticeLog, encodePracticeLog } from '../logic/practice/practice-log-codec';
import { type PracticeSummary, practiceSummary } from '../logic/practice/practice-summary';
import { AppPrefStores } from '../prefs/pref-stores';
import type { KeyValueStore } from '../settings/app-language';

/** The native `AppPrefs.PracticeLogJson`. */
export const PRACTICE_LOG_KEY = 'practice_log';

/**
 * The practice history, ported from the native `PracticeLogStore` (ClickUp 1amndjntq9b): the home and «Ιστορικό
 * εξάσκησης» read its summary here, «Πεντάλεπτο της ημέρας» records each completed session, and the reminders read it.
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
    return practiceSummary(await this.log(), localDateAt(now));
  }

  /** The whole log, for the reminders set ahead. */
  async log(): Promise<PracticeLog> {
    const { value } = await this.store.get({ key: PRACTICE_LOG_KEY });
    return decodePracticeLog(value);
  }

  /** Records one session that started at [startedAt] and completed at [now], and returns the new summary. */
  async recordCompletedSession(startedAt: number, now: number = Date.now()): Promise<PracticeSummary> {
    const { value } = await this.store.get({ key: PRACTICE_LOG_KEY });
    const today = localDateAt(now);
    const updated = completeSession(decodePracticeLog(value), today, startedAt, now);
    await this.store.set({ key: PRACTICE_LOG_KEY, value: encodePracticeLog(updated) });
    return practiceSummary(updated, today);
  }
}
