import { TestBed } from '@angular/core/testing';

import {
  AppFontScale,
  DEFAULT_FONT_STEP,
  FONT_STEPS,
  FONT_STEP_KEY,
  fontStepFromStored,
  fontStepToScale,
  normalizeFontStep,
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
    expect(document.documentElement.style.fontSize).toBe('19.2px');
    fonts.apply(20);
    expect(document.documentElement.style.fontSize).toBe('12.8px');
  });

  it('starts at 1× when the saved step cannot be read', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    fonts.useStore({ get: () => Promise.reject(new Error('store')), set: () => Promise.resolve() });
    await expect(fonts.applySaved()).resolves.toBe(60);
    expect(document.documentElement.style.fontSize).toBe('16px');
  });
});
