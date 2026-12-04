import { MORIA_PER_OCTAVE } from '../../../audio/tuning';
import {
  OFFLINE_HOP_MS,
  OFFLINE_MAX_GAP_MS,
  OFFLINE_MIN_NOTE_MS,
  OFFLINE_STEADY_MS,
  framesIn,
  isInTune,
} from '../../music/intonation-profile';
import { PHTHONG_NAMES, Phthong, type PhthongName } from '../../music/phthong';

import type { PitchFrame, PitchTrack } from './pitch-track';

/**
 * A note the singer held: a scale degree (octave × 7 + φθόγγος index, octave 0 holding the starting
 * φθόγγος' Νη) over a time span, with its mean deviation from the scale in μόρια (positive = sharp).
 */
export class SungNote {
  constructor(
    readonly phthong: PhthongName,
    readonly octave: number,
    readonly startMs: number,
    readonly endMs: number,
    readonly deviationMoria: number,
    readonly moria: number,
  ) {}

  get degree(): number {
    return this.octave * 7 + PHTHONG_NAMES.indexOf(this.phthong);
  }

  get pitch(): Phthong {
    return new Phthong(this.phthong, this.octave);
  }

  /** Green or orange, by the rule the Trainer and «Πού είμαι» use. */
  get isInTune(): boolean {
    return isInTune(this.deviationMoria);
  }
}

/** `OFFLINE_MIN_NOTE_MS` in recording frames: 4. */
export const MIN_NOTE_FRAMES = framesIn(OFFLINE_MIN_NOTE_MS, OFFLINE_HOP_MS);
/** `OFFLINE_MAX_GAP_MS` in recording frames: 2. */
export const MAX_GAP_FRAMES = framesIn(OFFLINE_MAX_GAP_MS, OFFLINE_HOP_MS);
/** `OFFLINE_STEADY_MS` in recording frames: 5. */
export const STEADY_FRAMES = framesIn(OFFLINE_STEADY_MS, OFFLINE_HOP_MS);
const STEADY_SPREAD_MORIA = 3.0;
const OCTAVE = MORIA_PER_OCTAVE;
const NO_DEGREE = Number.MIN_SAFE_INTEGER;

/** Kotlin's `log2`: `ln(x) / ln 2`, so a value on an edge falls the same side. */
function log2(x: number): number {
  return Math.log(x) / Math.LN2;
}

function floorMod(value: number, divisor: number): number {
  return ((value % divisor) + divisor) % divisor;
}

function median(values: readonly number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2.0;
}

function niFrequency(startHz: number, positions: readonly number[], start: PhthongName): number {
  return startHz / 2.0 ** (positions[PHTHONG_NAMES.indexOf(start)] / OCTAVE);
}

/**
 * Frequency of the starting φθόγγος' Νη such that the first steady pitch is [start]: the recording has
 * no absolute reference, so it is calibrated to the singer. Null when nothing was voiced.
 */
export function calibrate(track: PitchTrack, positions: readonly number[], start: PhthongName): number | null {
  const voiced = track.frames.map((frame) => frame.frequencyHz);
  let run: number[] = [];
  for (const hz of voiced) {
    if (hz <= 0) {
      run = [];
      continue;
    }
    const moria = OCTAVE * log2(hz);
    if (run.length > 0 && Math.abs(moria - median(run)) > STEADY_SPREAD_MORIA) run = [];
    run.push(moria);
    if (run.length >= STEADY_FRAMES) return niFrequency(2.0 ** (median(run) / OCTAVE), positions, start);
  }
  // No steady stretch: the median of the first voiced frames.
  const firstVoiced = voiced
    .filter((hz) => hz > 0)
    .slice(0, STEADY_FRAMES)
    .map((hz) => OCTAVE * log2(hz));
  if (firstVoiced.length === 0) return null;
  return niFrequency(2.0 ** (median(firstVoiced) / OCTAVE), positions, start);
}

/** The φθόγγος at scale [degree] (octave × 7 + index, octave 0 holding the calibrated Νη). */
export function phthongAt(degree: number): Phthong {
  return new Phthong(PHTHONG_NAMES[floorMod(degree, 7)], Math.floor(degree / 7));
}

/** Nearest scale degree to [moria] above the calibrated Νη, with the signed deviation. */
export function nearestDegree(moria: number, positions: readonly number[]): [number, number] {
  const octave = Math.floor(moria / OCTAVE);
  const within = moria - octave * OCTAVE;
  let bestIndex = 0;
  let bestDeviation = Number.MAX_VALUE;
  for (let index = 0; index <= 7; index++) {
    // Index 7 is the next octave's Νη, so pitches just below Νη΄ resolve upwards.
    const position = index === 7 ? OCTAVE : positions[index];
    const deviation = within - position;
    if (Math.abs(deviation) < Math.abs(bestDeviation)) {
      bestDeviation = deviation;
      bestIndex = index;
    }
  }
  const degree = bestIndex === 7 ? (octave + 1) * 7 : octave * 7 + bestIndex;
  return [degree, bestDeviation];
}

/** Μόρια above Νη per frame (NaN when unvoiced), median-filtered over voiced neighbours. */
export function smoothedMoria(frames: readonly PitchFrame[], niHz: number): number[] {
  const raw = frames.map((frame) => (frame.frequencyHz > 0 ? OCTAVE * log2(frame.frequencyHz / niHz) : NaN));
  return raw.map((value, index) => {
    if (Number.isNaN(value)) return NaN;
    const neighbours = [raw[index - 1], value, raw[index + 1]].filter((v) => v !== undefined && !Number.isNaN(v));
    return median(neighbours);
  });
}

interface Run {
  degree: number;
  start: number;
  end: number;
}

/**
 * The notes sung in [track], on the scale [positions] with Νη at [niHz]. A note is a run of frames on
 * one degree lasting at least [MIN_NOTE_FRAMES]; shorter runs are dropped, a gap of at most
 * [MAX_GAP_FRAMES] inside a note is bridged, and a longer silence ends it.
 */
export function segment(track: PitchTrack, niHz: number, positions: readonly number[]): SungNote[] {
  const frames = track.frames;
  if (frames.length === 0 || niHz <= 0) return [];
  const moria = smoothedMoria(frames, niHz);
  const degrees = moria.map((value) => (Number.isNaN(value) ? NO_DEGREE : nearestDegree(value, positions)[0]));

  const runs: Run[] = [];
  degrees.forEach((degree, index) => {
    const last = runs[runs.length - 1];
    if (last !== undefined && last.degree === degree) last.end = index;
    else runs.push({ degree, start: index, end: index });
  });
  // Too-short voiced runs are noise: gaps.
  const cleaned = runs.map((run) =>
    run.degree !== NO_DEGREE && run.end - run.start + 1 < MIN_NOTE_FRAMES ? { ...run, degree: NO_DEGREE } : run,
  );
  // The same degree separated only by a short gap is one note.
  const notes: Run[] = [];
  let pendingGap = 0;
  for (const run of cleaned) {
    if (run.degree === NO_DEGREE) {
      pendingGap += run.end - run.start + 1;
      continue;
    }
    const last = notes[notes.length - 1];
    if (last !== undefined && last.degree === run.degree && pendingGap <= MAX_GAP_FRAMES) last.end = run.end;
    else notes.push({ degree: run.degree, start: run.start, end: run.end });
    pendingGap = 0;
  }

  return notes.map((run) => {
    const values: number[] = [];
    for (let index = run.start; index <= run.end; index++) {
      const value = moria[index];
      if (!Number.isNaN(value) && nearestDegree(value, positions)[0] === run.degree) values.push(value);
    }
    const mean = values.reduce((sum, value) => sum + value, 0) / values.length;
    const octave = Math.floor(run.degree / 7);
    const index = floorMod(run.degree, 7);
    return new SungNote(
      PHTHONG_NAMES[index],
      octave,
      frames[run.start].timeMs,
      frames[run.end].timeMs + Math.trunc(track.hopMs),
      mean - (octave * OCTAVE + positions[index]),
      mean,
    );
  });
}
