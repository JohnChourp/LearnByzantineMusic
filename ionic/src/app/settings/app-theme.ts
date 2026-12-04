import { DOCUMENT, Injectable, inject } from '@angular/core';
import { Capacitor, SystemBars, SystemBarsStyle } from '@capacitor/core';

import { AppPrefStores } from '../prefs/pref-stores';
import { PALETTES, type PaletteName, paletteVariables } from '../theme/palette';

import { type KeyValueStore, LANGUAGE_ONBOARDING_COMPLETED_KEY } from './app-language';

/**
 * The theme the user chose in Ρυθμίσεις, ported from the native `AppThemeMode` (ClickUp 1amndjntq98), under
 * the native key `app_theme_mode`.
 *
 * - The user always chooses: light, dark or high contrast, and a new install starts light. The theme never
 *   follows the device by itself.
 * - `system` is what native v1.16.0–v1.17.3 stored for «Όπως η συσκευή», and what they meant when nothing was
 *   stored in an app already in use. It becomes, once, the light or dark the device shows at that moment, and
 *   the result is stored.
 */
export type AppThemeMode = 'light' | 'dark' | 'high_contrast';

export const THEME_MODES: readonly AppThemeMode[] = ['light', 'dark', 'high_contrast'];
export const DEFAULT_THEME_MODE: AppThemeMode = 'light';
export const LEGACY_FOLLOW_DEVICE = 'system';
export const THEME_MODE_KEY = 'app_theme_mode';

/**
 * The page ground of the theme last painted, kept in the WebView's own storage, which a script in `index.html`
 * reads synchronously, before any style loads: the device's preferences can only be read once the app runs, and
 * until then a dark theme would start on a white page. The native app avoids that flash with `values-night`.
 */
export const PAGE_GROUND_HINT_KEY = 'lbm-theme-page-ground';

/** The class on `<html>` for each mode, for styles that differ by more than a colour. */
export const THEME_CLASSES: Readonly<Record<AppThemeMode, string>> = {
  light: 'lbm-theme-light',
  dark: 'lbm-theme-dark',
  high_contrast: 'lbm-theme-high-contrast',
};

/** `fromStored`: an unknown stored value falls back rather than failing a launch. */
export function themeModeFromStored(value: string | null | undefined): AppThemeMode {
  return THEME_MODES.find((mode) => mode === value) ?? DEFAULT_THEME_MODE;
}

/** `resolve`: the choice [stored] stands for now. */
export function resolveThemeMode(stored: string | null, systemIsDark: boolean, appInUse: boolean): AppThemeMode {
  if (stored === LEGACY_FOLLOW_DEVICE || (stored === null && appInUse)) {
    return systemIsDark ? 'dark' : 'light';
  }
  return themeModeFromStored(stored);
}

export function isDarkMode(mode: AppThemeMode): boolean {
  return mode !== 'light';
}

export function paletteName(mode: AppThemeMode): PaletteName {
  return mode === 'high_contrast' ? 'highContrast' : mode;
}

/** The first Chromium version whose Android WebView Capacitor 8 draws edge to edge, under the system bars. */
export const EDGE_TO_EDGE_CHROMIUM = 140;

/**
 * Whether the page is drawn behind the system bars: always on iOS; on Android only from Chromium
 * {@link EDGE_TO_EDGE_CHROMIUM}, with `viewport-fit=cover` (`index.html`), as Capacitor's `SystemBars` documents.
 */
export function pageDrawnBehindSystemBars(platform: string, userAgent: string | undefined): boolean {
  if (platform === 'ios') return true;
  const chromium = Number(/Chrome\/(\d+)\./.exec(userAgent ?? '')?.[1] ?? 0);
  return platform === 'android' && chromium >= EDGE_TO_EDGE_CHROMIUM;
}

@Injectable({ providedIn: 'root' })
export class AppTheme {
  private readonly document = inject(DOCUMENT);
  private store: KeyValueStore = inject(AppPrefStores).settings;

  /** For tests: read and write [store] instead of the device's preferences. */
  useStore(store: KeyValueStore): void {
    this.store = store;
  }

  /** `saved`: the saved choice. The first read settles a legacy value, or nothing, and stores the result. */
  async savedMode(): Promise<AppThemeMode> {
    const stored = (await this.store.get({ key: THEME_MODE_KEY })).value;
    const appInUse = (await this.store.get({ key: LANGUAGE_ONBOARDING_COMPLETED_KEY })).value === 'true';
    const systemIsDark = this.document.defaultView?.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false;
    const mode = resolveThemeMode(stored, systemIsDark, appInUse);
    if (stored !== mode) await this.save(mode);
    return mode;
  }

  async save(mode: AppThemeMode): Promise<void> {
    await this.store.set({ key: THEME_MODE_KEY, value: mode });
  }

  /**
   * The saved theme painted before the first screen, as the native `BaseActivity` sets it before it inflates.
   * Whatever fails, the app still starts, in light.
   */
  async applySaved(): Promise<AppThemeMode> {
    let mode = DEFAULT_THEME_MODE;
    try {
      mode = await this.savedMode();
    } catch (error) {
      console.error('The saved theme could not be read; using light.', error);
    }
    this.apply(mode);
    return mode;
  }

  /**
   * Paints [mode]: the palette's CSS variables, the mode's class, the page ground under the system bars, the
   * browser's own colour scheme and, on a phone, the system bars' icons, as the native `paintSystemBars` does.
   */
  apply(mode: AppThemeMode): void {
    const palette = PALETTES[paletteName(mode)];
    const root = this.document.documentElement;
    for (const [name, value] of Object.entries(paletteVariables(palette))) {
      root.style.setProperty(name, value);
    }
    root.classList.remove(...Object.values(THEME_CLASSES));
    root.classList.add(THEME_CLASSES[mode]);
    root.style.colorScheme = isDarkMode(mode) ? 'dark' : 'light';
    root.style.backgroundColor = palette.pageBg;
    try {
      this.document.defaultView?.localStorage.setItem(PAGE_GROUND_HINT_KEY, palette.pageBg);
    } catch {
      // Without the hint the next launch only starts on the default ground; the theme itself is painted.
    }
    void this.paintSystemBars(isDarkMode(mode));
  }

  /**
   * Light icons on a dark theme, dark icons on the light one, on both bars, wherever the page is drawn behind
   * them. Where it is not (an Android WebView older than Chromium 140, which Capacitor embeds below the bars),
   * the bars keep the window's light ground, and light icons there would vanish: they stay dark.
   */
  private async paintSystemBars(dark: boolean): Promise<void> {
    if (!Capacitor.isNativePlatform()) return;
    const behindBars = pageDrawnBehindSystemBars(
      Capacitor.getPlatform(),
      this.document.defaultView?.navigator.userAgent,
    );
    try {
      await SystemBars.setStyle({ style: dark && behindBars ? SystemBarsStyle.Dark : SystemBarsStyle.Light });
    } catch (error) {
      console.error('The system bars could not be styled.', error);
    }
  }
}
