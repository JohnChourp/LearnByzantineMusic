import { beatInGrouping, beatTime, intervalSeconds, isDownbeat } from './metronome-schedule';

/**
 * What the «Δίσημος, Τρίσημος, Τετράσημος» metronome does on each beat, ported from the native `BeatGrouping`,
 * `MetronomeBeats` and `ChironomyPhase` (ClickUp 1amndjntq9b). The click, the vibration, the highlighted χρόνος and the
 * moving hand all come from one start time and the schedule's absolute beat times, so they cannot come apart. The
 * native counts milliseconds on `elapsedRealtime`; here the clock is the AudioContext's, in seconds.
 */

/** The three groupings: a grouping spans [beats] χρόνοι between two measure bars. */
export interface BeatGrouping {
  readonly id: 'DISIMOS' | 'TRISIMOS' | 'TETRASIMOS';
  readonly beats: 2 | 3 | 4;
  /** The string keys of its name, definition and diagram description, and its diagram's drawable. */
  readonly name: string;
  readonly definition: string;
  readonly diagram: string;
  readonly diagramDescription: string;
}

export const BEAT_GROUPINGS: readonly BeatGrouping[] = [
  {
    id: 'DISIMOS',
    beats: 2,
    name: 'disimos',
    definition: 'disimos_definition',
    diagram: 'disimos',
    diagramDescription: 'cd_disimos',
  },
  {
    id: 'TRISIMOS',
    beats: 3,
    name: 'trisimos',
    definition: 'trisimos_definition',
    diagram: 'trisimos',
    diagramDescription: 'cd_trisimos',
  },
  {
    id: 'TETRASIMOS',
    beats: 4,
    name: 'tetrasimos',
    definition: 'tetrasimos_definition',
    diagram: 'tetrasimos',
    diagramDescription: 'cd_tetrasimos',
  },
];

/** Beat numbers 1 … beats, for the metronome row. */
export function beatNumbers(grouping: BeatGrouping): number[] {
  return Array.from({ length: grouping.beats }, (_, i) => i + 1);
}

/** The next beat (1-based) of an endlessly repeating grouping. */
export function nextBeat(grouping: BeatGrouping, current: number): number {
  return current >= grouping.beats ? 1 : current + 1;
}

export type BeatStrength = 'STRONG' | 'LIGHT';

/** The learner's switches: «Δόνηση», «Σιωπηλά», «Πόδι». */
export interface MetronomeOptions {
  readonly vibrate: boolean;
  readonly silent: boolean;
  readonly foot: boolean;
}

/** As it vibrated and sounded before the switches existed. */
export const DEFAULT_METRONOME_OPTIONS: MetronomeOptions = { vibrate: true, silent: false, foot: false };

/**
 * What actually happens where vibration is [canVibrate]: «Σιωπηλά» needs the vibration, so a stored «Σιωπηλά» never
 * leaves a metronome that neither sounds nor vibrates.
 */
export function effectiveOptions(options: MetronomeOptions, canVibrate: boolean): MetronomeOptions {
  const vibrate = options.vibrate && canVibrate;
  return { ...options, vibrate, silent: options.silent && vibrate };
}

/** One beat and everything that happens on it. */
export interface BeatEvent {
  readonly index: number;
  /** When it is due, on the clock the run started on (seconds). */
  readonly at: number;
  /** 1-based χρόνος inside the grouping, for the highlight. */
  readonly beatInGrouping: number;
  /**
   * True on the θέση: in this code, as in the native one, the grouping's first χρόνος, and the άρσεις are the others. The
   * page never says so: for the 1881 Committee they are the two halves of every χρόνος (§ 9, p. 34; ClickUp 1amndjnwycc).
   */
  readonly thesis: boolean;
  readonly click: boolean;
  /** Null when this beat does not vibrate. */
  readonly vibration: BeatStrength | null;
}

/** Beat [index] of the run that started at [start], under [options]: in «Πόδι» only the θέσεις are marked. */
export function beatEvent(
  start: number,
  bpm: number,
  beats: number,
  index: number,
  options: MetronomeOptions,
): BeatEvent {
  const thesis = isDownbeat(index, beats);
  const marked = thesis || !options.foot;
  return {
    index,
    at: beatTime(start, bpm, index),
    beatInGrouping: beatInGrouping(index, beats),
    thesis,
    click: marked && !options.silent,
    vibration: !marked || !options.vibrate ? null : thesis ? 'STRONG' : 'LIGHT',
  };
}

/** What feels the beats: absent hardware hides the vibration switches. */
export interface BeatVibrator {
  readonly available: boolean;
  pulse(strength: BeatStrength): void;
}

/** The vibration switches show only where there is something to feel. */
export function showsVibrationOptions(vibrator: BeatVibrator): boolean {
  return vibrator.available;
}

/** Clicks and vibrates [event]: the one place both happen, from the same event. */
export function performBeat(event: BeatEvent, click: (thesis: boolean) => void, vibrator: BeatVibrator): void {
  if (event.click) click(event.thesis);
  if (event.vibration && vibrator.available) vibrator.pulse(event.vibration);
}

/**
 * Where the hand (χειρονομία) is in its circle, 0 ≤ phase < 1, [elapsed] seconds into the run: one circle per
 * grouping, 0 on every θέση and k / beats on the k-th χρόνος after it.
 */
export function chironomyPhase(elapsed: number, bpm: number, beats: number): number {
  if (beats <= 0 || elapsed <= 0) return 0;
  const cycles = elapsed / (intervalSeconds(bpm) * beats);
  return cycles - Math.floor(cycles);
}

/** The hand's point on a unit circle, y growing downwards: phase 0 is (0, 1), the lowest point. */
export function chironomyPosition(phase: number): { x: number; y: number } {
  const angle = 2 * Math.PI * phase;
  return { x: Math.sin(angle), y: Math.cos(angle) };
}
