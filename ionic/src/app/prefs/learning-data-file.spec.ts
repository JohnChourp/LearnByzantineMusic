import { encodeEarTrainerScores } from '../logic/eartrainer/ear-trainer-scores';
import { BASE_SHIFT_MAX_MORIA, BASE_SHIFT_MIN_MORIA } from '../logic/music/base-shift';
import { encodePracticeLog } from '../logic/practice/practice-log-codec';
import { ExerciseBook } from '../logic/trainer/exercise-book';
import { encodeMelodyString, trainerMelody } from '../logic/trainer/trainer-melody';
import { trainerNote } from '../logic/trainer/trainer-note';

import { NATIVE_PREF_KEYS } from './app-prefs';
import {
  type LearningChanges,
  type LearningDataResult,
  type LearningValue,
  decodeLearningData,
  encodeLearningData,
  exportedKey,
  itemOf,
  learningDataSummary,
  suggestedLearningDataFileName,
  toStoredString,
} from './learning-data-file';

/**
 * The «Δεδομένα μάθησης» file (ClickUp 1amndjntq9f, PR 3), case for case the native `LearningDataFileTest`: what
 * travels, what the import accepts, and that a refused file writes nothing while an accepted one writes only its keys.
 */
const exportedAt = 1_758_800_000_000;

/** A practice history as the app writes it: two days practised. */
const practiceLog = encodePracticeLog({
  days: new Map([
    ['2026-09-24', { sessions: 1, minutes: 5 }],
    ['2026-09-25', { sessions: 2, minutes: 11 }],
  ]),
});

const melody = trainerMelody([trainerNote('PA'), trainerNote('VOU', 1, 1.5)], 96);
const exercises = ['Άσκηση α', 'Άσκηση β']
  .reduce((book, name, index) => {
    const change = book.saveAs(name, melody, exportedAt + index);
    if (change.kind !== 'Done') throw new Error(change.kind);
    return change.book;
  }, ExerciseBook.EMPTY)
  .encode();

type Typed = Record<string, Record<string, LearningValue>>;

/** A valid value for every key that travels — every registry key and family is here at least once. */
const everythingThatTravels: Typed = {
  SETTINGS: {
    app_font_step: 80,
    app_language_code: 'en',
    app_theme_mode: 'high_contrast',
    metronome_bpm: 96,
    metronome_vibrate: false,
    metronome_silent: true,
    metronome_foot_mode: true,
    // A topic this build may not have: the registry keeps unknown favourites on purpose.
    favorite_topic_ids: new Set(['first_mode', 'a_topic_of_a_newer_build']),
    learning_completed_step_ids: new Set(['phthongs_names', 'ascents', 'eight_modes']),
    global_base_shift_moria: -20,
  },
  EIGHT_MODES: {
    selected_mode_key: 'plagal_first',
    selected_tone_timbre: 'CRYSTAL',
    ison_in_background: true,
    mode_base_shift_moria_first: -3,
    mode_base_shift_moria_varys: 12,
    mode_base_shift_moria_plagal_fourth: -12,
  },
  RECORDINGS: { recordings_output_format: 'OPUS' },
  RECORDING_ANALYSIS: {
    'hymn:first:01|expected': 'NI,PA,VOU',
    'hymn:first:01|mode': 'first',
    'hymn:first:01|start': 'PA',
    'hymn:varys:42|expected': '',
  },
  PRACTICE: { practice_log: practiceLog },
  TRAINER: { trainer_exercises: exercises, trainer_last_melody: encodeMelodyString(melody) },
  EAR_TRAINER: {
    ear_trainer_scores: encodeEarTrainerScores(
      new Map([
        ['THIRD', { answered: 4, correct: 3 }],
        ['PLAGAL_FOURTH', { answered: 2, correct: 0 }],
      ]),
    ),
    ear_trainer_level: 'all',
  },
  // Two PDFs' page → ήχος maps, named by SHA-256, in their canonical text (the native test's own).
  LECTERN_PAGES: {
    lectern_pages_0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef:
      '{"schemaVersion":1,"assignments":[{"pageIndex":0,"mode":"first","shiftMoria":0},' +
      '{"pageIndex":4,"mode":"plagal_first","shiftMoria":-3,"ison":{"phthong":"PA","octave":0}}]}',
    lectern_pages_ffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffff:
      '{"schemaVersion":1,"assignments":[{"pageIndex":2,"mode":"varys","shiftMoria":12}]}',
  },
};

/** What each device keeps for itself: URIs, bookkeeping, once-per-install flags, leftovers. */
const keptOnDevice: Record<string, string> = {
  app_language_onboarding_completed: 'true',
  a_key_no_build_registers: 'leftover',
  notifications_permission_asked: 'true',
  recordings_folder_tree_uri: 'content://com.android.externalstorage.documents/tree/primary%3AMusic',
  notes_folder_tree_uri: 'content://com.android.externalstorage.documents/tree/primary%3ANotes',
  notes_last_sync_epoch_ms: '1758700000000',
  notes_last_sync_error: 'backup_file_write_failed',
  owned_recordings: '["content://media/external/audio/1"]',
  practice_reminder_enabled: 'true',
  practice_reminder_minute_of_day: '1140',
  voice_range_offered: 'true',
  eight_modes_tour_shown: 'true',
  'recording:content://com.android.externalstorage.documents/document/primary%3AMusic%2F1.flac|expected': 'NI,PA',
  'recording:content://com.android.externalstorage.documents/document/primary%3AMusic%2F1.flac|mode': 'first',
};

/** [typed] as `Preferences` keeps it here: every name, in one map. */
function stored(typed: Typed, extra: Record<string, string> = {}): Map<string, string> {
  const all = new Map<string, string>();
  for (const values of Object.values(typed)) {
    for (const [name, value] of Object.entries(values)) all.set(name, toStoredString(value));
  }
  for (const [name, value] of Object.entries(extra)) all.set(name, value);
  return all;
}

function changesOf(typed: Typed): LearningChanges {
  return new Map(Object.entries(typed).map(([store, values]) => [store, new Map(Object.entries(values))]));
}

function accepted(file: string): Extract<LearningDataResult, { accepted: true }> {
  const result = decodeLearningData(file);
  if (!result.accepted) throw new Error(`expected the file to be accepted, got ${JSON.stringify(result)}`);
  return result;
}

const entry = (type: string, value: unknown) => ({ type, value });

/** A version 1 file with exactly these entries, each [preferences file, stored key, entry]. */
function fileWith(...entries: [string, string, unknown][]): string {
  const stores: Record<string, Record<string, unknown>> = {};
  for (const [file, key, value] of entries) (stores[file] ??= {})[key] = value;
  return JSON.stringify({ schemaVersion: 1, exportedAt, appVersion: '1.17.0', stores });
}

const everything = (): string => encodeLearningData(stored(everythingThatTravels), exportedAt, '1.17.0');

describe('the «Δεδομένα μάθησης» file (native LearningDataFile)', () => {
  describe('what travels', () => {
    it('has a sample here for every key that travels, and a line in the import dialog', () => {
      const travelling = NATIVE_PREF_KEYS.filter((key) => key.export !== 'NO').map((key) => key.id);
      const sampled = new Set(
        Object.entries(everythingThatTravels).flatMap(([store, values]) =>
          Object.keys(values).map((name) => exportedKey(store, name)?.id),
        ),
      );
      expect([...sampled].sort()).toEqual([...travelling].sort());
      for (const key of NATIVE_PREF_KEYS.filter((candidate) => candidate.export !== 'NO')) {
        expect(itemOf(key), key.name).not.toBeNull();
      }
    });

    it('gives back every key exactly, export then import', () => {
      const result = accepted(everything());
      expect(result.changes).toEqual(changesOf(everythingThatTravels));
      expect(result.exportedAt).toBe(exportedAt);
      expect(result.appVersion).toBe('1.17.0');
    });

    it('exports nothing a device keeps for itself, and no URI at all', () => {
      const file = encodeLearningData(stored(everythingThatTravels, keptOnDevice), exportedAt, '1.17.0');
      expect(file).not.toContain('content://');
      expect(accepted(file).changes).toEqual(changesOf(everythingThatTravels));
    });

    it('writes what the app itself uses, so it always imports back', () => {
      const file = encodeLearningData(
        stored(
          {},
          {
            app_font_step: '55',
            metronome_bpm: '400',
            learning_completed_step_ids: '["a_step_the_path_no_longer_has","phthongs_names"]',
            global_base_shift_moria: String(BASE_SHIFT_MIN_MORIA - 9),
            mode_base_shift_moria_first: String(BASE_SHIFT_MAX_MORIA + 14),
            selected_tone_timbre: 'NO_SUCH_TIMBRE',
            recordings_output_format: 'opus',
            'hymn:first:01|expected': 'NI,??,PA',
          },
        ),
        exportedAt,
        '1.17.0',
      );
      expect(accepted(file).changes).toEqual(
        changesOf({
          SETTINGS: {
            app_font_step: 60,
            metronome_bpm: 160,
            learning_completed_step_ids: new Set(['phthongs_names']),
            global_base_shift_moria: BASE_SHIFT_MIN_MORIA,
          },
          EIGHT_MODES: { mode_base_shift_moria_first: BASE_SHIFT_MAX_MORIA },
          RECORDINGS: { recordings_output_format: 'OPUS' },
          RECORDING_ANALYSIS: { 'hymn:first:01|expected': 'NI,PA' },
        }),
      );
    });

    it('writes the native file byte for byte: types, sorted sets, and its stores by file name', () => {
      const file = JSON.parse(everything()) as { stores: Record<string, Record<string, unknown>> };
      expect(Object.keys(file.stores)).toContain('learn_byzantine_music_settings');
      expect(file.stores['learn_byzantine_music_settings']['app_font_step']).toEqual(entry('INT', 80));
      expect(file.stores['learn_byzantine_music_settings']['favorite_topic_ids']).toEqual(
        entry('STRING_SET', ['a_topic_of_a_newer_build', 'first_mode']),
      );
      expect(file.stores['eight_modes_base_shift_prefs']['ison_in_background']).toEqual(entry('BOOLEAN', true));
    });
  });

  describe('what the import refuses', () => {
    it('refuses a newer file as newer, and one without a usable version as not one of ours', () => {
      const file = JSON.parse(everything()) as Record<string, unknown>;
      expect(decodeLearningData(JSON.stringify({ ...file, schemaVersion: 2 }))).toEqual({
        accepted: false,
        reason: 'NEWER_VERSION',
      });
      for (const version of [0, -1, '1', 1.5, undefined]) {
        expect(decodeLearningData(JSON.stringify({ ...file, schemaVersion: version })), String(version)).toEqual({
          accepted: false,
          reason: 'NOT_A_LEARNING_DATA_FILE',
        });
      }
      for (const field of ['exportedAt', 'appVersion', 'stores']) {
        const broken = { ...file };
        delete broken[field];
        expect(decodeLearningData(JSON.stringify(broken)), field).toEqual({
          accepted: false,
          reason: 'NOT_A_LEARNING_DATA_FILE',
        });
      }
      for (const text of ['', '{ not json', '[]', '{}', 'x'.repeat(1_000_001)]) {
        expect(decodeLearningData(text).accepted).toBe(false);
      }
    });

    it('rejects the whole file for a value the app would not store', () => {
      const settings = 'learn_byzantine_music_settings';
      const eightModes = 'eight_modes_base_shift_prefs';
      const analysis = 'recording_analysis_settings';
      const badValues: [string, string, unknown][] = [
        [settings, 'app_font_step', entry('INT', 55)],
        [settings, 'app_font_step', entry('STRING', '80')],
        [settings, 'app_font_step', entry('INT', null)],
        [settings, 'app_font_step', entry('INT', 80.5)],
        [settings, 'app_language_code', entry('STRING', 'fr')],
        [settings, 'app_theme_mode', entry('STRING', 'sepia')],
        [settings, 'metronome_bpm', entry('INT', 200)],
        [settings, 'metronome_vibrate', entry('BOOLEAN', 'yes')],
        [settings, 'learning_completed_step_ids', entry('STRING_SET', ['phthongs_names', 'shop'])],
        [settings, 'favorite_topic_ids', entry('STRING_SET', [' '])],
        [settings, 'favorite_topic_ids', entry('STRING_SET', ['content://x'])],
        [eightModes, 'selected_mode_key', entry('STRING', 'ninth')],
        [eightModes, 'selected_tone_timbre', entry('STRING', 'LOUD')],
        [eightModes, 'mode_base_shift_moria_first', entry('INT', BASE_SHIFT_MAX_MORIA + 1)],
        [settings, 'global_base_shift_moria', entry('INT', BASE_SHIFT_MIN_MORIA - 1)],
        ['learn_byzantine_music_recordings', 'recordings_output_format', entry('STRING', 'ogg')],
        [analysis, 'hymn:first:01|expected', entry('STRING', 'NI,XX')],
        [analysis, 'hymn:first:01|mode', entry('STRING', 'ninth')],
        [analysis, 'hymn:first:01|start', entry('STRING', 'XX')],
      ];
      for (const [store, key, value] of badValues) {
        // Next to a perfectly good entry, which must not be written either.
        const file = fileWith([store, key, value], [settings, 'metronome_foot_mode', entry('BOOLEAN', true)]);
        expect(decodeLearningData(file), `${key} = ${JSON.stringify(value)}`).toEqual({
          accepted: false,
          reason: 'BAD_VALUE',
          detail: key,
        });
      }
    });

    it('takes an older version’s lectern pages as this version keeps them, and does not refuse the file', () => {
      // Written by v1.19.5, where the ison of Βαρύς was held on Ζω and Πλ. Β΄'s on Νη: Γα and Πα were choices then.
      const store = 'learn_byzantine_music_lectern_pages';
      const key = `lectern_pages_${'a'.repeat(64)}`;
      const pages = (...assignments: string[]) => `{"schemaVersion":1,"assignments":[${assignments.join(',')}]}`;
      const page = (index: number, mode: string, ison = '') =>
        `{"pageIndex":${index},"mode":"${mode}","shiftMoria":2${ison}}`;
      const ison = (phthong: string, octave: number) => `,"ison":{"phthong":"${phthong}","octave":${octave}}`;
      const old = pages(
        page(0, 'varys', ison('GA', 0)),
        page(1, 'varys', ison('NI', 1)),
        page(2, 'varys', ison('DI', 0)),
        page(3, 'plagal_second', ison('PA', 0)),
        page(4, 'first'),
      );
      const today = pages(
        page(0, 'varys'),
        page(1, 'varys', ison('NI', 0)),
        page(2, 'varys', ison('DI', 0)),
        page(3, 'plagal_second'),
        page(4, 'first'),
      );
      const { changes } = accepted(fileWith([store, key, entry('STRING', old)]));
      expect([...changes.values()].map((values) => [...values])).toEqual([[[key, today]]]);

      // What no version writes is still refused: another layout, a φθόγγος off the ladder, a shift out of range.
      const refused = [
        old.replaceAll(',', ', '),
        pages(page(1, 'first'), page(0, 'first')),
        pages(page(0, 'varys', ison('NI', 7))),
        pages(page(0, 'varys', ison('GA', 0)).replace(':2,', ':400,')),
        pages(),
      ];
      for (const text of refused) {
        expect(decodeLearningData(fileWith([store, key, entry('STRING', text)])), text).toEqual({
          accepted: false,
          reason: 'BAD_VALUE',
          detail: key,
        });
      }
    });

    it('rejects the whole file for a key that stays on each device, or one this version does not know', () => {
      const notImportable: [string, string, unknown][] = [
        ['learn_byzantine_music_notes', 'notes_folder_tree_uri', entry('STRING', 'content://x')],
        ['learn_byzantine_music_settings', 'app_language_onboarding_completed', entry('BOOLEAN', true)],
        ['learn_byzantine_music_device', 'notifications_permission_asked', entry('BOOLEAN', true)],
        ['learn_byzantine_music_settings', 'a_setting_of_a_newer_build', entry('BOOLEAN', true)],
        ['recording_analysis_settings', 'recording:content://x/1.flac|expected', entry('STRING', 'NI')],
        ['recording_analysis_settings', 'hymn:ninth:01|expected', entry('STRING', 'NI')],
        ['eight_modes_base_shift_prefs', 'mode_base_shift_moria_ninth', entry('INT', 1)],
        ['eight_modes_base_shift_prefs', 'voice_range_offered', entry('BOOLEAN', true)],
        ['eight_modes_base_shift_prefs', 'eight_modes_tour_shown', entry('BOOLEAN', true)],
      ];
      for (const one of notImportable) {
        expect(decodeLearningData(fileWith(one)), one[1]).toEqual({
          accepted: false,
          reason: 'NOT_IMPORTABLE',
          detail: one[1],
        });
      }
      expect(decodeLearningData(fileWith(['some_other_app_prefs', 'x', entry('INT', 1)]))).toEqual({
        accepted: false,
        reason: 'NOT_IMPORTABLE',
        detail: 'some_other_app_prefs',
      });
    });
  });

  describe('what the import writes', () => {
    it('carries only the keys in the file', () => {
      const file = fileWith(
        ['learn_byzantine_music_settings', 'app_font_step', entry('INT', 80)],
        ['eight_modes_base_shift_prefs', 'mode_base_shift_moria_first', entry('INT', 2)],
      );
      expect(accepted(file).changes).toEqual(
        changesOf({ SETTINGS: { app_font_step: 80 }, EIGHT_MODES: { mode_base_shift_moria_first: 2 } }),
      );
    });

    it('keeps importing a version 1 file', () => {
      const version1 = `{
        "schemaVersion": 1,
        "exportedAt": 1758800000000,
        "appVersion": "1.17.0",
        "stores": {
          "learn_byzantine_music_settings": {
            "app_font_step": {"type": "INT", "value": 100},
            "favorite_topic_ids": {"type": "STRING_SET", "value": ["first_mode"]},
            "metronome_vibrate": {"type": "BOOLEAN", "value": false}
          },
          "eight_modes_base_shift_prefs": {
            "mode_base_shift_moria_second": {"type": "INT", "value": -4}
          }
        }
      }`;
      expect(accepted(version1).changes).toEqual(
        changesOf({
          SETTINGS: { app_font_step: 100, favorite_topic_ids: new Set(['first_mode']), metronome_vibrate: false },
          EIGHT_MODES: { mode_base_shift_moria_second: -4 },
        }),
      );
    });

    it('stores each value as the move of the native data does', () => {
      expect(toStoredString(80)).toBe('80');
      expect(toStoredString(false)).toBe('false');
      expect(toStoredString(new Set(['b', 'a']))).toBe('["a","b"]');
      expect(toStoredString('NI,PA')).toBe('NI,PA');
    });
  });

  describe('what the confirmation dialog lists', () => {
    it('lists each kind of change once, with how many', () => {
      expect(learningDataSummary(accepted(everything()).changes)).toEqual([
        { item: 'FONT_SIZE', count: 1 },
        { item: 'LANGUAGE', count: 1 },
        { item: 'THEME', count: 1 },
        { item: 'METRONOME', count: 4 },
        { item: 'FAVOURITES', count: 2 },
        { item: 'PROGRESS', count: 3 },
        { item: 'PRACTICE', count: 2 },
        { item: 'SELECTED_MODE', count: 1 },
        { item: 'TIMBRE', count: 1 },
        { item: 'ISON_BACKGROUND', count: 1 },
        { item: 'BASE_SHIFT', count: 3 },
        { item: 'GLOBAL_BASE_SHIFT', count: 1 },
        { item: 'RECORDING_FORMAT', count: 1 },
        { item: 'ANALYSIS', count: 2 },
        { item: 'TRAINER_EXERCISES', count: 2 },
        { item: 'TRAINER_LAST_MELODY', count: 1 },
        { item: 'EAR_TRAINER_SCORES', count: 2 },
        { item: 'EAR_TRAINER_LEVEL', count: 1 },
        { item: 'LECTERN_PAGES', count: 2 },
      ]);
    });

    it('suggests a file name with the app and the date', () => {
      expect(suggestedLearningDataFileName('2026-09-26')).toBe('LearnByzantineMusic-learning-data-2026-09-26.json');
    });
  });

  describe('the native legacy theme', () => {
    it('keeps «system» from an older file, so the theme settles it as for an app updated in place', () => {
      const file = fileWith(['learn_byzantine_music_settings', 'app_theme_mode', entry('STRING', 'system')]);
      expect(accepted(file).changes).toEqual(changesOf({ SETTINGS: { app_theme_mode: 'system' } }));
    });
  });
});
