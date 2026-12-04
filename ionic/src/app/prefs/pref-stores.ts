import { Injectable } from '@angular/core';
import { Preferences } from '@capacitor/preferences';

import type { KeyValueStore } from '../settings/app-language';

import { DEVICE_GROUP, SETTINGS_GROUP } from './app-prefs';

/** The part of Capacitor's `Preferences` the stores use, replaceable in tests. */
export interface PreferencesApi {
  configure(options: { group: string }): Promise<void>;
  get(options: { key: string }): Promise<{ value: string | null }>;
  set(options: { key: string; value: string }): Promise<void>;
}

/**
 * The app's two preferences files (`app-prefs.ts`): [settings], which backups keep, and [device], this phone only.
 *
 * Capacitor's `Preferences` reads one group at a time, chosen by `configure`, so every read and write of either
 * file goes through one queue here that selects the group first. Nothing else in the app calls `Preferences`
 * directly, and ESLint refuses an import of it anywhere else: a call between another one's `configure` and its read
 * would reach the wrong file.
 */
@Injectable({ providedIn: 'root' })
export class AppPrefStores {
  private api: PreferencesApi = Preferences;
  private queue: Promise<unknown> = Promise.resolve();
  private group: string | null = null;

  readonly settings: KeyValueStore = this.storeOf(SETTINGS_GROUP);
  readonly device: KeyValueStore = this.storeOf(DEVICE_GROUP);

  /** For tests: [api] in place of the device's preferences. */
  usePreferences(api: PreferencesApi): void {
    this.api = api;
    this.group = null;
  }

  private storeOf(group: string): KeyValueStore {
    return {
      get: (options) => this.inGroup(group, () => this.api.get(options)),
      set: (options) => this.inGroup(group, () => this.api.set(options)),
    };
  }

  /** Runs [operation] in [group], after every operation asked for before it. */
  private inGroup<T>(group: string, operation: () => Promise<T>): Promise<T> {
    const run = this.queue.then(async () => {
      if (this.group !== group) {
        // Forgotten first: should `configure` fail, the next operation selects its group again.
        this.group = null;
        await this.api.configure({ group });
        this.group = group;
      }
      return operation();
    });
    this.queue = run.catch(() => undefined);
    return run;
  }
}
