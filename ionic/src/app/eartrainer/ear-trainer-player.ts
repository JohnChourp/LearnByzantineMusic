import { Injectable, NgZone, inject } from '@angular/core';

import { AudioPocEngine } from '../audio/audio-poc-engine';
import type { ToneTimbreName } from '../audio/tone-voice';
import { PHRASE_LAST_NOTE_MILLIS, PHRASE_NOTE_MILLIS, phraseIson, phraseRungs } from '../logic/eartrainer/ear-trainer';
import { type ChroaAnswer, chroaPhraseIson, chroaPhraseRungs } from '../logic/eartrainer/ear-trainer-chroa';
import type { Mode } from '../logic/music/mode';
import type { LadderStep } from '../logic/music/mode-ladder';

/** The phrase and its ison: two voices of their own in the worklet. */
export const PHRASE_VOICE = 'ear-trainer-phrase';
export const PHRASE_ISON_VOICE = 'ear-trainer-ison';

/** The ison starts this long before the first note, so the ear has the base. */
export const ISON_LEAD_MILLIS = 700;

const TIMBRE: ToneTimbreName = 'SOFT';

/**
 * Plays the phrase of «Μάντεψε τον ήχο», ported from the native `EarTrainerActivity.play` (ClickUp 1amndjntq9c): three
 * φθόγγοι up from the base, back, two down and back, each note moved by a glide in one voice, over the base's ison
 * when the level has one. Every note fires at one origin plus its own offset, so nothing adds up. A session number,
 * checked before every note, makes [stop] final: nothing of a stopped phrase sounds after it. [play] stops the one
 * before it.
 */
@Injectable({ providedIn: 'root' })
export class EarTrainerPlayer {
  private readonly engine = inject(AudioPocEngine);
  private readonly zone = inject(NgZone);
  private session = 0;
  private timers: ReturnType<typeof setTimeout>[] = [];

  /** Plays [mode]'s phrase; [onEnd] once it ends by itself, or at once if there is no audio. */
  play(mode: Mode, withIson: boolean, onEnd: () => void): Promise<void> {
    return this.playRungs(withIson ? phraseIson(mode) : null, phraseRungs(mode), onEnd);
  }

  /**
   * Plays the phrase of «Ποια χρόα ακούς;» with [answer]'s χρόα, always over the plain Πα's ison (ClickUp 1amndjnu39p);
   * [onEnd] as [play].
   */
  playChroa(answer: ChroaAnswer, onEnd: () => void): Promise<void> {
    return this.playRungs(chroaPhraseIson(), chroaPhraseRungs(answer), onEnd);
  }

  private async playRungs(isonRung: LadderStep | null, rungs: readonly LadderStep[], onEnd: () => void): Promise<void> {
    this.stop();
    const token = this.session;
    try {
      await this.engine.ensureStarted();
    } catch {
      if (token === this.session) onEnd();
      return;
    }
    if (token !== this.session) return;
    const cues: { at: number; action: () => void }[] = [];
    let at = 0;
    if (isonRung !== null) {
      const ison = isonRung.frequencyHz;
      cues.push({ at, action: () => this.engine.startTone(PHRASE_ISON_VOICE, ison, TIMBRE) });
      at = ISON_LEAD_MILLIS;
    }
    rungs.forEach((rung, index) => {
      const hz = rung.frequencyHz;
      cues.push({
        at,
        action:
          index === 0
            ? () => this.engine.startTone(PHRASE_VOICE, hz, TIMBRE)
            : () => this.engine.retuneTone(PHRASE_VOICE, hz),
      });
      at += index === rungs.length - 1 ? PHRASE_LAST_NOTE_MILLIS : PHRASE_NOTE_MILLIS;
    });
    cues.push({
      at,
      action: () => {
        this.stop();
        onEnd();
      },
    });
    const origin = performance.now();
    for (const cue of cues) {
      const delay = Math.max(0, origin + cue.at - performance.now());
      this.timers.push(
        setTimeout(() => {
          if (token === this.session) this.zone.run(cue.action);
        }, delay),
      );
    }
  }

  /** Stops at once: no note of the phrase, nor its end, can come after it. Idempotent. */
  stop(): void {
    this.session++;
    this.timers.forEach((timer) => clearTimeout(timer));
    this.timers = [];
    this.engine.stopTone(PHRASE_VOICE);
    this.engine.stopTone(PHRASE_ISON_VOICE);
  }
}
