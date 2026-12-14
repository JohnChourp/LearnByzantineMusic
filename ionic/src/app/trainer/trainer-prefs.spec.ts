import { TestBed } from '@angular/core/testing';

import { modeOf } from '../logic/music/mode';
import { ExerciseBook } from '../logic/trainer/exercise-book';
import { trainerMelody } from '../logic/trainer/trainer-melody';
import { trainerNote } from '../logic/trainer/trainer-note';
import { TrainerScale } from '../logic/trainer/trainer-scale';
import { NATIVE_PREF_KEYS, SETTINGS_GROUP, groupOfStore } from '../prefs/app-prefs';
import { AppPrefStores } from '../prefs/pref-stores';
import type { KeyValueStore } from '../settings/app-language';

import { TRAINER_EXERCISES_KEY, TRAINER_LAST_MELODY_KEY, TrainerPrefs } from './trainer-prefs';

/** A melody as the native app writes it (`trainer-codec.json`): two notes with syllables, Β΄ Ήχος, 133 bpm. */
const NATIVE_TEXT =
  '{"mode":"second","schemaVersion":1,"notes":[{"octave":0,"syllable":"Κύ","length":1,"phthong":"PA"},' +
  '{"octave":-1,"signs":["fraction","gorgo"],"syllable":"ρι","length":0.5,"phthong":"VOU"}],"baseShift":-4,"bpm":133}';

function memoryStore(initial: Record<string, string>): KeyValueStore & { data: Record<string, string> } {
  const data = { ...initial };
  return {
    data,
    get: ({ key }) => Promise.resolve({ value: key in data ? data[key] : null }),
    set: ({ key, value }) => {
      data[key] = value;
      return Promise.resolve();
    },
  };
}

describe('TrainerPrefs (native TrainerExerciseStore)', () => {
  function prefs(initial: Record<string, string> = {}): { prefs: TrainerPrefs; data: Record<string, string> } {
    const store = memoryStore(initial);
    const service = TestBed.inject(TrainerPrefs);
    service.useStore(store);
    return { prefs: service, data: store.data };
  }

  it('keeps the native names, in the preferences that backups keep', () => {
    for (const name of [TRAINER_LAST_MELODY_KEY, TRAINER_EXERCISES_KEY]) {
      const key = NATIVE_PREF_KEYS.find((k) => k.name === name);
      expect(key?.store).toBe('TRAINER');
      expect(groupOfStore(key!.store)).toBe('CapacitorStorage');
    }
  });

  it('reads and writes the settings file', async () => {
    const calls: string[] = [];
    TestBed.inject(AppPrefStores).usePreferences({
      remove: () => Promise.resolve(),
      keys: () => Promise.resolve({ keys: [] }),
      configure: ({ group }) => {
        calls.push(`configure ${group}`);
        return Promise.resolve();
      },
      get: ({ key }) => {
        calls.push(`get ${key}`);
        return Promise.resolve({ value: null });
      },
      set: ({ key }) => {
        calls.push(`set ${key}`);
        return Promise.resolve();
      },
    });
    const service = TestBed.inject(TrainerPrefs);
    await service.lastMelody();
    await service.saveLastMelody(trainerMelody());
    expect(calls).toEqual([
      `configure ${SETTINGS_GROUP}`,
      `get ${TRAINER_LAST_MELODY_KEY}`,
      `set ${TRAINER_LAST_MELODY_KEY}`,
    ]);
  });

  it('reads the melody the native app wrote, and none where there is none or it cannot be read', async () => {
    const melody = (await prefs({ [TRAINER_LAST_MELODY_KEY]: NATIVE_TEXT }).prefs.lastMelody())!;
    expect(melody.notes.map((n) => [n.phthong, n.octaveShift, n.baseDurationBeats, n.syllable])).toEqual([
      ['PA', 0, 1, 'Κύ'],
      ['VOU', -1, 0.5, 'ρι'],
    ]);
    expect([melody.bpm, melody.scale.mode?.key, melody.scale.baseShiftMoria]).toEqual([133, 'second', -4]);

    expect(await prefs().prefs.lastMelody()).toBeNull();
    expect(await prefs({ [TRAINER_LAST_MELODY_KEY]: '{"schemaVersion":2}' }).prefs.lastMelody()).toBeNull();
  });

  it('writes the native form, which reads back the same', async () => {
    const { prefs: service, data } = prefs();
    const melody = trainerMelody(
      [trainerNote('PA', 0, 1, [], 'Κύ'), trainerNote('VOU', -1, 0.5, [], 'ρι')],
      133,
      new TrainerScale(modeOf('second'), -4),
    );
    await service.saveLastMelody(melody);
    // The same fields as the native JSON; their order there is a hash map's, so only what they hold is compared.
    expect(JSON.parse(data[TRAINER_LAST_MELODY_KEY])).toEqual(
      JSON.parse(
        '{"mode":"second","schemaVersion":1,"notes":[{"octave":0,"syllable":"Κύ","length":1,"phthong":"PA"},' +
          '{"octave":-1,"syllable":"ρι","length":0.5,"phthong":"VOU"}],"baseShift":-4,"bpm":133}',
      ),
    );
    expect(await service.lastMelody()).toEqual(melody);
  });

  it('reads «Οι ασκήσεις μου» the native app wrote and writes them back the same; none where none are kept', async () => {
    const text = `{"schemaVersion":1,"exercises":[{"name":"Κύριε εκέκραξα","savedAt":1700000000000,"melody":${NATIVE_TEXT}}]}`;
    const { prefs: service, data } = prefs({ [TRAINER_EXERCISES_KEY]: text });
    const book = await service.exercises();
    expect(book.exercises.map((e) => [e.name, e.melody.bpm, e.melody.notes.length])).toEqual([
      ['Κύριε εκέκραξα', 133, 2],
    ]);
    await service.saveExercises(book);
    expect(ExerciseBook.decode(data[TRAINER_EXERCISES_KEY])).toEqual(book);
    expect(JSON.parse(data[TRAINER_EXERCISES_KEY]).exercises[0].savedAt).toBe(1700000000000);

    expect(await prefs().prefs.exercises()).toBe(ExerciseBook.EMPTY);
  });

  it('never writes over a list a newer app wrote', async () => {
    const newer = '{"schemaVersion":2,"exercises":[]}';
    const { prefs: service, data } = prefs({ [TRAINER_EXERCISES_KEY]: newer });
    const book = await service.exercises();
    expect(book.isNewerFormat).toBe(true);
    await service.saveExercises(book);
    expect(data[TRAINER_EXERCISES_KEY]).toBe(newer);
  });

  it('passes on a write that fails, for the page to report', async () => {
    const { prefs: service } = prefs();
    const failing = memoryStore({});
    failing.set = () => Promise.reject(new Error('full'));
    service.useStore(failing);
    await expect(service.saveLastMelody(trainerMelody())).rejects.toThrow('full');
    await expect(service.saveExercises(ExerciseBook.EMPTY)).rejects.toThrow('full');
  });
});
