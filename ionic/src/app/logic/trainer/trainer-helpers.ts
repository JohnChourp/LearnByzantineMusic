import { TICKS_PER_BEAT } from '../music/beats';
import { IN_TUNE_MORIA, isInTune } from '../music/intonation-profile';
import type { PhthongName } from '../music/phthong';
import { rhythmDurations, rhythmNote } from '../music/rhythm-mapper';
import { timeSign } from '../music/time-sign';

import type { PitchMatch } from './pitch-table';

/**
 * The Trainer's small helpers, ported from the native `BeatsLabel`, `TimingRulesHelp`, `ComboPitchGate`,
 * `PracticeCursor` and `VoiceTrace` (ClickUp 1amndjntq97).
 */

/** A length in ticks as the Trainer prints it: «2», «1,5», «0,33», with the locale's decimal separator. */
export function beatsLabel(ticks: number, decimalSeparator: string): string {
  const whole = Math.trunc(ticks / TICKS_PER_BEAT);
  const rest = ticks % TICKS_PER_BEAT;
  if (rest === 0) {
    return `${whole}`;
  }
  if (rest * 2 === TICKS_PER_BEAT) {
    return `${whole}${decimalSeparator}5`;
  }
  return (ticks / TICKS_PER_BEAT).toFixed(2).replace('.', decimalSeparator);
}

/** The lengths the «Κανόνες χρόνου» help prints, in ticks, read from the rhythm rules themselves. */
export const TIMING_RULES_HELP = (() => {
  const plain = rhythmNote();
  const gorgonPair = rhythmDurations([plain, rhythmNote([timeSign('GORGON')])]);
  const defaultLength = rhythmDurations([plain])[0];
  return {
    defaultLength,
    gorgonNote: gorgonPair[1],
    gorgonTakes: defaultLength - gorgonPair[0],
    klasmaAdds: rhythmDurations([rhythmNote([timeSign('KLASMA')])])[0] - defaultLength,
  } as const;
})();

/** The φθόγγος of [match] when it is in tune, else null: what the combined rhythm mode is fed. */
export function inTunePhthong(match: PitchMatch | null, toleranceMoria = IN_TUNE_MORIA): PhthongName | null {
  if (match === null) {
    return null;
  }
  return isInTune(match.deviationMoria, toleranceMoria) ? match.phthong : null;
}

/** Where a practice is in a line: the note it is on and how many passes are done. */
export class PracticeCursor {
  constructor(
    readonly noteCount: number,
    readonly index = 0,
    readonly round = 0,
  ) {
    if (!(noteCount >= 0)) {
      throw new Error(`noteCount ${noteCount}`);
    }
    if (!(round >= 0)) {
      throw new Error(`round ${round}`);
    }
    if (!(index === 0 || (index >= 0 && index < noteCount))) {
      throw new Error(`index ${index} of ${noteCount}`);
    }
  }

  static start(noteCount: number): PracticeCursor {
    return new PracticeCursor(noteCount);
  }

  get current(): number | null {
    return this.noteCount === 0 ? null : this.index;
  }

  get isOnLastNote(): boolean {
    return this.noteCount > 0 && this.index === this.noteCount - 1;
  }

  advance(): PracticeCursor {
    if (this.noteCount === 0) {
      return this;
    }
    return this.isOnLastNote
      ? new PracticeCursor(this.noteCount, 0, this.round + 1)
      : new PracticeCursor(this.noteCount, this.index + 1, this.round);
  }

  at(round: number, index: number): PracticeCursor {
    return new PracticeCursor(this.noteCount, index, round);
  }
}

export const DEFAULT_TRACE_WINDOW_MILLIS = 3_000;

/** One point of the voice's trace: x from 0 (oldest) to 1 (now), as a 32-bit float; offset or silence. */
export interface TracePoint {
  readonly x: number;
  readonly offsetMoria: number | null;
}

/** The last few seconds of the voice against its target, for the trace under the line. */
export class VoiceTrace {
  private samples: [number, number | null][] = [];

  constructor(private readonly windowMillis = DEFAULT_TRACE_WINDOW_MILLIS) {}

  add(capturedAtMillis: number, offsetMoria: number | null): void {
    this.samples.push([capturedAtMillis, offsetMoria]);
    while (this.samples.length > 0 && this.samples[0][0] < capturedAtMillis - this.windowMillis) {
      this.samples.shift();
    }
  }

  clear(): void {
    this.samples = [];
  }

  points(): TracePoint[] {
    const newest = this.samples[this.samples.length - 1];
    if (!newest) {
      return [];
    }
    const left = newest[0] - this.windowMillis;
    return this.samples.map(([at, offset]) => ({
      x: Math.min(1, Math.max(0, Math.fround(Math.fround(at - left) / Math.fround(this.windowMillis)))),
      offsetMoria: offset,
    }));
  }
}
