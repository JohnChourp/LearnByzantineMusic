import { DOCUMENT, Injectable, inject, signal } from '@angular/core';
import { Capacitor, SystemBarType, SystemBars, SystemBarsStyle } from '@capacitor/core';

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
 * The page ground of the theme last painted, kept in the WebView's own storage, which `assets/boot/first-paint.js`
 * (loaded by `index.html`) reads synchronously, before any style loads: the device's preferences can only be read
 * once the app runs, and until then a dark theme would start on a white page. The native app avoids that flash with
 * `values-night`.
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

const NIGHT_XML_VARIABLES = paletteVariables(PALETTES.dark);

/**
 * The colours of the native screens drawn from XML colour resources rather than the app's palette: the theory page
 * (`TheoryTopicActivity`, and `ModeTheoryActivity` once its page is ported) and the pages menu
 * (`EightModesNavigation.showMenu`). Those resources have only a light set and a `values-night` one, which mirrors
 * the dark palette, and `BaseActivity` turns night on for both dark themes: under high contrast these screens keep
 * the dark palette (07 dark check, measured on the native app). Empty where they are drawn in the theme's own.
 * The calendar (`WeeklyModeCalendarScreen`) also reads XML colours, for the selected day, today and the dots; those
 * have a light value only, so its port draws them the same in every theme (`src/theme/_native-colors.scss`).
 */
export function xmlScreenVariables(mode: AppThemeMode): Readonly<Record<string, string>> {
  return mode === 'high_contrast' ? NIGHT_XML_VARIABLES : {};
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

/**
 * The overlays that stand for a native dialog window: the framework and Compose `AlertDialog`s and the pages
 * menu's `Dialog`. Popovers (Compose popups) and toasts are not dialog windows.
 */
export const DIALOG_OVERLAY_EVENTS = {
  open: ['ionAlertWillPresent', 'ionActionSheetWillPresent', 'ionModalWillPresent'],
  closed: ['ionAlertDidDismiss', 'ionActionSheetDidDismiss', 'ionModalDidDismiss'],
} as const;

/**
 * The style of the system bars' icons, `Dark` meaning light icons.
 *
 * - The theme: light icons on a dark theme and dark icons on the light one, wherever the page is drawn behind
 *   the bars. Where it is not, the bars keep the window's light ground, and light icons there would vanish.
 * - An open dialog on Android: light icons, whatever the theme, as natively. The dialog's window takes the bars
 *   and asks for no light bars, so the system draws light icons over the dimmed screen (07 re-check, measured
 *   on the native app). The dim covers the bars only where the page is drawn behind them.
 * - A bottom sheet (`.modal-sheet`) lies under the navigation bar with its own ground, undimmed: that bar keeps the
 *   theme's icons, and only the status bar is over the dim (`paintSystemBars`, ClickUp 1amndjnu38p).
 */
export function systemBarsStyle(dark: boolean, behindBars: boolean, dialogOpen: boolean): SystemBarsStyle {
  return (dark || dialogOpen) && behindBars ? SystemBarsStyle.Dark : SystemBarsStyle.Light;
}

@Injectable({ providedIn: 'root' })
export class AppTheme {
  private readonly document = inject(DOCUMENT);
  private store: KeyValueStore = inject(AppPrefStores).settings;
  private readonly painted = signal<AppThemeMode>(DEFAULT_THEME_MODE);
  /** The theme last painted by [apply]. */
  readonly mode = this.painted.asReadonly();
  /** The plugin; replaced in tests. */
  systemBars: Pick<typeof SystemBars, 'setStyle'> = SystemBars;
  private readonly openDialogs = new Set<EventTarget>();
  private watchingDialogs = false;
  private night = false;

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
    this.paint(mode);
    try {
      this.document.defaultView?.localStorage.setItem(PAGE_GROUND_HINT_KEY, PALETTES[paletteName(mode)].pageBg);
    } catch {
      // Without the hint the next launch only starts on the default ground; the theme itself is painted.
    }
    this.painted.set(mode);
    this.watchDialogs();
    void this.paintSystemBars();
  }

  /**
   * The lectern's night tint over the light theme: the whole screen on the dark palette while it is [on], the dialogs
   * and the system bars too, as the native `readerPalette`. The user's theme, [mode], does not change.
   */
  applyNight(on: boolean): void {
    const night = on && !isDarkMode(this.mode());
    if (night === this.night) return;
    this.night = night;
    this.paint(night ? 'dark' : this.mode());
    void this.paintSystemBars();
  }

  private paint(mode: AppThemeMode): void {
    const palette = PALETTES[paletteName(mode)];
    const root = this.document.documentElement;
    for (const [name, value] of Object.entries(paletteVariables(palette))) {
      root.style.setProperty(name, value);
    }
    root.classList.remove(...Object.values(THEME_CLASSES));
    root.classList.add(THEME_CLASSES[mode]);
    root.style.colorScheme = isDarkMode(mode) ? 'dark' : 'light';
    root.style.backgroundColor = palette.pageBg;
  }

  /** On Android, the bars' icons follow each dialog as it opens and once it is gone, as `systemBarsStyle` says. */
  private watchDialogs(): void {
    if (this.watchingDialogs || Capacitor.getPlatform() !== 'android') return;
    this.watchingDialogs = true;
    const repaint = (change: (dialog: EventTarget) => void) => (event: Event) => {
      if (!event.target) return;
      const [wasOpen, hadSheet] = [this.openDialogs.size > 0, this.sheetOpen()];
      change(event.target);
      if (wasOpen !== this.openDialogs.size > 0 || hadSheet !== this.sheetOpen()) void this.paintSystemBars();
    };
    for (const name of DIALOG_OVERLAY_EVENTS.open) {
      this.document.addEventListener(
        name,
        repaint((dialog) => this.openDialogs.add(dialog)),
      );
    }
    for (const name of DIALOG_OVERLAY_EVENTS.closed) {
      this.document.addEventListener(
        name,
        repaint((dialog) => this.openDialogs.delete(dialog)),
      );
    }
  }

  private sheetOpen(): boolean {
    return [...this.openDialogs].some((dialog) => dialog instanceof Element && dialog.matches('.modal-sheet'));
  }

  /** The system bars' icons for the theme and any open dialog (`systemBarsStyle`). */
  private async paintSystemBars(): Promise<void> {
    if (!Capacitor.isNativePlatform()) return;
    const behindBars = pageDrawnBehindSystemBars(
      Capacitor.getPlatform(),
      this.document.defaultView?.navigator.userAgent,
    );
    try {
      const dark = this.night || isDarkMode(this.mode());
      await this.systemBars.setStyle({ style: systemBarsStyle(dark, behindBars, this.openDialogs.size > 0) });
      if (this.sheetOpen()) {
        const style = systemBarsStyle(dark, behindBars, false);
        await this.systemBars.setStyle({ bar: SystemBarType.NavigationBar, style });
      }
    } catch (error) {
      console.error('The system bars could not be styled.', error);
    }
  }
}
