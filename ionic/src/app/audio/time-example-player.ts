import { Injectable, NgZone, inject } from '@angular/core';

import type { RhythmCue } from '../logic/music/rhythm-timeline';

import { AudioPocEngine } from './audio-poc-engine';

export interface TimeExampleListener {
  /** Note [note] starts, sounding or a rest. */
  onNote(note: number): void;
  /** χρόνος [beat] is counted, with its click. */
  onBeat(beat: number): void;
  /** The example played to its end. */
  onFinished(): void;
}

/** The two voices the notes take in turn, so a repeated ίσον is heard as separate notes, each with its attack. */
const VOICES = ['time-example-a', 'time-example-b'] as const;

/**
 * Plays the notes, rests and clicks of a «Χαρακτήρες Χρόνου» example and reports the sounding note and the counted
 * χρόνος, ported from the native `TimeExamplePlayer` (ClickUp 1amndjntq9b). Every cue fires at one origin plus its own
 * offset, never "after the last one", so nothing adds up. A session number, checked before every cue, makes [stop]
 * final: nothing from a stopped example sounds or lights up after it. [play] stops the example before it.
 */
@Injectable({ providedIn: 'root' })
export class TimeExamplePlayer {
  private readonly engine = inject(AudioPocEngine);
  private readonly zone = inject(NgZone);
  private session = 0;
  private timers: ReturnType<typeof setTimeout>[] = [];

  async play(cues: readonly RhythmCue[], listener: TimeExampleListener): Promise<void> {
    this.stop();
    if (cues.length === 0) return;
    const token = this.session;
    let context: AudioContext;
    try {
      context = await this.engine.ensureStarted();
    } catch {
      // No audio here: the example ends at once rather than lighting up in silence forever.
      if (token === this.session) listener.onFinished();
      return;
    }
    if (token !== this.session) return;
    const origin = performance.now();
    let sounded = 0;
    for (const cue of cues) {
      let action: () => void;
      switch (cue.type) {
        case 'sound': {
          const voice = VOICES[sounded % VOICES.length];
          const previous = VOICES[(sounded + 1) % VOICES.length];
          sounded++;
          action = () => {
            this.engine.startTone(voice, cue.frequencyHz, 'SOFT');
            this.engine.stopTone(previous);
            listener.onNote(cue.note);
          };
          break;
        }
        case 'silence':
          action = () => {
            VOICES.forEach((voice) => this.engine.stopTone(voice));
            listener.onNote(cue.note);
          };
          break;
        case 'click':
          action = () => {
            this.engine.scheduleClick(context.currentTime, cue.accented);
            listener.onBeat(cue.beat);
          };
          break;
        case 'end':
          action = () => {
            VOICES.forEach((voice) => this.engine.stopTone(voice));
            this.timers = [];
            listener.onFinished();
          };
          break;
      }
      const delay = Math.max(0, origin + cue.atMillis - performance.now());
      this.timers.push(
        setTimeout(() => {
          if (token === this.session) this.zone.run(action);
        }, delay),
      );
    }
  }

  /** Stops at once: no note, click or callback of the example can come after it. Idempotent. */
  stop(): void {
    this.session++;
    this.timers.forEach((timer) => clearTimeout(timer));
    this.timers = [];
    VOICES.forEach((voice) => this.engine.stopTone(voice));
  }
}
