import { Injectable, inject } from '@angular/core';
import { Capacitor } from '@capacitor/core';

import { AudioPocEngine } from './audio-poc-engine';
import { TouchTonePlayer, type TouchTonePlayerPlugin } from './native/touch-tone-player';
import { type ToneTimbreName, isPlayable } from './tone-voice';

/** The voice the touch tones use in the browser's worklet. */
export const TOUCH_VOICE = 'touch';

/**
 * Who plays a touch on the «8 Ήχοι» ladder (ClickUp 1amndjntq9b): the native [TouchTonePlayer] in the app, as gate 02
 * decided, and the Web Audio worklet in a browser, where there is no native side. One tone at a time, as the native
 * `PhthongTonePlayer`: a start replaces the tone before it.
 */
@Injectable({ providedIn: 'root' })
export class TouchTones {
  private readonly engine = inject(AudioPocEngine);
  private native: TouchTonePlayerPlugin | null = Capacitor.isNativePlatform() ? TouchTonePlayer : null;
  /** Each start and stop moves it, so a browser start still waiting for its context is dropped by a later stop. */
  private session = 0;

  /** For tests: play through [player], as on a phone, or through the worklet with null. */
  useNative(player: TouchTonePlayerPlugin | null): void {
    this.native = player;
  }

  start(frequency: number, timbre: ToneTimbreName): void {
    if (!isPlayable(frequency)) return;
    const token = ++this.session;
    if (this.native) {
      void this.native.start({ frequency, timbre }).catch(() => undefined);
      return;
    }
    void this.engine.ensureStarted().then(
      () => {
        if (token === this.session) this.engine.startTone(TOUCH_VOICE, frequency, timbre);
      },
      () => undefined,
    );
  }

  stop(): void {
    this.session++;
    if (this.native) {
      void this.native.stop().catch(() => undefined);
      return;
    }
    if (this.engine.ctx) this.engine.stopTone(TOUCH_VOICE);
  }

  /** The page has left: nothing sounds, and the native stream closes. */
  close(): void {
    this.stop();
    if (this.native) void this.native.close().catch(() => undefined);
  }
}
