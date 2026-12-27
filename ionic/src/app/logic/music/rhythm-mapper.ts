import { TICKS_PER_BEAT, wholeBeats } from './beats';
import { timeSign, type TimeSign } from './time-sign';

/**
 * A note's time signs and its own length in ticks (a χρόνος unless the melody says otherwise). The signs
 * are a set, as in the native `RhythmNote`: a sign given twice is the same sign once.
 */
export interface RhythmNote {
  readonly signs: ReadonlySet<TimeSign>;
  readonly base: number;
}

export type RhythmReason =
  'NO_NOTE_BEFORE' | 'NO_NOTE_AFTER' | 'TWO_DIVIDERS' | 'NO_BEAT_TO_SHARE' | 'SIGN_ON_A_REST' | 'REST_IN_GROUP';

export interface RhythmProblem {
  readonly noteIndex: number;
  readonly sign: TimeSign;
  readonly reason: RhythmReason;
}

export function rhythmNote(signs: Iterable<TimeSign> = [], base = TICKS_PER_BEAT): RhythmNote {
  if (!(base > 0)) {
    throw new Error(`a note lasts some time, not ${base}`);
  }
  return { signs: new Set(signs), base };
}

export function isRestNote(note: RhythmNote): boolean {
  return [...note.signs].some((sign) => sign.isRest);
}

const byOrdinal = (a: TimeSign, b: TimeSign): number => a.ordinal - b.ordinal;

/**
 * The time rules, ported from the native `ByzantineRhythmMapper` (ClickUp 1amndjntq97): each note's
 * length after its signs, a divider sharing whole χρόνοι out of its neighbours, and every problem
 * that stops a melody from being timed. A rest of half a χρόνος (σταυρός, βαρεία with γοργόν) is a divider
 * too: it takes the last half χρόνος of the note before and keeps it silent (ClickUp 1amndjnwycb).
 */
export function rhythmTiming(notes: readonly RhythmNote[]): { durations: number[]; problems: RhythmProblem[] } {
  const found: RhythmProblem[] = [];
  // The one sign that makes a note a rest: the first, when it was given more.
  const restSigns = notes.map((note) => [...note.signs].filter((s) => s.isRest).sort(byOrdinal)[0]);
  const rest = restSigns.map((sign) => sign !== undefined);
  const length = notes.map((note, i) => {
    if (rest[i]) {
      // A rest lasts what its sign says, whatever else the note carries.
      const sign = restSigns[i];
      [...note.signs]
        .filter((s) => s !== sign)
        .sort(byOrdinal)
        .forEach((s) => found.push({ noteIndex: i, sign: s, reason: 'SIGN_ON_A_REST' }));
      return sign.isDivider ? sign.shares[-sign.firstShareOffset] : wholeBeats(sign.restBeats);
    }
    return [...note.signs].reduce((sum, sign) => sum + wholeBeats(sign.addsBeats), note.base);
  });
  // The whole χρόνοι a note can still give to a shared one: its first and its last. Under two χρόνοι
  // they are the same χρόνος, so giving it either way gives it away. A rest has none.
  const single = length.map((l) => l < wholeBeats(2));
  const firstFree = length.map((l, i) => !rest[i] && l >= TICKS_PER_BEAT);
  const lastFree = [...firstFree];
  const give = (index: number, last: boolean): void => {
    if (single[index] || last) {
      lastFree[index] = false;
    }
    if (single[index] || !last) {
      firstFree[index] = false;
    }
  };
  const lastIndex = notes.length - 1;
  notes.forEach((note, i) => {
    // A rest is timed by its own sign alone: its other signs are already reported.
    const own = rest[i] ? [restSigns[i]] : [...note.signs];
    const dividers = own.filter((s) => s.isDivider).sort(byOrdinal);
    if (dividers.length > 1) {
      dividers.forEach((s) => found.push({ noteIndex: i, sign: s, reason: 'TWO_DIVIDERS' }));
      return;
    }
    const sign = dividers[0];
    if (!sign) {
      return;
    }
    const missing: RhythmReason | null =
      i < sign.notesBefore ? 'NO_NOTE_BEFORE' : i + sign.notesAfter > lastIndex ? 'NO_NOTE_AFTER' : null;
    if (missing) {
      found.push({ noteIndex: i, sign, reason: missing });
      return;
    }
    const first = i + sign.firstShareOffset;
    const group = sign.shares.map((_, k) => first + k);
    if (group.some((j) => j !== i && rest[j])) {
      found.push({ noteIndex: i, sign, reason: 'REST_IN_GROUP' });
      return;
    }
    // A γοργόν after a note with no whole χρόνος left to give takes nothing from it: the run of
    // halves goes on. A rest has no χρόνος of its own to give.
    const givers = sign === timeSign('GORGON') && !lastFree[i - 1] ? [i] : group.filter((j) => !rest[j]);
    if (!givers.every((j) => (j < i ? lastFree[j] : firstFree[j]))) {
      found.push({ noteIndex: i, sign, reason: 'NO_BEAT_TO_SHARE' });
      return;
    }
    givers.forEach((j) => {
      give(j, j < i);
      length[j] = length[j] - TICKS_PER_BEAT + sign.shares[j - first];
    });
  });
  return { durations: length, problems: found };
}

export function rhythmDurations(notes: readonly RhythmNote[]): number[] {
  return rhythmTiming(notes).durations;
}

export function rhythmProblems(notes: readonly RhythmNote[]): RhythmProblem[] {
  return rhythmTiming(notes).problems;
}

export function rhythmTotal(notes: readonly RhythmNote[]): number {
  return rhythmDurations(notes).reduce((sum, ticks) => sum + ticks, 0);
}
