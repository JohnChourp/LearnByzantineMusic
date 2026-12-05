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
 * timbre restarts it, as a glide keeps the timbre it started with.
 */
@Injectable({ providedIn: 'root' })
export class PageIson {
  private readonly engine = inject(AudioPocEngine);
  private sounding: { frequency: number; timbre: ToneTimbreName } | null = null;
  /** Each change moves it, so a start still waiting for its context is dropped by a later change. */
  private session = 0;

  /** Holds [frequency] in [timbre], or silences the ison with null. */
  hold(frequency: number | null, timbre: ToneTimbreName): void {
    const token = ++this.session;
    if (frequency === null || !isPlayable(frequency)) {
      this.silence();
      return;
    }
    const before = this.sounding;
    this.sounding = { frequency, timbre };
    if (before && before.timbre === timbre) {
      if (before.frequency !== frequency) this.engine.retuneTone(ISON_VOICE, frequency);
      return;
    }
    void this.engine.ensureStarted().then(
      () => {
        if (token === this.session) this.engine.startTone(ISON_VOICE, frequency, timbre);
      },
      () => {
        if (token === this.session) this.sounding = null;
      },
    );
  }

  private silence(): void {
    if (this.sounding && this.engine.ctx) this.engine.stopTone(ISON_VOICE);
    this.sounding = null;
  }
}
