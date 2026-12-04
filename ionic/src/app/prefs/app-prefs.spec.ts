import {
  DEVICE_GROUP,
  DEVICE_STORES,
  NATIVE_PREF_KEYS,
  NATIVE_STORES,
  SETTINGS_GROUP,
  groupOfStore,
  registeredKey,
} from './app-prefs';

/** The native registry as the app reads it (ClickUp 1amndjntq99); `native-prefs.json` is checked by `prefs:check`. */
describe('the native preferences registry', () => {
  it('has the twelve native files and the 36 keys, their names as they are on the phones', () => {
    expect(NATIVE_STORES.map((s) => s.fileName)).toEqual([
      'learn_byzantine_music_settings',
      'learn_byzantine_music_recordings',
      'learn_byzantine_music_notes',
      'learn_byzantine_music_owned_recordings',
      'eight_modes_base_shift_prefs',
      'recording_analysis_settings',
      'learn_byzantine_music_practice',
      'learn_byzantine_music_trainer',
      'learn_byzantine_music_ear_trainer',
      'learn_byzantine_music_lectern_library',
      'learn_byzantine_music_lectern_pages',
      'learn_byzantine_music_device',
    ]);
    expect(NATIVE_PREF_KEYS).toHaveLength(36);
    expect(NATIVE_PREF_KEYS.find((k) => k.id === 'FontStep')).toEqual({
      id: 'FontStep',
      name: 'app_font_step',
      store: 'SETTINGS',
      type: 'INT',
      export: 'YES',
    });
  });

  it('keeps on the phone exactly the files the native backup rules leave out', () => {
    expect([...DEVICE_STORES].every((store) => NATIVE_STORES.some((s) => s.name === store))).toBe(true);
    expect(groupOfStore('RECORDINGS')).toBe(DEVICE_GROUP);
    expect(groupOfStore('DEVICE')).toBe(DEVICE_GROUP);
    expect(groupOfStore('SETTINGS')).toBe(SETTINGS_GROUP);
    expect(groupOfStore('LECTERN_PAGES')).toBe(SETTINGS_GROUP);
    expect(SETTINGS_GROUP).toBe('CapacitorStorage');
  });

  it('knows a key by its name, and a member of a family by its prefix or suffix', () => {
    expect(registeredKey('app_theme_mode')?.id).toBe('ThemeMode');
    expect(registeredKey('mode_base_shift_moria_first_mode')?.id).toBe('BaseShiftMoria');
    expect(registeredKey(`lectern_pages_${'a'.repeat(64)}`)?.id).toBe('LecternPageModes');
    expect(registeredKey('hymn:first_mode:ABC|expected')?.id).toBe('AnalysisExpectedMelody');
    expect(registeredKey('recording:content://x|start')?.id).toBe('AnalysisStartPhthong');
    expect(registeredKey('mode_base_shift_moria_')).toBeUndefined();
    expect(registeredKey('something_else')).toBeUndefined();
  });
});
