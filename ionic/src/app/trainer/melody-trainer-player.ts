import { Injectable, NgZone, inject } from '@angular/core';

import { AudioPocEngine } from '../audio/audio-poc-engine';
import type { ToneTimbreName } from '../audio/tone-voice';
import { type PlannedNoteEvent, type PlannedRound, totalDurationMillis } from '../logic/trainer/playback-planner';
import { DEFAULT_SING_ALONG_VOLUMES, type SingAlongVolumes } from '../logic/trainer/sing-along';

/** The two voices the notes take in turn, so one note fades while the next starts. */
export const MELODY_VOICES = ['melody-trainer-a', 'melody-trainer-b'] as const;
/** The ison under «Ψάλλε μαζί», a voice of its own. */
export const SING_ALONG_ISON_VOICE = 'melody-trainer-ison';

const TIMBRE: ToneTimbreName = 'SOFT';
const ISON_TIMBRE: ToneTimbreName = 'CLEAN';

/**
 * The click's level for a metronome volume of 0 … 1, as the native `MetronomeClicker` sets its `ToneGenerator`: the
 * volume as a whole percent, half a decibel less a step from the full click at 100, and no click at 0.
 */
export function clickGain(volume: number): number {
  const percent = Math.min(100, Math.round(volume * 100));
  return percent > 0 ? 10 ** ((percent - 100) / 40) : 0;
}

/**
 * Plays a melody's schedule, ported from the native `MelodySequencePlayer` (ClickUp 1amndjntq9c). Every note starts at
 * one origin plus its own planned time, so nothing adds up. The notes take the two voices in turn: a note starts on one
 * while the note before it fades on the other. A session number, checked before every note, makes [stop] final:
 * nothing of a stopped melody sounds after it. [play] and [playLoop] stop the one before them.
 */
@Injectable({ providedIn: 'root' })
export class MelodyTrainerPlayer {
  private readonly engine = inject(AudioPocEngine);
  private readonly zone = inject(NgZone);
  private session = 0;
  private readonly timers = new Set<ReturnType<typeof setTimeout>>();
  /** The loop's three levels, set by [setVolumes]. */
  private volumes: SingAlongVolumes = DEFAULT_SING_ALONG_VOLUMES;
  private isonSounding = false;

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
    if (!(await this.started(token, onEnd))) return;
    const at = this.clock(token);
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

  /**
   * Loops the melody until [stop], as the native `playLoop`: round k is [roundAt](k), its notes and clicks at their
   * planned times from one origin, the next round planned as each one starts. A note sounds at the melody's volume
   * times its round's guide gain; at 0 it is not sounded, but still reported, so the line stays lit while the guide is
   * silent. The ison, at [isonHz] unless null, starts first, so the first note already sounds over it. [onEnd] runs
   * only when there is nothing to play or no audio.
   */
  async playLoop(
    roundAt: (round: number) => PlannedRound,
    isonHz: number | null,
    onNote: (round: PlannedRound, event: PlannedNoteEvent) => void,
    onEnd: () => void,
  ): Promise<void> {
    this.stop();
    const token = this.session;
    const first = roundAt(0);
    if (first.notes.length === 0) {
      onEnd();
      return;
    }
    if (!(await this.started(token, onEnd))) return;
    if (isonHz !== null) {
      this.engine.startTone(SING_ALONG_ISON_VOICE, isonHz, ISON_TIMBRE, this.volumes.ison);
      this.isonSounding = true;
    }
    const at = this.clock(token);
    // Counted over the whole loop, so a round's last note and the next one's first never share a voice.
    const voice = (round: PlannedRound, event: PlannedNoteEvent, step = 0): string =>
      MELODY_VOICES[(round.index * round.notes.length + event.index + step) % 2];
    const schedule = (round: PlannedRound): void => {
      for (const tick of round.ticks) at(tick.startMillis, () => this.click(tick.downbeat));
      for (const event of round.notes) {
        at(event.startMillis, () => {
          const level = this.volumes.melody * round.guideGain;
          if (level > 0) this.engine.startTone(voice(round, event), event.frequencyHz, TIMBRE, level);
          this.engine.stopTone(voice(round, event, 1));
          onNote(round, event);
        });
      }
      // A round whose melody ends before the round does, on a rest to the next whole χρόνος, stops its last note.
      const last = round.notes[round.notes.length - 1];
      if (round.melodyEndMillis < round.endMillis) {
        at(round.melodyEndMillis, () => this.engine.stopTone(voice(round, last)));
      }
      at(round.startMillis, () => schedule(roundAt(round.index + 1)));
    };
    schedule(first);
  }

  /**
   * The ison alone at [isonHz], as «Παραλλαγή με αναμονή» has it: on the same voice and at the same volume as the
   * loop's, until [stop].
   */
  async ison(isonHz: number): Promise<void> {
    this.stop();
    const token = this.session;
    if (!(await this.started(token, () => undefined))) return;
    this.engine.startTone(SING_ALONG_ISON_VOICE, isonHz, ISON_TIMBRE, this.volumes.ison);
    this.isonSounding = true;
  }

  /** The loop's levels, 0 … 1 each: the melody's from the next note on, the ison's at once, the click's next. */
  setVolumes(volumes: SingAlongVolumes): void {
    this.volumes = volumes;
    if (this.isonSounding) this.engine.setToneVolume(SING_ALONG_ISON_VOICE, volumes.ison);
  }

  /** Stops at once: no note of the melody, nor its end, can come after it. Idempotent. */
  stop(): void {
    this.session++;
    this.timers.forEach((timer) => clearTimeout(timer));
    this.timers.clear();
    for (const voice of MELODY_VOICES) this.engine.stopTone(voice);
    if (this.isonSounding) this.engine.stopTone(SING_ALONG_ISON_VOICE);
    this.isonSounding = false;
  }

  /** Starts the audio; false, after [onEnd] unless stopped meanwhile, when there is none or it was stopped. */
  private async started(token: number, onEnd: () => void): Promise<boolean> {
    try {
      await this.engine.ensureStarted();
    } catch {
      if (token === this.session) onEnd();
      return false;
    }
    return token === this.session;
  }

  /** Runs an action at a time from now, unless the session moved on by then. */
  private clock(token: number): (millis: number, action: () => void) => void {
    const origin = performance.now();
    return (millis, action) => {
      const timer = setTimeout(
        () => {
          this.timers.delete(timer);
          if (token === this.session) this.zone.run(action);
        },
        Math.max(0, origin + millis - performance.now()),
      );
      this.timers.add(timer);
    };
  }

  private click(downbeat: boolean): void {
    const context = this.engine.ctx;
    const gain = clickGain(this.volumes.metronome);
    if (context && gain > 0) this.engine.scheduleClick(context.currentTime, downbeat, gain);
  }
}
