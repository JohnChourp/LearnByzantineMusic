import { Injectable, inject } from '@angular/core';

import { AudioPocEngine } from './audio-poc-engine';
import { type ToneTimbreName, isPlayable } from './tone-voice';

/** The voice the page's ison uses in the worklet. */
export const ISON_VOICE = 'ison';

/**
 * The ison a page plays itself, ported from the drone of the native `EightModesActivity` (ClickUp 1amndjntq9b). The
 * gate (02) found the ison holds up in Web Audio, under the touch tones too, so it plays in the worklet: its own voice,
 * apart from the touch tones, so a touch never cuts it. A sounding ison is **moved** with a glide inside the same voice
 * (to another φθόγγος, by a shift, to a new ήχος), so it neither clicks nor gaps; only a silent one starts afresh. A new
 * timbre restarts it, as a glide keeps the timbre it started with; [ToneMixer] crosses the two over.
 */
@Injectable({ providedIn: 'root' })
export class PageIson {
  protected readonly voice: string = ISON_VOICE;
  private readonly engine = inject(AudioPocEngine);
  /** What the voice sounds now: set once its start is sent, so a pending start is never retuned. */
  private sounding: { frequency: number; timbre: ToneTimbreName } | null = null;
  /** Each change moves it, so a start still waiting for its context is dropped by a later change. */
  private session = 0;

  /** Whether this page's ison sounds in the worklet now. */
  get sounds(): boolean {
    return this.sounding !== null;
  }

  /** Holds [frequency] in [timbre], or silences the ison with null. */
  hold(frequency: number | null, timbre: ToneTimbreName): void {
    const token = ++this.session;
    if (frequency === null || !isPlayable(frequency)) {
      this.silence();
      return;
    }
    const before = this.sounding;
    if (before && before.timbre === timbre) {
      if (before.frequency !== frequency) this.engine.retuneTone(this.voice, frequency);
      this.sounding = { frequency, timbre };
      return;
    }
    // A silent ison, or a new timbre: a start, which the latest change makes with its own pitch.
    void this.engine.ensureStarted().then(
      () => {
        if (token !== this.session) return;
        this.engine.startTone(this.voice, frequency, timbre);
        this.sounding = { frequency, timbre };
      },
      () => undefined,
    );
  }

  private silence(): void {
    if (this.sounding && this.engine.ctx) this.engine.stopTone(this.voice);
    this.sounding = null;
  }
}
