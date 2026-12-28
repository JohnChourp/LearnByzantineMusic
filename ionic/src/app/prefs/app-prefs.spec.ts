import {
  DEVICE_GROUP,
  DEVICE_STORES,
  NATIVE_PREF_KEYS,
  NATIVE_STORES,
  SETTINGS_GROUP,
  groupOfStore,
  registeredKey,
} from './app-prefs';

/** The registry as the app reads it (ClickUp 1amndjntq99). */
describe('the native preferences registry', () => {
  it('has the twelve native files and the 40 keys, their names as they are on the phones', () => {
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
    expect(NATIVE_PREF_KEYS).toHaveLength(42);
    expect(NATIVE_PREF_KEYS.find((k) => k.id === 'FontStep')).toEqual({
      id: 'FontStep',
      name: 'app_font_step',
      store: 'SETTINGS',
      type: 'INT',
      export: 'YES',
    });
  });

  // The native `AppPrefsRegistryTest` and `ExportPolicyTest`. The names are on users' phones: another name moves nothing,
  // it only loses the setting. So a change of a name, of its type or of what «Δεδομένα μάθησης» takes along is a
  // deliberate edit here too, and a new key gets its line.
  it('freezes every key: its file, its stored name, its type and whether it is exported', () => {
    expect(NATIVE_PREF_KEYS.map((k) => `${k.store} ${k.name} ${k.type} ${k.export}`)).toEqual([
      'SETTINGS app_font_step INT YES',
      'SETTINGS app_language_code STRING YES',
      'SETTINGS app_language_onboarding_completed BOOLEAN NO',
      'SETTINGS learning_completed_step_ids STRING_SET YES',
      'SETTINGS favorite_topic_ids STRING_SET YES',
      'SETTINGS metronome_bpm INT YES',
      'SETTINGS metronome_vibrate BOOLEAN YES',
      'SETTINGS metronome_silent BOOLEAN YES',
      'SETTINGS metronome_foot_mode BOOLEAN YES',
      'SETTINGS app_theme_mode STRING YES',
      'DEVICE notifications_permission_asked BOOLEAN NO',
      'SETTINGS global_base_shift_moria INT YES',
      'RECORDINGS recordings_folder_tree_uri STRING NO',
      'RECORDINGS recordings_output_format STRING YES',
      'NOTES notes_folder_tree_uri STRING NO',
      'NOTES notes_last_sync_epoch_ms LONG NO',
      'NOTES notes_last_sync_error STRING NO',
      'OWNED_RECORDINGS owned_recordings STRING NO',
      'EIGHT_MODES selected_mode_key STRING YES',
      'EIGHT_MODES selected_tone_timbre STRING YES',
      'EIGHT_MODES mode_base_shift_moria_<modeKey> INT YES',
      'EIGHT_MODES eight_modes_chroa_<modeKey> STRING NO',
      'EIGHT_MODES eight_modes_phthora_<modeKey> STRING NO',
      'EIGHT_MODES eight_modes_second_scale_<modeKey> BOOLEAN NO',
      'EIGHT_MODES ison_in_background BOOLEAN YES',
      'EIGHT_MODES voice_range_offered BOOLEAN NO',
      'EIGHT_MODES eight_modes_tour_shown BOOLEAN NO',
      'RECORDING_ANALYSIS <analysisContext>|expected STRING HYMN_CONTEXTS_ONLY',
      'RECORDING_ANALYSIS <analysisContext>|mode STRING HYMN_CONTEXTS_ONLY',
      'RECORDING_ANALYSIS <analysisContext>|start STRING HYMN_CONTEXTS_ONLY',
      'RECORDING_ANALYSIS <analysisContext>|chroa STRING NO',
      'PRACTICE practice_log STRING YES',
      'PRACTICE practice_reminder_enabled BOOLEAN NO',
      'PRACTICE practice_reminder_minute_of_day INT NO',
      'TRAINER trainer_exercises STRING YES',
      'TRAINER trainer_last_melody STRING YES',
      'TRAINER trainer_chroa STRING NO',
      'EAR_TRAINER ear_trainer_scores STRING YES',
      'EAR_TRAINER ear_trainer_level STRING YES',
      'EAR_TRAINER ear_trainer_chroa_scores STRING NO',
      'LECTERN_LIBRARY lectern_library STRING NO',
      'LECTERN_PAGES lectern_pages_<sha256> STRING YES',
    ]);
    for (const key of NATIVE_PREF_KEYS) {
      expect(
        NATIVE_STORES.some((s) => s.name === key.store),
        key.id,
      ).toBe(true);
    }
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
