import { Injectable, inject } from '@angular/core';

import type { ToneTimbreName } from '../audio/tone-voice';
import { type ChroaName, chroaByName } from '../logic/modes/chroai';
import { type PhthoraPlacement, decodePhthora, encodePhthora } from '../logic/modes/phthorai';
import { BASE_SHIFT_DEFAULT_MORIA, clampBaseShift } from '../logic/music/base-shift';
import { AppPrefStores } from '../prefs/pref-stores';
import type { KeyValueStore } from '../settings/app-language';

/** The native `AppPrefs` names, frozen: the move from the native app keeps them. */
export const SELECTED_MODE_KEY = 'selected_mode_key';
export const SELECTED_TIMBRE_KEY = 'selected_tone_timbre';
export const GLOBAL_BASE_SHIFT_KEY = 'global_base_shift_moria';
export const VOICE_RANGE_OFFERED_KEY = 'voice_range_offered';
export const TOUR_SHOWN_KEY = 'eight_modes_tour_shown';
export const ISON_IN_BACKGROUND_KEY = 'ison_in_background';

/** `mode_base_shift_moria_<modeKey>`: renaming a mode key would silently reset a user's «Μεταφορά βάσης». */
export function baseShiftKey(modeKey: string): string {
  return `mode_base_shift_moria_${modeKey}`;
}

/** `eight_modes_chroa_<modeKey>`: the χρόα each mode shows (ClickUp 1amndjnu38p, decision 02.4). */
export function chroaKey(modeKey: string): string {
  return `eight_modes_chroa_${modeKey}`;
}

/** `eight_modes_phthora_<modeKey>`: the φθορά each mode shows, and where (ClickUp 1amndjnwyan). */
export function phthoraKey(modeKey: string): string {
  return `eight_modes_phthora_${modeKey}`;
}

/** `eight_modes_second_scale_<modeKey>`: the page shows the mode on its second scale (ClickUp 1amndjnwyb3, 8, 55, 56). */
export function secondScaleKey(modeKey: string): string {
  return `eight_modes_second_scale_${modeKey}`;
}

const TIMBRES: readonly ToneTimbreName[] = ['CLEAN', 'SOFT', 'CRYSTAL'];

/**
 * What the «8 Ήχοι» page keeps, ported from the native `EightModesActivity` (ClickUp 1amndjntq9b): the mode last
 * picked here, the timbre, each mode's own «Μεταφορά βάσης», χρόα or φθορά, and scale, and the voice's global shift it adds
 * to them all. Shifts are clamped on read as well as on write, so a value an older build stored cannot push the slider out of range.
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

  /**
   * The mode's own «Μεταφορά βάσης», or null when none is stored yet: the Melody Trainer then keeps the one a melody
   * was saved with (the native `liveShiftOf`).
   */
  async storedBaseShift(modeKey: string): Promise<number | null> {
    const { value } = await this.store.get({ key: baseShiftKey(modeKey) });
    return value === null ? null : shiftOf(value);
  }

  async saveBaseShift(modeKey: string, moria: number): Promise<void> {
    await this.store.set({ key: baseShiftKey(modeKey), value: String(clampBaseShift(moria)) });
  }

  /** The mode's χρόα, or null for none; a value no χρόα has reads as none. */
  async savedChroa(modeKey: string): Promise<ChroaName | null> {
    return chroaByName((await this.store.get({ key: chroaKey(modeKey) })).value)?.name ?? null;
  }

  /** None is stored as an empty value, which reads as none. */
  async saveChroa(modeKey: string, chroa: ChroaName | null): Promise<void> {
    await this.store.set({ key: chroaKey(modeKey), value: chroa ?? '' });
  }

  /** The mode's φθορά, or null for none; a value no φθορά has reads as none. */
  async savedPhthora(modeKey: string): Promise<PhthoraPlacement | null> {
    return decodePhthora((await this.store.get({ key: phthoraKey(modeKey) })).value);
  }

  async savePhthora(modeKey: string, phthora: PhthoraPlacement | null): Promise<void> {
    await this.store.set({ key: phthoraKey(modeKey), value: encodePhthora(phthora) });
  }

  /** The mode is shown on its second scale; its own until that is chosen. */
  async onSecondScale(modeKey: string): Promise<boolean> {
    return this.flag(secondScaleKey(modeKey));
  }

  async saveSecondScale(modeKey: string, second: boolean): Promise<void> {
    await this.store.set({ key: secondScaleKey(modeKey), value: String(second) });
  }

  /** Whether the page has offered «Βρες τη φωνή σου» by itself; set however the offer ended. */
  async voiceTestOffered(): Promise<boolean> {
    return this.flag(VOICE_RANGE_OFFERED_KEY);
  }

  async markVoiceTestOffered(): Promise<void> {
    await this.store.set({ key: VOICE_RANGE_OFFERED_KEY, value: 'true' });
  }

  /** Whether the first-run tour has been shown; set however it ended, finished or skipped. */
  async tourShown(): Promise<boolean> {
    return this.flag(TOUR_SHOWN_KEY);
  }

  async markTourShown(): Promise<void> {
    await this.store.set({ key: TOUR_SHOWN_KEY, value: 'true' });
  }

  /** «Συνέχισε στο παρασκήνιο»; off until turned on. */
  async isonInBackground(): Promise<boolean> {
    return this.flag(ISON_IN_BACKGROUND_KEY);
  }

  async saveIsonInBackground(on: boolean): Promise<void> {
    await this.store.set({ key: ISON_IN_BACKGROUND_KEY, value: String(on) });
  }

  /** The voice's global shift from «Βρες τη φωνή σου»; 0 until one is accepted. */
  async globalShift(): Promise<number> {
    return this.readShift(GLOBAL_BASE_SHIFT_KEY);
  }

  /** «Εφαρμογή» on the voice test's suggestion, as the native `GlobalShift.save`. */
  async saveGlobalShift(moria: number): Promise<void> {
    await this.store.set({ key: GLOBAL_BASE_SHIFT_KEY, value: String(clampBaseShift(moria)) });
  }

  private async flag(key: string): Promise<boolean> {
    return (await this.store.get({ key })).value === 'true';
  }

  private async readShift(key: string): Promise<number> {
    return shiftOf((await this.store.get({ key })).value);
  }
}

/** A stored shift, clamped; 0 for one that is not a number. */
function shiftOf(value: string | null): number {
  const stored = Number.parseInt(value ?? '', 10);
  return clampBaseShift(Number.isFinite(stored) ? stored : BASE_SHIFT_DEFAULT_MORIA);
}
