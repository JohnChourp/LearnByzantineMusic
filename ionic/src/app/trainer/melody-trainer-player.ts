import { Injectable, NgZone, inject } from '@angular/core';

import { AudioPocEngine } from '../audio/audio-poc-engine';
import type { ToneTimbreName } from '../audio/tone-voice';
import { type PlannedNoteEvent, totalDurationMillis } from '../logic/trainer/playback-planner';

/** The two voices the notes take in turn, so one note fades while the next starts. */
export const MELODY_VOICES = ['melody-trainer-a', 'melody-trainer-b'] as const;

const TIMBRE: ToneTimbreName = 'SOFT';

/**
 * Plays a melody's schedule, ported from the native `MelodySequencePlayer.play` (ClickUp 1amndjntq9c). Every note
 * starts at one origin plus its own planned time, so nothing adds up. The notes take the two voices in turn: a note
 * starts on one while the note before it fades on the other. A session number, checked before every note, makes
 * [stop] final: nothing of a stopped melody sounds after it. [play] stops the one before it.
 */
@Injectable({ providedIn: 'root' })
export class MelodyTrainerPlayer {
  private readonly engine = inject(AudioPocEngine);
  private readonly zone = inject(NgZone);
  private session = 0;
  private timers: ReturnType<typeof setTimeout>[] = [];

  /**
   * Plays [plan]: [onNote] as each note starts, then [onEnd] once the last one ends by itself, or at once when there
   * is nothing to play or no audio.
   */
  async play(
    plan: readonly PlannedNoteEvent[],
    onNote: (event: PlannedNoteEvent) => void,
    onEnd: () => void,
  ): Promise<void> {
    this.stop();
    const token = this.session;
    if (plan.length === 0) {
      onEnd();
      return;
    }
    try {
      await this.engine.ensureStarted();
    } catch {
      if (token === this.session) onEnd();
      return;
    }
    if (token !== this.session) return;
    const origin = performance.now();
    const at = (millis: number, action: () => void): void => {
      const delay = Math.max(0, origin + millis - performance.now());
      this.timers.push(
        setTimeout(() => {
          if (token === this.session) this.zone.run(action);
        }, delay),
      );
    };
    for (const event of plan) {
      at(event.startMillis, () => {
        this.engine.startTone(MELODY_VOICES[event.index % 2], event.frequencyHz, TIMBRE);
        this.engine.stopTone(MELODY_VOICES[(event.index + 1) % 2]);
        onNote(event);
      });
    }
    at(totalDurationMillis(plan), () => {
      this.stop();
      onEnd();
    });
  }

  /** Stops at once: no note of the melody, nor its end, can come after it. Idempotent. */
  stop(): void {
    this.session++;
    this.timers.forEach((timer) => clearTimeout(timer));
    this.timers = [];
    for (const voice of MELODY_VOICES) this.engine.stopTone(voice);
  }
}
