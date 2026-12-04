import { Injectable, inject } from '@angular/core';

import { AppPrefStores } from '../prefs/pref-stores';

/**
 * The app's language, ported from the native `AppLanguage` (ClickUp 1amndjntq98): Greek or English, saved
 * under the native app's own keys so the move of the user's settings (subtask 05) has nothing to rename.
 *
 * - `app_language_code`: `el` or `en`; anything else, or nothing, reads as `el`.
 * - `app_language_onboarding_completed`: the first-launch language choice was confirmed.
 *
 * Capacitor's `Preferences` keeps strings only, so the flag is stored as "true" or "false".
 */
export type LanguageCode = 'el' | 'en';

export const LANGUAGE_GREEK: LanguageCode = 'el';
export const LANGUAGE_ENGLISH: LanguageCode = 'en';
export const LANGUAGE_CODE_KEY = 'app_language_code';
export const LANGUAGE_ONBOARDING_COMPLETED_KEY = 'app_language_onboarding_completed';

/** `AppLanguage.normalizeLanguageCode`: a supported code as it is, anything else Greek. */
export function normalizeLanguageCode(raw: string | null | undefined): LanguageCode {
  return raw === LANGUAGE_GREEK || raw === LANGUAGE_ENGLISH ? raw : LANGUAGE_GREEK;
}

/** `AppLanguage.getNativeLanguageName`: each language in its own name, whatever the app's language is. */
export function nativeLanguageName(code: string): string {
  return normalizeLanguageCode(code) === LANGUAGE_ENGLISH ? 'English' : 'Ελληνικά';
}

/** The store the language lives in; the app's settings file (`AppPrefStores`) on a phone, replaceable in tests. */
export interface KeyValueStore {
  get(options: { key: string }): Promise<{ value: string | null }>;
  set(options: { key: string; value: string }): Promise<void>;
}

@Injectable({ providedIn: 'root' })
export class AppLanguage {
  private store: KeyValueStore = inject(AppPrefStores).settings;

  /** For tests: read and write [store] instead of the device's preferences. */
  useStore(store: KeyValueStore): void {
    this.store = store;
  }

  async savedLanguageCode(): Promise<LanguageCode> {
    return normalizeLanguageCode((await this.store.get({ key: LANGUAGE_CODE_KEY })).value);
  }

  async saveLanguageCode(code: string): Promise<void> {
    await this.store.set({ key: LANGUAGE_CODE_KEY, value: normalizeLanguageCode(code) });
  }

  async isOnboardingCompleted(): Promise<boolean> {
    return (await this.store.get({ key: LANGUAGE_ONBOARDING_COMPLETED_KEY })).value === 'true';
  }

  async setOnboardingCompleted(completed: boolean): Promise<void> {
    await this.store.set({ key: LANGUAGE_ONBOARDING_COMPLETED_KEY, value: String(completed) });
  }
}
