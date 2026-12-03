/**
 * Beat timing ported from the native `MetronomeSchedule`: every beat sits at an absolute offset from
 * the start, computed from its index, so rounding never compounds into drift. On the web the clock is
 * `AudioContext.currentTime` (seconds), which is sample-accurate, so these helpers work in seconds.
 */
export const MIN_BPM = 40;
export const MAX_BPM = 160;
export const DEFAULT_BPM = 80;

export function clampBpm(bpm: number): number {
  return Math.min(MAX_BPM, Math.max(MIN_BPM, Math.round(bpm)));
}

export function intervalSeconds(bpm: number): number {
  return 60 / clampBpm(bpm);
}

/** Absolute time of beat `index` (0-based) from `start`, never by adding to the previous beat. */
export function beatTime(start: number, bpm: number, index: number): number {
  return start + Math.max(0, index) * intervalSeconds(bpm);
}

/** 1-based beat inside a grouping of `beats` χρόνοι. */
export function beatInGrouping(index: number, beats: number): number {
  if (beats <= 0) {
    return 1;
  }
  return (Math.max(0, index) % beats) + 1;
}

export function isDownbeat(index: number, beats: number): boolean {
  return beatInGrouping(index, beats) === 1;
}

/**
 * The beats a look-ahead scheduler should queue now: every beat from `nextIndex` whose time falls
 * before `now + lookAhead`. Returns the indices; the caller schedules each at `beatTime`.
 */
export function beatsDue(start: number, bpm: number, nextIndex: number, now: number, lookAhead: number): number[] {
  const due: number[] = [];
  let index = nextIndex;
  while (beatTime(start, bpm, index) < now + lookAhead) {
    due.push(index);
    index++;
  }
  return due;
}
