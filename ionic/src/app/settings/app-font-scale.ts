import { DOCUMENT, Injectable, inject } from '@angular/core';

import { AppPrefStores } from '../prefs/pref-stores';

import { type KeyValueStore } from './app-language';

/**
 * The size of the letters the user chose in Ρυθμίσεις, ported from the native `AppFontScale` (ClickUp 1amndjntq98),
 * under the native key `app_font_step`: five steps, 0.8× to 1.2×, 1× by default.
 *
 * As in the native app, the step replaces the device's own font size rather than multiplying it: the Android
 * `MainActivity` sets the WebView's text zoom to 100%, so the system setting never reaches the page.
 */
export const FONT_STEPS: readonly number[] = [20, 40, 60, 80, 100];
export const DEFAULT_FONT_STEP = 60;
export const FONT_STEP_KEY = 'app_font_step';

/** The root font size at 1×, in CSS pixels; Ionic's components are sized in rem, so they follow it. */
export const BASE_FONT_SIZE_PX = 16;

const FONT_SCALES: Readonly<Record<number, number>> = { 20: 0.8, 40: 0.9, 60: 1, 80: 1.1, 100: 1.2 };

/** `normalizeStep`: the nearest allowed step, the lower one on a tie, as `minByOrNull` keeps the first. */
export function normalizeFontStep(raw: number): number {
  if (!Number.isFinite(raw)) return DEFAULT_FONT_STEP;
  return FONT_STEPS.reduce((best, step) => (Math.abs(step - raw) < Math.abs(best - raw) ? step : best));
}

/** A stored value as a step: Preferences keeps strings, and anything unreadable is the default. */
export function fontStepFromStored(value: string | null | undefined): number {
  if (value === null || value === undefined || value.trim() === '') return DEFAULT_FONT_STEP;
  return normalizeFontStep(Number(value));
}

export function fontStepToScale(step: number): number {
  return FONT_SCALES[normalizeFontStep(step)];
}

@Injectable({ providedIn: 'root' })
export class AppFontScale {
  private readonly document = inject(DOCUMENT);
  private store: KeyValueStore = inject(AppPrefStores).settings;

  /** For tests: read and write [store] instead of the device's preferences. */
  useStore(store: KeyValueStore): void {
    this.store = store;
  }

  async savedStep(): Promise<number> {
    return fontStepFromStored((await this.store.get({ key: FONT_STEP_KEY })).value);
  }

  async save(step: number): Promise<void> {
    await this.store.set({ key: FONT_STEP_KEY, value: String(normalizeFontStep(step)) });
  }

  /** The saved step applied before the first screen, as `BaseActivity` wraps its context; on failure, 1×. */
  async applySaved(): Promise<number> {
    let step = DEFAULT_FONT_STEP;
    try {
      step = await this.savedStep();
    } catch (error) {
      console.error('The saved font size could not be read; using the default.', error);
    }
    this.apply(step);
    return step;
  }

  /** Sizes every rem on the page by [step]. */
  apply(step: number): void {
    this.document.documentElement.style.fontSize = `${BASE_FONT_SIZE_PX * fontStepToScale(step)}px`;
  }
}
