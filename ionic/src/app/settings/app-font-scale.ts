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

/**
 * Android 14's non-linear font scaling (`FontScaleConverterFactory`, android-36.1 sources), which the native app gets
 * from the platform: above 1.04× large letters grow less than small ones, so a title keeps to one line. Only the
 * scales the steps reach have their table here; the others scale linearly, as the platform does at 1× and below.
 */
const CURVE_SP: readonly number[] = [8, 10, 12, 14, 18, 20, 24, 30, 100];
const CURVES: Readonly<Record<number, readonly number[]>> = {
  1.1: [8.8, 11, 13.2, 15.6, 19.2, 21.2, 24.8, 30, 100],
  1.2: [9.6, 12, 14.4, 17.2, 20.4, 22.4, 25.6, 30, 100],
};

/** `FontScaleConverterImpl.convertSpToDp`: a straight line between the table's points, from 0 below its first. */
export function spToPx(sp: number, scale: number, nonLinear = true): number {
  const curve = nonLinear ? CURVES[scale] : undefined;
  if (!curve) return sp * scale;
  const last = CURVE_SP.length - 1;
  if (sp >= CURVE_SP[last]) return (sp * curve[last]) / CURVE_SP[last];
  const upper = CURVE_SP.findIndex((it) => it >= sp);
  const [fromSp, fromPx] = upper === 0 ? [0, 0] : [CURVE_SP[upper - 1], curve[upper - 1]];
  return fromPx + ((sp - fromSp) * (curve[upper] - fromPx)) / (CURVE_SP[upper] - fromSp);
}

/** The native app has the curves from Android 14 on, so an older Android scales linearly; iOS follows Android 14. */
export function usesNonLinearFontScaling(userAgent: string): boolean {
  const android = /Android (\d+)/.exec(userAgent);
  return !android || Number(android[1]) >= 14;
}

/** The sp sizes the styles use, each as `--lbm-sp-<size>` (`theme/typography.scss`). */
export const STYLED_SP_SIZES: readonly number[] = Array.from({ length: 33 }, (_, i) => i + 8);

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

  /** Sizes every rem on the page by [step], and each styled sp size by the platform's curve (`spToPx`). */
  apply(step: number): void {
    const scale = fontStepToScale(step);
    const nonLinear = usesNonLinearFontScaling(this.document.defaultView?.navigator.userAgent ?? '');
    const px = (sp: number) => `${Math.round(spToPx(sp, scale, nonLinear) * 100) / 100}px`;
    const root = this.document.documentElement.style;
    root.fontSize = px(BASE_FONT_SIZE_PX);
    for (const sp of STYLED_SP_SIZES) {
      root.setProperty(`--lbm-sp-${sp}`, px(sp));
    }
  }
}
