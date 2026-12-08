import { Injectable, inject } from '@angular/core';

import { AudioPocEngine } from '../audio/audio-poc-engine';
import { SILENCE_RMS, WINDOW_MS } from '../logic/music/intonation-profile';

/** One window the microphone heard: its pitch in Hz, or null for silence, and when it was captured, in ms. */
export interface MicFrame {
  readonly frequency: number | null;
  /** On the audio clock, as [TrainerMic.nowMillis]. */
  readonly atMillis: number;
}

/** How a start ended: listening, refused, a microphone that would not open, or a stop that came first. */
export type MicStart = 'listening' | 'denied' | 'unavailable' | 'stopped';

/**
 * The worklet posts a window every half window. The native engine reads one window after another, so one window in
 * two is taken: the first at least three quarters of a window after the last one taken.
 */
const FRAME_GAP_MILLIS = WINDOW_MS * 0.75;

/**
 * The Trainer's microphone, ported from the native `TrainerPitchEngine` (ClickUp 1amndjntq9c). It hands on one frame a
 * window, with the time the window was captured: a busy page cannot make an on-time note late. Quieter than the native
 * silence floor is no pitch. Unlike `PitchMirror`, it tells a refusal from a microphone that will not open, and it
 * reports a microphone lost while listening, as natively.
 */
@Injectable({ providedIn: 'root' })
export class TrainerMic {
  private readonly engine = inject(AudioPocEngine);
  /** Each start and stop moves it, so a start a later call overtook hands nothing on. */
  private session = 0;
  /** The latest call was a start: the microphone is open, or opening, for it. */
  private wanted = false;
  private detach: (() => void)[] = [];

  /** Opens the microphone; from then on [onFrame] gets each frame and [onLost] runs if the microphone is lost. */
  async start(onFrame: (frame: MicFrame) => void, onLost: () => void): Promise<MicStart> {
    this.unlisten();
    const token = ++this.session;
    this.wanted = true;
    try {
      await this.engine.startMic();
    } catch (error) {
      if (token !== this.session) return 'stopped';
      this.wanted = false;
      return error instanceof DOMException && (error.name === 'NotAllowedError' || error.name === 'SecurityError')
        ? 'denied'
        : 'unavailable';
    }
    if (token !== this.session) {
      // A microphone that opened after a stop is closed again at once; a newer start keeps it.
      if (!this.wanted) this.engine.stopMic();
      return 'stopped';
    }
    let last = Number.NEGATIVE_INFINITY;
    this.detach = [
      this.engine.onPitch((event) => {
        if (event.type !== 'pitch') return;
        const atMillis = event.contextTime * 1000;
        if (atMillis - last < FRAME_GAP_MILLIS) return;
        last = atMillis;
        onFrame({ frequency: event.rms >= SILENCE_RMS && event.frequency > 0 ? event.frequency : null, atMillis });
      }),
      this.engine.onMicLost(() => {
        this.stop();
        onLost();
      }),
    ];
    return 'listening';
  }

  /** Releases the microphone, not only pauses it: held, it would be denied to every other app. */
  stop(): void {
    this.session++;
    this.unlisten();
    if (!this.wanted) return;
    this.wanted = false;
    this.engine.stopMic();
  }

  /** Now on the audio clock, in ms: what [MicFrame.atMillis] counts in. NaN before the audio starts. */
  nowMillis(): number {
    const context = this.engine.ctx;
    return context ? context.currentTime * 1000 : Number.NaN;
  }

  private unlisten(): void {
    this.detach.forEach((stop) => stop());
    this.detach = [];
  }
}
