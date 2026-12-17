import { isSignal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Capacitor, SystemBarType, SystemBarsStyle } from '@capacitor/core';

import { PALETTES, paletteVariables } from '../theme/palette';

import { LANGUAGE_ONBOARDING_COMPLETED_KEY } from './app-language';
import {
  AppTheme,
  DEFAULT_THEME_MODE,
  LEGACY_FOLLOW_DEVICE,
  PAGE_GROUND_HINT_KEY,
  THEME_CLASSES,
  THEME_MODES,
  THEME_MODE_KEY,
  isDarkMode,
  pageDrawnBehindSystemBars,
  paletteName,
  resolveThemeMode,
  systemBarsStyle,
  themeModeFromStored,
  xmlScreenVariables,
} from './app-theme';

/** The native `AppThemeModeTest` (ClickUp 1amndjntq98), and the theme painted on the page. */
describe('the theme choice', () => {
  it('is light, dark or high contrast, spelled as the native app stores it', () => {
    expect(THEME_MODES).toEqual(['light', 'dark', 'high_contrast']);
    expect(LEGACY_FOLLOW_DEVICE).toBe('system');
    expect(THEME_MODE_KEY).toBe('app_theme_mode');
  });

  it('ignores the device once the user has chosen', () => {
    for (const mode of THEME_MODES) {
      for (const systemIsDark of [true, false]) {
        for (const appInUse of [true, false]) {
          expect(resolveThemeMode(mode, systemIsDark, appInUse)).toBe(mode);
        }
      }
    }
    expect(isDarkMode('dark')).toBe(true);
    expect(isDarkMode('high_contrast')).toBe(true);
    expect(isDarkMode('light')).toBe(false);
  });

  it('keeps what the device shows now for who followed it, or never chose in an app in use', () => {
    expect(resolveThemeMode('system', true, true)).toBe('dark');
    expect(resolveThemeMode('system', false, true)).toBe('light');
    expect(resolveThemeMode('system', true, false)).toBe('dark');
    expect(resolveThemeMode(null, true, true)).toBe('dark');
    expect(resolveThemeMode(null, false, true)).toBe('light');
  });

  it('starts a new install light, whatever the device shows', () => {
    expect(resolveThemeMode(null, true, false)).toBe('light');
    expect(resolveThemeMode(null, false, false)).toBe('light');
    expect(DEFAULT_THEME_MODE).toBe('light');
  });

  it('falls back to light on an unknown stored value', () => {
    expect(themeModeFromStored(null)).toBe('light');
    expect(themeModeFromStored('')).toBe('light');
    expect(resolveThemeMode('midnight', true, true)).toBe('light');
    for (const mode of THEME_MODES) expect(themeModeFromStored(mode)).toBe(mode);
  });

  it('paints each mode with its own palette', () => {
    expect(PALETTES[paletteName('light')]).toBe(PALETTES.light);
    expect(PALETTES[paletteName('dark')]).toBe(PALETTES.dark);
    expect(PALETTES[paletteName('high_contrast')]).toBe(PALETTES.highContrast);
  });

  it('keeps the screens on XML colours dark under high contrast, as native `values-night` does', () => {
    expect(xmlScreenVariables('light')).toEqual({});
    expect(xmlScreenVariables('dark')).toEqual({});
    expect(xmlScreenVariables('high_contrast')).toEqual(paletteVariables(PALETTES.dark));
  });
});

describe('the system bars', () => {
  const webView = (version: string) =>
    `Mozilla/5.0 (Linux; Android 15; Pixel 7 Build/AP4A; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/${version} Mobile Safari/537.36`;

  it('have the page behind them on iOS, and on Android from Chromium 140', () => {
    expect(pageDrawnBehindSystemBars('ios', undefined)).toBe(true);
    expect(pageDrawnBehindSystemBars('android', webView('140.0.7339.0'))).toBe(true);
    expect(pageDrawnBehindSystemBars('android', webView('124.0.6367.219'))).toBe(false);
    expect(pageDrawnBehindSystemBars('android', 'no version')).toBe(false);
    expect(pageDrawnBehindSystemBars('web', webView('150.0.0.0'))).toBe(false);
  });

  it('show light icons on a dark theme or over an open dialog, where the page is behind them', () => {
    expect(systemBarsStyle(false, true, false)).toBe(SystemBarsStyle.Light);
    expect(systemBarsStyle(true, true, false)).toBe(SystemBarsStyle.Dark);
    expect(systemBarsStyle(false, true, true)).toBe(SystemBarsStyle.Dark);
    expect(systemBarsStyle(true, true, true)).toBe(SystemBarsStyle.Dark);
    // On the window's light ground light icons would vanish, dialog or not.
    expect(systemBarsStyle(true, false, false)).toBe(SystemBarsStyle.Light);
    expect(systemBarsStyle(false, false, true)).toBe(SystemBarsStyle.Light);
  });
});

describe('AppTheme', () => {
  let values: Map<string, string>;
  let theme: AppTheme;

  beforeEach(() => {
    values = new Map();
    theme = TestBed.inject(AppTheme);
    theme.useStore({
      get: ({ key }) => Promise.resolve({ value: values.get(key) ?? null }),
      set: ({ key, value }) => {
        values.set(key, value);
        return Promise.resolve();
      },
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('stores light on a new install', async () => {
    await expect(theme.savedMode()).resolves.toBe('light');
    expect(values.get(THEME_MODE_KEY)).toBe('light');
  });

  it('settles a legacy value once, with the device as it is now', async () => {
    values.set(THEME_MODE_KEY, 'system');
    values.set(LANGUAGE_ONBOARDING_COMPLETED_KEY, 'true');
    vi.spyOn(window, 'matchMedia').mockReturnValue({ matches: true } as MediaQueryList);
    await expect(theme.savedMode()).resolves.toBe('dark');
    expect(values.get(THEME_MODE_KEY)).toBe('dark');
  });

  it('paints the saved mode on the page, and nothing of the mode before it', async () => {
    values.set(THEME_MODE_KEY, 'high_contrast');
    await theme.applySaved();
    const root = document.documentElement;
    expect(root.classList.contains(THEME_CLASSES.high_contrast)).toBe(true);
    expect(root.style.getPropertyValue('--lbm-page-bg')).toBe(PALETTES.highContrast.pageBg);
    expect(root.style.getPropertyValue('--ion-background-color')).toBe(PALETTES.highContrast.pageBg);
    expect(root.style.colorScheme).toBe('dark');
    expect(root.style.backgroundColor).toBe('rgb(0, 0, 0)');
    expect(localStorage.getItem(PAGE_GROUND_HINT_KEY)).toBe(PALETTES.highContrast.pageBg);
    // A signal, so a page on it follows a later change.
    expect(isSignal(theme.mode)).toBe(true);
    expect(theme.mode()).toBe('high_contrast');

    theme.apply('light');
    expect(theme.mode()).toBe('light');
    expect(root.classList.contains(THEME_CLASSES.high_contrast)).toBe(false);
    expect(root.classList.contains(THEME_CLASSES.light)).toBe(true);
    expect(root.style.getPropertyValue('--lbm-page-bg')).toBe(PALETTES.light.pageBg);
    expect(root.style.colorScheme).toBe('light');
    expect(localStorage.getItem(PAGE_GROUND_HINT_KEY)).toBe(PALETTES.light.pageBg);
  });

  it('darkens the light theme for the night tint, and gives it back', () => {
    const ground = () => document.documentElement.style.getPropertyValue('--lbm-page-bg');
    theme.apply('light');
    theme.applyNight(true);
    expect(ground()).toBe(PALETTES.dark.pageBg);
    expect(document.documentElement.classList.contains(THEME_CLASSES.dark)).toBe(true);
    // The user's theme is still the light one, now and at the next start.
    expect(theme.mode()).toBe('light');
    expect(localStorage.getItem(PAGE_GROUND_HINT_KEY)).toBe(PALETTES.light.pageBg);
    theme.applyNight(false);
    expect(ground()).toBe(PALETTES.light.pageBg);

    // A dark theme is dark already.
    theme.apply('high_contrast');
    theme.applyNight(true);
    expect(ground()).toBe(PALETTES.highContrast.pageBg);
    theme.applyNight(false);
    theme.apply('light');
  });

  it('over a bottom sheet keeps the theme’s icons on the navigation bar, which the sheet lies under (1amndjnu38p)', async () => {
    vi.spyOn(Capacitor, 'getPlatform').mockReturnValue('android');
    vi.spyOn(Capacitor, 'isNativePlatform').mockReturnValue(true);
    vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue('Mozilla/5.0 (Linux; Android 15) Chrome/159.0.0.0');
    /** The icons of each bar after every call so far. */
    const bars: Record<string, SystemBarsStyle> = {};
    theme.systemBars = {
      setStyle: ({ bar, style }) => {
        for (const each of bar ? [bar] : [SystemBarType.StatusBar, SystemBarType.NavigationBar]) bars[each] = style;
        return Promise.resolve();
      },
    };
    const settled = async (): Promise<SystemBarsStyle[]> => {
      await new Promise((resolve) => setTimeout(resolve));
      return [bars[SystemBarType.StatusBar], bars[SystemBarType.NavigationBar]];
    };
    const { Dark: light, Light: dark } = SystemBarsStyle;
    const modal = (className: string): HTMLElement => {
      const element = Object.assign(document.createElement('div'), { className });
      document.body.append(element);
      return element;
    };
    const tell = (element: HTMLElement, event: string): boolean =>
      element.dispatchEvent(new CustomEvent(event, { bubbles: true }));
    const dialog = modal('modal-default');
    const sheet = modal('modal-sheet');

    theme.apply('light');
    expect(await settled()).toEqual([dark, dark]);
    tell(dialog, 'ionModalWillPresent');
    expect(await settled()).toEqual([light, light]);
    tell(sheet, 'ionModalWillPresent');
    expect(await settled()).toEqual([light, dark]);
    tell(sheet, 'ionModalDidDismiss');
    expect(await settled()).toEqual([light, light]);
    tell(dialog, 'ionModalDidDismiss');
    expect(await settled()).toEqual([dark, dark]);

    theme.apply('dark');
    tell(sheet, 'ionModalWillPresent');
    expect(await settled()).toEqual([light, light]);
    tell(sheet, 'ionModalDidDismiss');
    theme.apply('light');
    dialog.remove();
    sheet.remove();
  });

  it('starts light when the saved theme cannot be read', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    theme.useStore({ get: () => Promise.reject(new Error('store')), set: () => Promise.resolve() });
    await expect(theme.applySaved()).resolves.toBe('light');
    expect(document.documentElement.classList.contains(THEME_CLASSES.light)).toBe(true);
  });
});
