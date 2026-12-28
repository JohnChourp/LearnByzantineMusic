import { frequencyHz } from '../../audio/tuning';
import { Phthong, type PhthongName } from '../music/phthong';
import type { RhythmCue } from '../music/rhythm-timeline';

import { DIATONIC, modeLadder } from './scales';

/**
 * The two systems of the 1881 Committee side by side (§ 49 and its note, pp. 47–48; ClickUp 1amndjnwybb): the διαπασών
 * starts again at the eighth φθόγγος, the τροχός at the fifth. Drawn and played on the page «Πεντάχορδο ή τροχός» only:
 * every scale of the app is a διαπασών. Three pentachords, as the note builds them: Πα–Κε, the one above it with Κε
 * taken as Πα, and the one under it with Πα taken as Κε. Nothing is typed in twice: both come from the diatonic scale.
 */
export type System = 'diapason' | 'trochos';

export interface SystemsRow {
  readonly phthong: Phthong;
  /** The φθόγγος it is taken as in the τροχός; null inside the first pentachord, where it stays itself. */
  readonly takenAs: PhthongName | null;
  /** Where it stands in each system, in μόρια above the tuning's Νη. */
  readonly diapason: number;
  readonly trochos: number;
}

const PENTACHORD_NAMES: readonly PhthongName[] = ['PA', 'VOU', 'GA', 'DI', 'KE'];
/** Πα–Βου, Βου–Γα, Γα–Δι and Δι–Κε, in μόρια. */
export const PENTACHORD = DIATONIC.intervals.slice(0, 4);

const LADDER = [...modeLadder(DIATONIC, 0).steps].reverse();
const rungOf = (phthong: Phthong): number => LADDER.findIndex((step) => step.phthong.equals(phthong));
const PA = rungOf(new Phthong('PA'));

/** How far [steps] φθόγγοι above Πα (under it when negative) stand from it in the τροχός. */
function trochosMoria(steps: number): number {
  const whole = Math.floor(steps / PENTACHORD.length);
  const rest = steps - whole * PENTACHORD.length;
  const sum = (intervals: readonly number[]): number => intervals.reduce((a, b) => a + b, 0);
  return whole * sum(PENTACHORD) + sum(PENTACHORD.slice(0, rest));
}

function takenAs(steps: number): PhthongName | null {
  if (steps >= PENTACHORD.length) return PENTACHORD_NAMES[steps - PENTACHORD.length];
  return steps <= 0 ? PENTACHORD_NAMES[steps + PENTACHORD.length] : null;
}

/** From the low Δι up to Βου΄, low → high. */
export const SYSTEMS_ROWS: readonly SystemsRow[] = LADDER.slice(
  PA - PENTACHORD.length,
  PA + 2 * PENTACHORD.length + 1,
).map((step, index) => {
  const steps = index - PENTACHORD.length;
  return {
    phthong: step.phthong,
    takenAs: takenAs(steps),
    diapason: step.moriaFromNi,
    trochos: LADDER[PA].moriaFromNi + trochosMoria(steps),
  };
});

/** The part of each system that then starts again, both from Πα: its lowest and its highest row. */
export const SYSTEM_SPANS: Readonly<Record<System, readonly [number, number]>> = {
  diapason: [PENTACHORD.length, PENTACHORD.length + DIATONIC.intervals.length],
  trochos: [PENTACHORD.length, 2 * PENTACHORD.length],
};

/** ms from one φθόγγος to the next; the last one is held twice as long. */
export const SYSTEM_STEP_MS = 450;

/** What «Άκου» plays: every φθόγγος of [system], from the lowest up. */
export function systemCues(system: System): RhythmCue[] {
  const sounds = SYSTEMS_ROWS.map((row, note): RhythmCue => ({
    type: 'sound',
    atMillis: note * SYSTEM_STEP_MS,
    note,
    frequencyHz: frequencyHz(row[system]),
  }));
  return [...sounds, { type: 'end', atMillis: (sounds.length + 1) * SYSTEM_STEP_MS }];
}
