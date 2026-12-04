import { TestBed } from '@angular/core/testing';

import {
  AppLanguage,
  LANGUAGE_CODE_KEY,
  LANGUAGE_ONBOARDING_COMPLETED_KEY,
  type KeyValueStore,
  nativeLanguageName,
  normalizeLanguageCode,
} from './app-language';

function memoryStore(initial: Record<string, string> = {}): KeyValueStore & { values: Record<string, string> } {
  const values = { ...initial };
  return {
    values,
    get: async ({ key }) => ({ value: values[key] ?? null }),
    set: async ({ key, value }) => {
      values[key] = value;
    },
  };
}

/** `AppLanguage` of the native app: the same keys, the same fallbacks. */
describe('the app language setting', () => {
  it('reads anything but el and en as Greek, as the native app does', () => {
    expect([null, undefined, '', 'el', 'en', 'EN', 'fr'].map(normalizeLanguageCode)).toEqual([
      'el',
      'el',
      'el',
      'el',
      'en',
      'el',
      'el',
    ]);
    expect(['el', 'en', 'xx'].map(nativeLanguageName)).toEqual(['Ελληνικά', 'English', 'Ελληνικά']);
  });

  it('keeps the language and the first-launch choice under the native keys', async () => {
    const store = memoryStore();
    const language = TestBed.inject(AppLanguage);
    language.useStore(store);
    expect(await language.savedLanguageCode()).toBe('el');
    expect(await language.isOnboardingCompleted()).toBe(false);
    await language.saveLanguageCode('en');
    await language.setOnboardingCompleted(true);
    expect(store.values).toEqual({ [LANGUAGE_CODE_KEY]: 'en', [LANGUAGE_ONBOARDING_COMPLETED_KEY]: 'true' });
    expect(await language.savedLanguageCode()).toBe('en');
    expect(await language.isOnboardingCompleted()).toBe(true);
    await language.saveLanguageCode('de');
    expect(store.values[LANGUAGE_CODE_KEY]).toBe('el');
  });
});
