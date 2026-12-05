import { Injectable, inject } from '@angular/core';

import type { ToneTimbreName } from '../audio/tone-voice';
import { BASE_SHIFT_DEFAULT_MORIA, clampBaseShift } from '../logic/music/base-shift';
import { AppPrefStores } from '../prefs/pref-stores';
import type { KeyValueStore } from '../settings/app-language';

/** The native `AppPrefs` names, frozen: the move from the native app keeps them. */
export const SELECTED_MODE_KEY = 'selected_mode_key';
export const SELECTED_TIMBRE_KEY = 'selected_tone_timbre';
export const GLOBAL_BASE_SHIFT_KEY = 'global_base_shift_moria';

/** `mode_base_shift_moria_<modeKey>`: renaming a mode key would silently reset a user's «Μεταφορά βάσης». */
export function baseShiftKey(modeKey: string): string {
  return `mode_base_shift_moria_${modeKey}`;
}

const TIMBRES: readonly ToneTimbreName[] = ['CLEAN', 'SOFT', 'CRYSTAL'];

/**
 * What the «8 Ήχοι» page keeps, ported from the native `EightModesActivity` (ClickUp 1amndjntq9b): the mode last
 * picked here, the timbre, each mode's own «Μεταφορά βάσης», and the voice's global shift it adds to them all. Shifts
 * are clamped on read as well as on write, so a value an older build stored cannot push the slider out of range.
 */
@Injectable({ providedIn: 'root' })
export class EightModesPrefs {
  private store: KeyValueStore = inject(AppPrefStores).settings;

  /** For tests: read and write [store] instead of the device's preferences. */
  useStore(store: KeyValueStore): void {
    this.store = store;
  }

  async savedModeKey(): Promise<string | null> {
    return (await this.store.get({ key: SELECTED_MODE_KEY })).value;
  }

  async saveModeKey(modeKey: string): Promise<void> {
    await this.store.set({ key: SELECTED_MODE_KEY, value: modeKey });
  }

  async savedTimbre(): Promise<ToneTimbreName> {
    const stored = (await this.store.get({ key: SELECTED_TIMBRE_KEY })).value;
    return TIMBRES.find((timbre) => timbre === stored) ?? 'CLEAN';
  }

  async saveTimbre(timbre: ToneTimbreName): Promise<void> {
    await this.store.set({ key: SELECTED_TIMBRE_KEY, value: timbre });
  }

  async savedBaseShift(modeKey: string): Promise<number> {
    return this.readShift(baseShiftKey(modeKey));
  }

  async saveBaseShift(modeKey: string, moria: number): Promise<void> {
    await this.store.set({ key: baseShiftKey(modeKey), value: String(clampBaseShift(moria)) });
  }

  /** The voice's global shift from «Βρες τη φωνή σου»; 0 until one is accepted. */
  async globalShift(): Promise<number> {
    return this.readShift(GLOBAL_BASE_SHIFT_KEY);
  }

  private async readShift(key: string): Promise<number> {
    const stored = Number.parseInt((await this.store.get({ key })).value ?? '', 10);
    return clampBaseShift(Number.isFinite(stored) ? stored : BASE_SHIFT_DEFAULT_MORIA);
  }
}
