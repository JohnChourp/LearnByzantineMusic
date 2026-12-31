import { Injectable, NgZone, inject, signal } from '@angular/core';
import { Capacitor } from '@capacitor/core';
import { Subject } from 'rxjs';

import { AppPrefStores } from '../prefs/pref-stores';

import { AudioPocEngine } from './audio-poc-engine';
import {
  type BackgroundIsonOpen,
  type BackgroundIsonPlugin,
  type BackgroundIsonRequest,
  BackgroundIsonNative,
} from './native/background-ison';

/** Asked once per install, on this phone only, as the native `AppNotifications.markPermissionAsked`. */
export const NOTIFICATIONS_ASKED_KEY = 'notifications_permission_asked';

/**
 * The page's side of «Συνέχισε στο παρασκήνιο» (ClickUp 1amndjntq9b, PR 6b): what the background ison sounds now
 * ([playing], followed while the app lives, so a page opened over it shows it), the platform's refusals, and the
 * notification's ways into the app ([opens]). Only on a phone ([available]): a browser has no background.
 */
@Injectable({ providedIn: 'root' })
export class BackgroundIson {
  private readonly zone = inject(NgZone);
  private readonly stores = inject(AppPrefStores);
  /** The plugin; replaced in tests. */
  native: BackgroundIsonPlugin = BackgroundIsonNative;
  available = Capacitor.isNativePlatform();

  readonly playing = signal<BackgroundIsonRequest | null>(null);
  /** The platform would not let the service play: the page plays the ison itself. */
  readonly refusals = new Subject<void>();
  readonly opens = new Subject<BackgroundIsonOpen>();
  private connected = false;

  /** Listens to the service, once for the app's life. */
  connect(): void {
    if (!this.available || this.connected) return;
    this.connected = true;
    const inZone =
      <T>(next: (value: T) => void) =>
      (value: T): void =>
        this.zone.run(() => next(value));
    void this.native
      .addListener(
        'change',
        inZone((event) => this.playing.set(event.playing)),
      )
      .catch(() => undefined);
    void this.native.addListener('refused', () => this.zone.run(() => this.refusals.next())).catch(() => undefined);
    void this.native
      .addListener(
        'open',
        inZone((event) => this.opens.next(event)),
      )
      .catch(() => undefined);
    void this.native.current().then(
      inZone(({ playing }) => this.playing.set(playing)),
      () => undefined,
    );
  }

  /** What sounds now, for a page that opens over it; null in a browser. */
  async current(): Promise<BackgroundIsonRequest | null> {
    if (!this.available) return null;
    try {
      return (await this.native.current()).playing;
    } catch {
      return null;
    }
  }

  /** Starts or moves the ison; false when it could not even start, and the page then plays it itself. */
  async play(request: BackgroundIsonRequest): Promise<boolean> {
    try {
      return (await this.native.play(request)).started;
    } catch {
      return false;
    }
  }

  stop(): void {
    void this.native.stop().catch(() => undefined);
  }

  /** A tone over the sounding ison, in its own player; in how many ms it is heard, or null when no ison sounds there. */
  async tone(frequency: number): Promise<number | null> {
    try {
      const { heardInMs } = await this.native.tone({ frequency });
      // As the page's own output: a delay past the limit is a mistake of the phone's, and counts as none.
      return heardInMs !== null && heardInMs > AudioPocEngine.LONGEST_LAG_MS ? 0 : heardInMs;
    } catch {
      return null;
    }
  }

  /** That tone fades out; the ison plays on. */
  endTone(): void {
    void this.native.endTone().catch(() => undefined);
  }

  /** The option turned off: silent, and even a stopped notification goes. */
  forget(): void {
    void this.native.forget().catch(() => undefined);
  }

  /** Asks to show the ison's notification, once per install; a «no» only hides it. */
  async askNotificationsOnce(): Promise<void> {
    const store = this.stores.device;
    if ((await store.get({ key: NOTIFICATIONS_ASKED_KEY })).value === 'true') return;
    // Marked before the prompt, so it is never asked twice.
    await store.set({ key: NOTIFICATIONS_ASKED_KEY, value: 'true' });
    await this.native.askNotifications().catch(() => undefined);
  }
}
