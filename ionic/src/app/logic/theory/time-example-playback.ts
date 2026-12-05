import { MIN_BPM } from '../../audio/metronome-schedule';
import { DIATONIC, modeLadder } from '../modes/scales';
import { TICKS_PER_BEAT } from '../music/beats';
import { Phthong } from '../music/phthong';
import { isRestNote, type RhythmNote, rhythmTotal } from '../music/rhythm-mapper';
import { type RhythmCue, rhythmTimeline } from '../music/rhythm-timeline';

import { NEUMES, type Neume } from './neume';
import { type TimeEquation, type TimeSymbolRow, quantitySigns, rowRhythm } from './time-characters';

/**
 * What «Άκου» plays for an example of «Χαρακτήρες Χρόνου», ported from the native `TimeExamplePlayback` (ClickUp
 * 1amndjntq9b). Nothing is typed in twice: the lengths are the time rules' on the example's own rhythm, the pitches the
 * 8 Ήχοι page's diatonic ladder, and the notes, rests and clicks one timeline.
 */

/** Where every example starts: Πα of the middle octave. */
export const TIME_EXAMPLE_START = new Phthong('PA');

/** The 8 Ήχοι page's diatonic ladder, unshifted: never a second pitch table. */
const LADDER = modeLadder(DIATONIC, 0);
const ASCENDING = [...LADDER.steps].reverse().map((step) => step.phthong);

/** «Άκου» plays at the metronome's saved tempo; «Αργά» at half of it, never slower than the metronome goes. */
export function exampleTempo(savedBpm: number, slow: boolean): number {
  return slow ? Math.max(MIN_BPM, Math.trunc(savedBpm / 2)) : savedBpm;
}

/**
 * The φθόγγος each note is sung on, null for a rest: the first moves from Πα, every other from the note before, by
 * the φωνές of its quantity sign; ίσον, and a note with no quantity sign, repeat the note before.
 */
export function exampleMelody(rhythm: readonly RhythmNote[], signs: readonly (Neume | null)[]): (Phthong | null)[] {
  if (signs.length !== rhythm.length) throw new Error(`${rhythm.length} notes but ${signs.length} signs`);
  let rung = ASCENDING.findIndex((phthong) => phthong.equals(TIME_EXAMPLE_START));
  return rhythm.map((note, index) => {
    if (isRestNote(note)) return null;
    const sign = signs[index];
    rung += sign ? ((NEUMES[sign] as { voices?: number }).voices ?? 0) : 0;
    const phthong = ASCENDING[rung];
    if (!phthong) throw new Error(`note ${index} leaves the ladder`);
    return phthong;
  });
}

/** The frequency of [phthong] on the ladder. */
export function exampleFrequency(phthong: Phthong): number {
  const step = LADDER.stepFor(phthong);
  if (!step) throw new Error(`${phthong.label} is not on the diatonic ladder`);
  return step.frequencyHz;
}

function cues(rhythm: readonly RhythmNote[], signs: readonly (Neume | null)[], bpm: number): RhythmCue[] {
  const pitches = exampleMelody(rhythm, signs).map((phthong) => (phthong ? exampleFrequency(phthong) : null));
  return rhythmTimeline(rhythm, pitches, bpm);
}

/** Everything «Άκου» does for [equation] at [bpm], on one clock. */
export function equationCues(equation: TimeEquation, bpm: number): RhythmCue[] {
  return cues(equation.rhythm, quantitySigns(equation), bpm);
}

/** Everything «Άκου» does for a row of the κλάσμα / κουκίδες or the rests table. */
export function rowCues(row: TimeSymbolRow, bpm: number): RhythmCue[] {
  const rhythm = rowRhythm(row);
  return cues(
    rhythm,
    rhythm.map(() => null),
    bpm,
  );
}

/** How many χρόνοι [rhythm] spans: one click, and one dot, each. */
export function rhythmBeatCount(rhythm: readonly RhythmNote[]): number {
  return Math.trunc((rhythmTotal(rhythm) + TICKS_PER_BEAT - 1) / TICKS_PER_BEAT);
}
