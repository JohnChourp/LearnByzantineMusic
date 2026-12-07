import { TestBed } from '@angular/core/testing';

import type { KeyValueStore } from '../settings/app-language';

import { MetronomePrefs } from './metronome-prefs';

function memoryStore(initial: Record<string, string> = {}): KeyValueStore & { data: Record<string, string> } {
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

describe('MetronomePrefs (native MetronomePrefs)', () => {
  const prefs = (store: KeyValueStore): MetronomePrefs => {
    const service = TestBed.inject(MetronomePrefs);
    service.useStore(store);
    return service;
  };

  it('reads the default tempo and switches when nothing is stored', async () => {
    const service = prefs(memoryStore());
    expect(await service.savedBpm()).toBe(80);
    expect(await service.savedOptions()).toEqual({ vibrate: true, silent: false, foot: false });
  });

  it('keeps the native names, so a moved phone keeps its metronome', async () => {
    const store = memoryStore({
      metronome_bpm: '110',
      metronome_vibrate: 'false',
      metronome_silent: 'true',
      metronome_foot_mode: 'true',
    });
    const service = prefs(store);
    expect(await service.savedBpm()).toBe(110);
    expect(await service.savedOptions()).toEqual({ vibrate: false, silent: true, foot: true });
    await service.saveBpm(64);
    await service.saveOptions({ vibrate: true, silent: false, foot: false });
    expect(store.data).toEqual({
      metronome_bpm: '64',
      metronome_vibrate: 'true',
      metronome_silent: 'false',
      metronome_foot_mode: 'false',
    });
  });

  it('clamps the tempo on read and on write', async () => {
    const store = memoryStore({ metronome_bpm: '300' });
    const service = prefs(store);
    expect(await service.savedBpm()).toBe(160);
    await service.saveBpm(5);
    expect(store.data['metronome_bpm']).toBe('40');
    store.data['metronome_bpm'] = 'not a number';
    expect(await service.savedBpm()).toBe(80);
  });
});
