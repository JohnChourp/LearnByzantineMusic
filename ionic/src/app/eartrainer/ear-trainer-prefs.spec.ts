import { TestBed } from '@angular/core/testing';

import { EAR_TRAINER_LEVELS } from '../logic/eartrainer/ear-trainer';
import { EMPTY_CHROA_SCORES, recordChroaAnswer } from '../logic/eartrainer/ear-trainer-chroa';
import { recordAnswer } from '../logic/eartrainer/ear-trainer-scores';
import { modeOf } from '../logic/music/mode';
import { NATIVE_PREF_KEYS, SETTINGS_GROUP, groupOfStore } from '../prefs/app-prefs';
import { AppPrefStores } from '../prefs/pref-stores';
import type { KeyValueStore } from '../settings/app-language';

import {
  EAR_TRAINER_CHROA_SCORES_KEY,
  EAR_TRAINER_LEVEL_KEY,
  EAR_TRAINER_SCORES_KEY,
  EarTrainerPrefs,
} from './ear-trainer-prefs';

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

describe('EarTrainerPrefs (native EarTrainerStore)', () => {
  function prefs(initial: Record<string, string> = {}): { prefs: EarTrainerPrefs; data: Record<string, string> } {
    const store = memoryStore(initial);
    const service = TestBed.inject(EarTrainerPrefs);
    service.useStore(store);
    return { prefs: service, data: store.data };
  }

  it('keeps the native names, in the preferences that backups keep', () => {
    for (const name of [EAR_TRAINER_SCORES_KEY, EAR_TRAINER_LEVEL_KEY]) {
      const key = NATIVE_PREF_KEYS.find((k) => k.name === name);
      expect(key?.store).toBe('EAR_TRAINER');
      expect(groupOfStore(key!.store)).toBe('CapacitorStorage');
    }
  });

  it('reads and writes the settings file, which backups keep', async () => {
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
      set: ({ key, value }) => {
        calls.push(`set ${key}=${value}`);
        return Promise.resolve();
      },
    });
    const service = TestBed.inject(EarTrainerPrefs);
    await service.level();
    await service.saveLevel(EAR_TRAINER_LEVELS[1]);
    expect(calls).toEqual([
      `configure ${SETTINGS_GROUP}`,
      `get ${EAR_TRAINER_LEVEL_KEY}`,
      `set ${EAR_TRAINER_LEVEL_KEY}=all`,
    ]);
  });

  it('reads a missing or unknown level as the first, and saves a level by its key', async () => {
    expect((await prefs().prefs.level()).key).toBe('kyrioi');
    expect((await prefs({ [EAR_TRAINER_LEVEL_KEY]: 'hard' }).prefs.level()).key).toBe('kyrioi');
    expect((await prefs({ [EAR_TRAINER_LEVEL_KEY]: 'all' }).prefs.level()).key).toBe('all');

    const { prefs: service, data } = prefs();
    await service.saveLevel(EAR_TRAINER_LEVELS[2]);
    expect(data[EAR_TRAINER_LEVEL_KEY]).toBe('all_without_ison');
    expect((await service.level()).key).toBe('all_without_ison');
  });

  it('reads no scores as none, and keeps scores in the native JSON', async () => {
    expect((await prefs().prefs.scores()).size).toBe(0);
    const { prefs: service, data } = prefs();
    await service.saveScores(recordAnswer(new Map(), modeOf('third'), true));
    expect(data[EAR_TRAINER_SCORES_KEY]).toBe(
      '{"schemaVersion":1,"modes":[{"mode":"third","answered":1,"correct":1}]}',
    );
    expect((await service.scores()).get('THIRD')).toEqual({ answered: 1, correct: 1 });
  });

  it('keeps the χρόα scores on the phone only, apart from the ήχος scores (1amndjnu39p)', async () => {
    const key = NATIVE_PREF_KEYS.find((k) => k.name === EAR_TRAINER_CHROA_SCORES_KEY);
    expect(key?.store).toBe('EAR_TRAINER');
    expect(key?.export).toBe('NO');
    const { prefs: service, data } = prefs({ [EAR_TRAINER_SCORES_KEY]: 'kept' });
    expect((await service.chroaScores()).size).toBe(0);
    const scores = recordChroaAnswer(EMPTY_CHROA_SCORES, 'KLITON', true);
    await service.saveChroaScores(scores);
    expect(data[EAR_TRAINER_CHROA_SCORES_KEY]).toBe(
      '{"schemaVersion":1,"chroai":[{"chroa":"KLITON","answered":1,"correct":1}]}',
    );
    expect(data[EAR_TRAINER_SCORES_KEY]).toBe('kept');
    expect(await service.chroaScores()).toEqual(scores);
  });
});
