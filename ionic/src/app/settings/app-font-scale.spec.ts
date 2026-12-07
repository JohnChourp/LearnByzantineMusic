import { TestBed } from '@angular/core/testing';

import {
  AppFontScale,
  DEFAULT_FONT_STEP,
  FONT_STEPS,
  FONT_STEP_KEY,
  fontStepFromStored,
  fontStepToScale,
  normalizeFontStep,
  spToPx,
  usesNonLinearFontScaling,
} from './app-font-scale';

/** The native `AppFontScale` (ClickUp 1amndjntq98), and the size it gives the page. */
describe('the font step', () => {
  it('has the native steps, key and default', () => {
    expect(FONT_STEPS).toEqual([20, 40, 60, 80, 100]);
    expect(DEFAULT_FONT_STEP).toBe(60);
    expect(FONT_STEP_KEY).toBe('app_font_step');
  });

  it('takes the nearest step, the lower one on a tie', () => {
    expect(normalizeFontStep(0)).toBe(20);
    expect(normalizeFontStep(29)).toBe(20);
    expect(normalizeFontStep(30)).toBe(20);
    expect(normalizeFontStep(31)).toBe(40);
    expect(normalizeFontStep(70)).toBe(60);
    expect(normalizeFontStep(500)).toBe(100);
    expect(normalizeFontStep(Number.NaN)).toBe(60);
  });

  it('scales from 0.8 to 1.2', () => {
    expect(FONT_STEPS.map(fontStepToScale)).toEqual([0.8, 0.9, 1, 1.1, 1.2]);
  });

  it('reads what is stored, and the default for anything else', () => {
    expect(fontStepFromStored('80')).toBe(80);
    expect(fontStepFromStored('85')).toBe(80);
    expect(fontStepFromStored(null)).toBe(60);
    expect(fontStepFromStored('')).toBe(60);
    expect(fontStepFromStored('big')).toBe(60);
  });
});

/** Android 14's `FontScaleConverterFactory` tables, which the native app's letters follow above 1.04×. */
describe('spToPx', () => {
  it('gives the table’s own values at its points', () => {
    expect(spToPx(14, 1.2)).toBeCloseTo(17.2);
    expect(spToPx(24, 1.2)).toBeCloseTo(25.6);
    expect(spToPx(20, 1.1)).toBeCloseTo(21.2);
  });

  it('draws a straight line between the points, from 0 below the first, and keeps the last ratio past the end', () => {
    expect(spToPx(16, 1.2)).toBeCloseTo(18.8);
    expect(spToPx(26, 1.2)).toBeCloseTo(27.0667, 3);
    expect(spToPx(4, 1.2)).toBeCloseTo(4.8);
    expect(spToPx(120, 1.2)).toBeCloseTo(120);
  });

  it('is linear at 1× and below, and where the platform has no curves', () => {
    expect(spToPx(26, 1)).toBe(26);
    expect(spToPx(26, 0.8)).toBeCloseTo(20.8);
    expect(spToPx(26, 1.2, false)).toBeCloseTo(31.2);
  });

  it('follows the curves from Android 14, and on iOS', () => {
    expect(usesNonLinearFontScaling('Mozilla/5.0 (Linux; Android 15; motorola edge 40 neo)')).toBe(true);
    expect(usesNonLinearFontScaling('Mozilla/5.0 (Linux; Android 13; Pixel 6)')).toBe(false);
    expect(usesNonLinearFontScaling('Mozilla/5.0 (iPhone; CPU iPhone OS 27_2 like Mac OS X)')).toBe(true);
  });
});

describe('AppFontScale', () => {
  let values: Map<string, string>;
  let fonts: AppFontScale;

  beforeEach(() => {
    values = new Map();
    fonts = TestBed.inject(AppFontScale);
    fonts.useStore({
      get: ({ key }) => Promise.resolve({ value: values.get(key) ?? null }),
      set: ({ key, value }) => {
        values.set(key, value);
        return Promise.resolve();
      },
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    document.documentElement.style.fontSize = '';
  });

  it('stores a normalized step, as a string', async () => {
    await fonts.save(95);
    expect(values.get(FONT_STEP_KEY)).toBe('100');
  });

  it('sizes the page by the saved step', async () => {
    values.set(FONT_STEP_KEY, '100');
    await expect(fonts.applySaved()).resolves.toBe(100);
    // 16 sp at 1.2× on Android 14's curve, and a title's 26 sp kept to 27.07 px rather than 31.2.
    expect(document.documentElement.style.fontSize).toBe('18.8px');
    expect(document.documentElement.style.getPropertyValue('--lbm-sp-26')).toBe('27.07px');
    fonts.apply(20);
    expect(document.documentElement.style.fontSize).toBe('12.8px');
    expect(document.documentElement.style.getPropertyValue('--lbm-sp-26')).toBe('20.8px');
  });

  it('starts at 1× when the saved step cannot be read', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    fonts.useStore({ get: () => Promise.reject(new Error('store')), set: () => Promise.resolve() });
    await expect(fonts.applySaved()).resolves.toBe(60);
    expect(document.documentElement.style.fontSize).toBe('16px');
  });
});
