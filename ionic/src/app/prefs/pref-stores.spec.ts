import { TestBed } from '@angular/core/testing';

import { DEVICE_GROUP, SETTINGS_GROUP } from './app-prefs';
import { AppPrefStores, type PreferencesApi } from './pref-stores';

/** A `Preferences` with its files and the group `configure` chose, as on Android. */
function fakePreferences(): PreferencesApi & { files: Map<string, Map<string, string>>; calls: string[] } {
  const files = new Map<string, Map<string, string>>();
  const calls: string[] = [];
  let group = SETTINGS_GROUP;
  const file = () => files.get(group) ?? files.set(group, new Map()).get(group)!;
  return {
    files,
    calls,
    configure: async ({ group: chosen }) => {
      calls.push(`configure ${chosen}`);
      // A tick, so another call could slip in between, were the queue not there.
      await Promise.resolve();
      group = chosen;
    },
    get: async ({ key }) => {
      calls.push(`get ${key}`);
      return { value: file().get(key) ?? null };
    },
    set: async ({ key, value }) => {
      calls.push(`set ${key}`);
      file().set(key, value);
    },
    remove: async ({ key }) => {
      calls.push(`remove ${key}`);
      file().delete(key);
    },
    keys: async () => ({ keys: [...file().keys()] }),
  };
}

describe('AppPrefStores', () => {
  let stores: AppPrefStores;
  let preferences: ReturnType<typeof fakePreferences>;

  beforeEach(() => {
    stores = TestBed.inject(AppPrefStores);
    preferences = fakePreferences();
    stores.usePreferences(preferences);
  });

  it('writes each store to its own file, even when the calls are not awaited one by one', async () => {
    await Promise.all([
      stores.settings.set({ key: 'app_theme_mode', value: 'dark' }),
      stores.device.set({ key: 'notes_folder_tree_uri', value: 'content://notes' }),
      stores.settings.set({ key: 'app_font_step', value: '80' }),
    ]);
    expect(Object.fromEntries(preferences.files.get(SETTINGS_GROUP)!)).toEqual({
      app_theme_mode: 'dark',
      app_font_step: '80',
    });
    expect(Object.fromEntries(preferences.files.get(DEVICE_GROUP)!)).toEqual({
      notes_folder_tree_uri: 'content://notes',
    });
    expect(await stores.device.get({ key: 'app_theme_mode' })).toEqual({ value: null });
  });

  it('selects a group only when it changes', async () => {
    await stores.settings.get({ key: 'a' });
    await stores.settings.get({ key: 'b' });
    await stores.device.get({ key: 'c' });
    expect(preferences.calls).toEqual([
      `configure ${SETTINGS_GROUP}`,
      'get a',
      'get b',
      `configure ${DEVICE_GROUP}`,
      'get c',
    ]);
  });

  it('goes on after a failed call, and selects the group again after a failed configure', async () => {
    let failConfigure = true;
    stores.usePreferences({
      ...preferences,
      configure: async (options) => {
        if (failConfigure) throw new Error('configure');
        await preferences.configure(options);
      },
    });
    await expect(stores.device.get({ key: 'x' })).rejects.toThrow('configure');
    failConfigure = false;
    await stores.device.set({ key: 'x', value: '1' });
    expect(preferences.files.get(DEVICE_GROUP)?.get('x')).toBe('1');
  });

  it('reads every preference of both files for the export, and removes a setting', async () => {
    await stores.settings.set({ key: 'app_font_step', value: '80' });
    await stores.settings.set({ key: 'learning_completed_step_ids', value: '["ascents"]' });
    await stores.device.set({ key: 'recordings_output_format', value: 'WAV' });
    expect(await stores.snapshot()).toEqual(
      new Map([
        ['app_font_step', '80'],
        ['learning_completed_step_ids', '["ascents"]'],
        ['recordings_output_format', 'WAV'],
      ]),
    );
    await stores.removeSetting('learning_completed_step_ids');
    expect(await stores.settings.get({ key: 'learning_completed_step_ids' })).toEqual({ value: null });
  });
});
