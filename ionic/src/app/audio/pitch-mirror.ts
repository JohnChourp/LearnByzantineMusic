import { Injectable, NgZone, inject, signal } from '@angular/core';

import { SILENCE_RMS } from '../logic/music/intonation-profile';

import { AudioPocEngine } from './audio-poc-engine';

/**
 * The microphone of «Πού είμαι», ported from the native `EightModesActivity` and its `TrainerPitchEngine` (ClickUp
 * 1amndjntq9b). The gate (02) found the WebView's microphone and YIN as exact as the native ones. [heard] is the raw
 * frequency, not a φθόγγος: the page reads it against the mode's own ladder. Quieter than the native silence floor
 * is nothing heard, so hiss never becomes a note. A refusal, or a microphone that will not open, sets [denied].
 */
@Injectable({ providedIn: 'root' })
export class PitchMirror {
  private readonly engine = inject(AudioPocEngine);
  private readonly zone = inject(NgZone);
  readonly heard = signal<number | null>(null);
  readonly denied = signal(false);
  private unsubscribe?: () => void;
  /** Each start and stop moves it, so a start that a later one replaced hands nothing on. */
  private session = 0;
  /** A start is the latest call: a replaced start leaves the shared microphone open for it. */
  private wanted = false;

  async start(): Promise<boolean> {
    const token = ++this.session;
    this.wanted = true;
    try {
      await this.engine.startMic();
    } catch {
      if (token === this.session) this.denied.set(true);
      return false;
    }
    if (token !== this.session) {
      // A microphone that opened after a stop is closed again at once; a newer start keeps it.
      if (!this.wanted) this.engine.stopMic();
      return false;
    }
    this.denied.set(false);
    this.unsubscribe?.();
    this.unsubscribe = this.engine.onPitch((event) => {
      if (event.type !== 'pitch') return;
      const frequency = event.rms >= SILENCE_RMS && event.frequency > 0 ? event.frequency : null;
      this.zone.run(() => this.heard.set(frequency));
    });
    return true;
  }

  /** Releases the microphone, not only pauses it: held in the background it would be denied to every other app. */
  stop(): void {
    this.session++;
    this.wanted = false;
    this.unsubscribe?.();
    this.unsubscribe = undefined;
    this.engine.stopMic();
    this.heard.set(null);
  }
}
