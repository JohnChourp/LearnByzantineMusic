import { signal } from '@angular/core';

import type { ToneTimbreName } from './tone-voice';
import type { IsonUnder, TouchTones } from './touch-tones';

/**
 * An απήχημα as it plays, for the «8 Ήχοι» page and the lectern's bar: its φθόγγοι one by one on the touch tones, and
 * the syllable that is heard. Over an ison a tone leaves the phone well after it is asked for (0.37 s over the page's
 * own on the owner's phone, ClickUp 1amndjnxxwj), so its syllable lights when it is heard, not when it is asked for.
 */
export class ApichimaRun {
  /** From the press until its last syllable is no longer heard. */
  readonly playing = signal(false);
  /** The syllable that is heard, or -1. */
  readonly index = signal(-1);

  private readonly timers = new Set<ReturnType<typeof setTimeout>>();
  /** Each play and end moves it, so an answer of the background service that comes later lights nothing. */
  private session = 0;

  /** [pageIson]: the ison that the page itself sounds; [background]: the one that the phone's service sounds. */
  constructor(
    private readonly tones: Pick<TouchTones, 'start' | 'stop'>,
    private readonly pageIson: { readonly sounds: boolean },
    private readonly background: { readonly playing: () => unknown },
  ) {}

  /**
   * Plays [frequencies], [stepMs] each; one that plays gives way to it. The [timbre], and who sounds the ison, are asked
   * at each step, as both can change on the way.
   */
  play(frequencies: readonly number[], stepMs: number, timbre: () => ToneTimbreName): void {
    this.clearTimers();
    this.playing.set(true);
    const session = ++this.session;
    let lag = 0;
    let lit = -1;
    // A slow output's light must not come after the next one's: the ison may go off, and the phone's player is quick.
    const light = (index: number): void => {
      if (index <= lit) return;
      lit = index;
      this.index.set(index);
    };
    const lightIn = (ms: number, index: number): void => {
      lag = ms;
      this.after(ms, () => light(index));
    };
    const step = (index: number): void => {
      if (index >= frequencies.length) {
        this.tones.stop();
        this.after(lag, () => this.end());
        return;
      }
      const heardIn = this.tones.start(frequencies[index], timbre(), this.under());
      if (typeof heardIn === 'number') lightIn(heardIn, index);
      else void heardIn.then((ms) => session === this.session && lightIn(ms, index));
      this.after(stepMs, () => step(index + 1));
    };
    step(0);
  }

  /** Ends it at once, if it plays. */
  stop(): void {
    if (!this.playing()) return;
    this.tones.stop();
    this.end();
  }

  private under(): IsonUnder {
    if (this.pageIson.sounds) return 'page';
    return this.background.playing() ? 'background' : null;
  }

  private end(): void {
    this.session++;
    this.clearTimers();
    this.playing.set(false);
    this.index.set(-1);
  }

  private after(ms: number, action: () => void): void {
    if (!(ms > 0)) {
      action();
      return;
    }
    const timer = setTimeout(() => {
      this.timers.delete(timer);
      action();
    }, ms);
    this.timers.add(timer);
  }

  private clearTimers(): void {
    this.timers.forEach((timer) => clearTimeout(timer));
    this.timers.clear();
  }
}
