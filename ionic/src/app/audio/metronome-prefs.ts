import { Injectable, inject } from '@angular/core';

import { AppPrefStores } from '../prefs/pref-stores';
import type { KeyValueStore } from '../settings/app-language';

import { DEFAULT_METRONOME_OPTIONS, type MetronomeOptions } from './metronome-beats';
import { DEFAULT_BPM, clampBpm } from './metronome-schedule';

/** The native `AppPrefs` names, frozen: the move from the native app keeps them. */
export const METRONOME_BPM_KEY = 'metronome_bpm';
export const METRONOME_VIBRATE_KEY = 'metronome_vibrate';
export const METRONOME_SILENT_KEY = 'metronome_silent';
export const METRONOME_FOOT_KEY = 'metronome_foot_mode';

/**
 * The metronome's tempo and its three switches, ported from the native `MetronomePrefs` (ClickUp 1amndjntq9b). The
 * tempo is clamped on read as well as on write, so a value an older build stored cannot push the slider out of range.
 */
@Injectable({ providedIn: 'root' })
export class MetronomePrefs {
  private store: KeyValueStore = inject(AppPrefStores).settings;

  /** For tests: read and write [store] instead of the device's preferences. */
  useStore(store: KeyValueStore): void {
    this.store = store;
  }

  async savedBpm(): Promise<number> {
    const stored = Number.parseInt((await this.store.get({ key: METRONOME_BPM_KEY })).value ?? '', 10);
    return clampBpm(Number.isFinite(stored) ? stored : DEFAULT_BPM);
  }

  async saveBpm(bpm: number): Promise<void> {
    await this.store.set({ key: METRONOME_BPM_KEY, value: String(clampBpm(bpm)) });
  }

  async savedOptions(): Promise<MetronomeOptions> {
    const flag = async (key: string, fallback: boolean): Promise<boolean> => {
      const value = (await this.store.get({ key })).value;
      return value === null ? fallback : value === 'true';
    };
    return {
      vibrate: await flag(METRONOME_VIBRATE_KEY, DEFAULT_METRONOME_OPTIONS.vibrate),
      silent: await flag(METRONOME_SILENT_KEY, DEFAULT_METRONOME_OPTIONS.silent),
      foot: await flag(METRONOME_FOOT_KEY, DEFAULT_METRONOME_OPTIONS.foot),
    };
  }

  async saveOptions(options: MetronomeOptions): Promise<void> {
    await this.store.set({ key: METRONOME_VIBRATE_KEY, value: String(options.vibrate) });
    await this.store.set({ key: METRONOME_SILENT_KEY, value: String(options.silent) });
    await this.store.set({ key: METRONOME_FOOT_KEY, value: String(options.foot) });
  }
}
