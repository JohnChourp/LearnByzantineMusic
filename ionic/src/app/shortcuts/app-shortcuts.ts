import { DOCUMENT, Injectable, NgZone, inject } from '@angular/core';
import { Capacitor } from '@capacitor/core';
import { NavController } from '@ionic/angular';
import { TranslocoService } from '@jsverse/transloco';
import { firstValueFrom } from 'rxjs';

import { type AppShortcutItem, type AppShortcutsPlugin, AppShortcutsNative } from '../audio/native/app-shortcuts';
import { EIGHT_MODES_ROUTE, ISON_AT_BASE } from '../learning/lesson-screens';
import { AppRecordings } from '../recordings/app-recordings';
import { isCapturing } from '../recordings/recordings-view';
import { closeOverlays } from '../theme/open-overlays';

/**
 * The language of the shortcuts' labels, as Android picks the native `shortcuts.xml`'s strings: by the device's
 * languages, not the one chosen in the app. Only English has its own resources (`values-en`), so it wins wherever
 * the device lists it, even second; otherwise the default, Greek.
 */
export function shortcutLanguage(deviceLanguages: readonly string[]): 'el' | 'en' {
  return deviceLanguages.some((it) => it.toLowerCase().startsWith('en')) ? 'en' : 'el';
}

/** The native shortcut ids. Android declares them in `res/xml/shortcuts.xml`, so one pinned before the update still opens. */
export const NEW_RECORDING_SHORTCUT = 'new_recording';
export const ISON_SHORTCUT = 'ison';

/** The shortcuts in the native order, with their string keys and iOS symbols. */
const SHORTCUTS = [
  {
    id: NEW_RECORDING_SHORTCUT,
    short: 'shortcut_new_recording_short',
    long: 'shortcut_new_recording_long',
    symbol: 'mic',
  },
  { id: ISON_SHORTCUT, short: 'shortcut_ison_short', long: 'shortcut_ison_long', symbol: 'music.note' },
] as const;

/**
 * The app icon's shortcuts (ClickUp 1amndjntq9b, PR 7), as the native ones:
 *
 * - «Νέα ηχογράφηση» opens «Ηχογραφήσεις» ready to record. It does not start recording by itself: a long-press that
 *   began capturing audio would be a surprise, and the microphone may still need asking for.
 * - «Ίσο» opens «8 Ήχοι» on the last mode and its base shift, with the ison sounding on its base. It only plays.
 *   While a recording runs it opens the page silent: the microphone would take the ison into the recording.
 *
 * On the iPhone they are published at every start, in the device's language (`shortcutLanguage`). Android declares its
 * own in `res/xml/shortcuts.xml`, as the native app does, and picks the language itself.
 */
@Injectable({ providedIn: 'root' })
export class AppShortcuts {
  private readonly zone = inject(NgZone);
  private readonly nav = inject(NavController);
  private readonly transloco = inject(TranslocoService);
  private readonly document = inject(DOCUMENT);
  private readonly recordings = inject(AppRecordings);
  /** The plugin; replaced in tests. */
  native: AppShortcutsPlugin = AppShortcutsNative;
  available = Capacitor.isNativePlatform();
  platform = Capacitor.getPlatform();

  /** Opens the page of the shortcut chosen, and on the iPhone publishes them, once for the app's life. */
  connect(): void {
    if (!this.available) return;
    void this.native
      .addListener('open', (event) => this.zone.run(() => void this.open(event.id)))
      .catch(() => undefined);
    if (this.platform === 'android') return;
    void this.items()
      .then((items) => this.native.publish({ items }))
      .catch(() => undefined);
  }

  /** The labels in the device's language; if its strings cannot be read, in the language shown, never none. */
  async items(): Promise<AppShortcutItem[]> {
    let lang: string = shortcutLanguage(await this.deviceLanguages());
    try {
      await firstValueFrom(this.transloco.load(lang));
    } catch (error) {
      console.error('The shortcut labels could not be read; using the language shown.', error);
      lang = this.transloco.getActiveLang();
    }
    const t = (key: string): string => this.transloco.translate(key, {}, lang);
    return SHORTCUTS.map((s) => ({ id: s.id, shortLabel: t(s.short), longLabel: t(s.long), symbol: s.symbol }));
  }

  /**
   * The device's languages in its order. On iOS the page sees only the first (WKWebView), so a device listing Greek
   * then English would get Greek labels where Android gives English: the plugin reads the whole list there.
   */
  private async deviceLanguages(): Promise<readonly string[]> {
    if (this.platform === 'ios') {
      try {
        return (await this.native.languages()).languages;
      } catch {
        // An older build without the method: the page's list.
      }
    }
    return this.document.defaultView?.navigator.languages ?? [];
  }

  /** The page of shortcut [id]; an unknown id (an older version's) opens nothing. */
  async open(id: string): Promise<void> {
    if (id === NEW_RECORDING_SHORTCUT) {
      closeOverlays(this.document);
      await this.nav.navigateForward('/recordings');
    } else if (id === ISON_SHORTCUT) {
      const opened = String(Date.now());
      const queryParams: Record<string, string> = (await this.recording())
        ? { opened }
        : { ison: ISON_AT_BASE, opened };
      closeOverlays(this.document);
      await this.nav.navigateForward(EIGHT_MODES_ROUTE, { queryParams });
    }
  }

  /** Whether a recording is being captured (recording or paused); a state that cannot be read counts as none. */
  private async recording(): Promise<boolean> {
    if (!this.recordings.available) return false;
    try {
      return isCapturing((await this.recordings.plugin.getState()).phase);
    } catch {
      return false;
    }
  }
}
