import { heldIson, isonBase } from '../modes/ison-drone';
import { Phthong } from '../music/phthong';

import { guideGain } from './playback-planner';
import { type TrainerNote, notePitch } from './trainer-note';
import type { TrainerScale } from './trainer-scale';

/**
 * «Ψάλλε μαζί», ported from the native `SingAlong` (ClickUp 1amndjntq97): the ison under the loop, the
 * line's labels and the guide's level.
 */

/** The ison's φθόγγος: the mode's base, or Νη on «Διατονικός». */
export function singAlongIsonPhthong(scale: TrainerScale): Phthong {
  return scale.mode ? isonBase(scale.mode) : new Phthong('NI');
}

/**
 * Where the ison sounds: on the mode's own ladder at the scale's combined shift, with the melody's χρόα, as the
 * 8 Ήχοι page holds it, or on the Trainer's ladder for «Διατονικός». Null when it is not on the ladder.
 */
export function singAlongIsonFrequencyHz(scale: TrainerScale): number | null {
  if (!scale.mode) {
    return scale.ladder.stepFor(singAlongIsonPhthong(scale))?.frequencyHz ?? null;
  }
  return (
    heldIson({ mode: scale.mode, baseShiftMoria: scale.ladderShiftMoria, chroa: scale.chroa })?.frequencyHz ?? null
  );
}

/** The syllable when the learner shows syllables and the note has one, else the φθόγγος. */
export function singAlongLineLabel(note: TrainerNote, showSyllables: boolean): string {
  return (showSyllables ? note.syllable : null) ?? notePitch(note).label;
}

/** The guide's level in [round] as a whole percentage. */
export function guidePercent(round: number): number {
  return Math.round(Math.fround(Math.fround(guideGain(round)) * 100));
}

/** The three levels of the loop, 0 … 1 each, as 32-bit floats like the native `Volumes`. */
export interface SingAlongVolumes {
  readonly melody: number;
  readonly ison: number;
  readonly metronome: number;
}

export function singAlongVolumes(melody = 1, ison = 0.6, metronome = 0.6): SingAlongVolumes {
  const volumes = { melody: Math.fround(melody), ison: Math.fround(ison), metronome: Math.fround(metronome) };
  if (!Object.values(volumes).every((v) => v >= 0 && v <= 1)) {
    throw new Error(`volumes are 0 … 1: ${JSON.stringify(volumes)}`);
  }
  return volumes;
}

export const DEFAULT_SING_ALONG_VOLUMES = singAlongVolumes();
