import { TestBed } from '@angular/core/testing';

import { NATIVE_PREF_KEYS } from '../prefs/app-prefs';
import type { KeyValueStore } from '../settings/app-language';

import {
  EightModesPrefs,
  GLOBAL_BASE_SHIFT_KEY,
  ISON_IN_BACKGROUND_KEY,
  SELECTED_MODE_KEY,
  SELECTED_TIMBRE_KEY,
  TOUR_SHOWN_KEY,
  VOICE_RANGE_OFFERED_KEY,
  baseShiftKey,
  chroaKey,
  phthoraKey,
  secondScaleKey,
} from './eight-modes-prefs';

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

describe('EightModesPrefs (native EightModesActivity)', () => {
  function prefs(initial: Record<string, string> = {}): { prefs: EightModesPrefs; data: Record<string, string> } {
    const store = memoryStore(initial);
    const service = TestBed.inject(EightModesPrefs);
    service.useStore(store);
    return { prefs: service, data: store.data };
  }

  it('keeps the native names', () => {
    const names = NATIVE_PREF_KEYS.map((key) => key.name);
    expect(names).toContain(SELECTED_MODE_KEY);
    expect(names).toContain(SELECTED_TIMBRE_KEY);
    expect(names).toContain(GLOBAL_BASE_SHIFT_KEY);
    expect(names).toContain(VOICE_RANGE_OFFERED_KEY);
    expect(names).toContain(TOUR_SHOWN_KEY);
    expect(names).toContain(ISON_IN_BACKGROUND_KEY);
    expect(names).toContain('mode_base_shift_moria_<modeKey>');
    expect(baseShiftKey('plagal_second')).toBe('mode_base_shift_moria_plagal_second');
  });

  it('keeps a φθορά with its φθόγγος per mode, and reads an empty or broken one as none (1amndjnwyan, 04.5)', async () => {
    expect(NATIVE_PREF_KEYS.map((key) => key.name)).toContain('eight_modes_phthora_<modeKey>');
    const { prefs: p, data } = prefs({ [phthoraKey('third')]: 'THIRD:GA' });
    expect(await p.savedPhthora('first')).toBeNull();
    expect(await p.savedPhthora('third')).toBeNull();
    await p.savePhthora('first', { phthora: 'DIATONIC_NI', on: 'GA' });
    expect(data['eight_modes_phthora_first']).toBe('DIATONIC_NI:GA');
    expect(await p.savedPhthora('first')).toEqual({ phthora: 'DIATONIC_NI', on: 'GA' });
    expect(await p.savedPhthora('fourth')).toBeNull();
    await p.savePhthora('first', null);
    expect(await p.savedPhthora('first')).toBeNull();
  });

  it('keeps a χρόα per mode, and reads an empty or unknown one as none (1amndjnu38p, 02.4)', async () => {
    expect(NATIVE_PREF_KEYS.map((key) => key.name)).toContain('eight_modes_chroa_<modeKey>');
    const { prefs: p, data } = prefs({ [chroaKey('third')]: 'SOMETHING' });
    expect(await p.savedChroa('first')).toBeNull();
    expect(await p.savedChroa('third')).toBeNull();
    await p.saveChroa('first', 'KLITON');
    expect(data['eight_modes_chroa_first']).toBe('KLITON');
    expect(await p.savedChroa('first')).toBe('KLITON');
    expect(await p.savedChroa('fourth')).toBeNull();
    await p.saveChroa('first', null);
    expect(await p.savedChroa('first')).toBeNull();
  });

  it('keeps the second scale per mode, off until it is chosen (1amndjnwyb3, 8, 55, 56)', async () => {
    expect(NATIVE_PREF_KEYS.map((key) => key.name)).toContain('eight_modes_second_scale_<modeKey>');
    const { prefs: p, data } = prefs({ [secondScaleKey('varys')]: 'true' });
    expect(await p.onSecondScale('varys')).toBe(true);
    expect(await p.onSecondScale('plagal_second')).toBe(false);
    await p.saveSecondScale('plagal_second', true);
    await p.saveSecondScale('varys', false);
    expect(data['eight_modes_second_scale_plagal_second']).toBe('true');
    expect(await p.onSecondScale('varys')).toBe(false);
  });

  it('reads the defaults from an empty store', async () => {
    const { prefs: p } = prefs();
    expect(await p.savedModeKey()).toBeNull();
    expect(await p.savedTimbre()).toBe('CLEAN');
    expect(await p.savedBaseShift('first')).toBe(0);
    expect(await p.globalShift()).toBe(0);
  });

  it('writes what the native app reads, and clamps the shifts both ways', async () => {
    const { prefs: p, data } = prefs({ [baseShiftKey('third')]: '90', [GLOBAL_BASE_SHIFT_KEY]: '-50' });
    expect(await p.savedBaseShift('third')).toBe(36);
    expect(await p.globalShift()).toBe(-36);
    await p.saveBaseShift('first', -40);
    await p.saveModeKey('varys');
    await p.saveTimbre('CRYSTAL');
    expect(data).toMatchObject({
      [baseShiftKey('first')]: '-36',
      [SELECTED_MODE_KEY]: 'varys',
      [SELECTED_TIMBRE_KEY]: 'CRYSTAL',
    });
  });

  it('tells a mode with no stored shift from one at 0, for the Melody Trainer, and clamps a stored one', async () => {
    const { prefs: p } = prefs({
      [baseShiftKey('first')]: '0',
      [baseShiftKey('third')]: '90',
      [baseShiftKey('varys')]: 'x',
    });
    expect(await p.storedBaseShift('second')).toBeNull();
    expect(await p.storedBaseShift('first')).toBe(0);
    expect(await p.storedBaseShift('third')).toBe(36);
    expect(await p.storedBaseShift('varys')).toBe(0);
  });

  it('falls back to the clean timbre on a name it does not know', async () => {
    const { prefs: p } = prefs({ [SELECTED_TIMBRE_KEY]: 'LOUD' });
    expect(await p.savedTimbre()).toBe('CLEAN');
  });

  it('keeps the first-run flags as the native booleans', async () => {
    const { prefs: p, data } = prefs({ [VOICE_RANGE_OFFERED_KEY]: 'true' });
    expect(await p.voiceTestOffered()).toBe(true);
    expect(await p.tourShown()).toBe(false);
    await p.markTourShown();
    expect(data[TOUR_SHOWN_KEY]).toBe('true');
    expect(await p.tourShown()).toBe(true);
  });

  it('keeps «Συνέχισε στο παρασκήνιο» off until it is turned on', async () => {
    const { prefs: p, data } = prefs({});
    expect(await p.isonInBackground()).toBe(false);
    await p.saveIsonInBackground(true);
    expect(data[ISON_IN_BACKGROUND_KEY]).toBe('true');
    expect(await p.isonInBackground()).toBe(true);
  });
});
