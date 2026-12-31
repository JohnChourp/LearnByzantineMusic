import { signal } from '@angular/core';

import type { ToneTimbreName } from './tone-voice';
import type { TouchTones } from './touch-tones';

/**
 * An απήχημα as it plays, for the «8 Ήχοι» page and the lectern's bar: its φθόγγοι one by one on the touch tones, and
 * the syllable that is heard. Over the page's own ison a tone leaves the phone well after it is asked for (0.37 s on
 * the owner's phone, ClickUp 1amndjnxxwj), so its syllable lights when it is heard, not when it is asked for.
 */
export class ApichimaRun {
  /** From the press until its last syllable is no longer heard. */
  readonly playing = signal(false);
  /** The syllable that is heard, or -1. */
  readonly index = signal(-1);

  private readonly timers = new Set<ReturnType<typeof setTimeout>>();

  constructor(private readonly tones: Pick<TouchTones, 'start' | 'stop'>) {}

  /**
   * Plays [frequencies], [stepMs] each; one that plays gives way to it. [timbre] and [overPageIson], whether the page's
   * own ison sounds, are asked at each step, as both can change on the way.
   */
  play(
    frequencies: readonly number[],
    stepMs: number,
    timbre: () => ToneTimbreName,
    overPageIson: () => boolean,
  ): void {
    this.clearTimers();
    this.playing.set(true);
    let lag = 0;
    let lit = -1;
    // A slow output's light must not come after the next one's: the ison may go off, and the phone's player is quick.
    const light = (index: number): void => {
      if (index <= lit) return;
      lit = index;
      this.index.set(index);
    };
    const step = (index: number): void => {
      if (index >= frequencies.length) {
        this.tones.stop();
        this.after(lag, () => this.end());
        return;
      }
      lag = this.tones.start(frequencies[index], timbre(), overPageIson());
      this.after(lag, () => light(index));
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

  private end(): void {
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
