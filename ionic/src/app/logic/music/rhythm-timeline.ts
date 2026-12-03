import { beatsMillisAt, TICKS_PER_BEAT, wholeBeats } from './beats';
import { isRestNote, rhythmDurations, rhythmProblems, type RhythmNote } from './rhythm-mapper';

export type RhythmCue =
  | { readonly type: 'sound'; readonly atMillis: number; readonly note: number; readonly frequencyHz: number }
  | { readonly type: 'silence'; readonly atMillis: number; readonly note: number }
  | { readonly type: 'click'; readonly atMillis: number; readonly beat: number; readonly accented: boolean }
  | { readonly type: 'end'; readonly atMillis: number };

const ORDER: Record<RhythmCue['type'], number> = { sound: 0, silence: 0, click: 1, end: 2 };

/**
 * What a timed melody plays, when — ported from the native `RhythmTimeline` (ClickUp 1amndjntq97):
 * a sound or silence per note, a click per χρόνος (the first accented), and the end. Only a melody the
 * time rules accept can be played.
 */
export function rhythmTimeline(
  notes: readonly RhythmNote[],
  pitches: readonly (number | null)[],
  beatsPerMinute: number,
): RhythmCue[] {
  if (pitches.length !== notes.length) {
    throw new Error(`${notes.length} notes but ${pitches.length} pitches`);
  }
  if (rhythmProblems(notes).length > 0) {
    throw new Error('only a melody the time rules accept can be played');
  }
  notes.forEach((note, index) => {
    if (isRestNote(note) !== (pitches[index] === null)) {
      throw new Error(`note ${index}: a rest has no pitch, a note has one`);
    }
  });
  const cues: RhythmCue[] = [];
  let elapsed = 0;
  rhythmDurations(notes).forEach((duration, index) => {
    const at = beatsMillisAt(elapsed, beatsPerMinute);
    const hz = pitches[index];
    cues.push(
      hz === null
        ? { type: 'silence', atMillis: at, note: index }
        : { type: 'sound', atMillis: at, note: index, frequencyHz: hz },
    );
    elapsed += duration;
  });
  const beats = Math.trunc((elapsed + TICKS_PER_BEAT - 1) / TICKS_PER_BEAT);
  for (let beat = 0; beat < beats; beat++) {
    cues.push({ type: 'click', atMillis: beatsMillisAt(wholeBeats(beat), beatsPerMinute), beat, accented: beat === 0 });
  }
  cues.push({ type: 'end', atMillis: beatsMillisAt(elapsed, beatsPerMinute) });
  return cues.sort((a, b) => a.atMillis - b.atMillis || ORDER[a.type] - ORDER[b.type]);
}
