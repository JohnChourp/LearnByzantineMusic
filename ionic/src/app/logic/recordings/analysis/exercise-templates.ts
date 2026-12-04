import type { PhthongName } from '../../music/phthong';
import type { ExerciseBook } from '../../trainer/exercise-book';
import type { TrainerMelody } from '../../trainer/trainer-melody';

/** One saved exercise as the analysis offers it: its name and the φθόγγοι it would be compared with. */
export interface ExerciseChoice {
  readonly name: string;
  readonly phthongs: readonly PhthongName[];
}

/** «Από τις ασκήσεις μου». [newerFormat]: a newer app wrote the list, and none of it can be read here. */
export interface ExercisePicker {
  readonly choices: readonly ExerciseChoice[];
  readonly newerFormat: boolean;
}

/**
 * How an exercise of the Melody Trainer becomes an expected melody, ported from the native
 * `analysis/ExerciseTemplates.kt` (ClickUp 1amndjntq9a). Only the φθόγγοι are taken, in order: the
 * comparison ignores octaves and timing. The analysis only reads the Trainer's exercises.
 */
export function exercisePhthongs(melody: TrainerMelody): PhthongName[] {
  return melody.notes.map((note) => note.phthong);
}

/** The exercises of [book] in its own order, newest first; one without φθόγγοι is left out. */
export function exercisePicker(book: ExerciseBook): ExercisePicker {
  return {
    choices: book.exercises.flatMap((exercise) => {
      const phthongs = exercisePhthongs(exercise.melody);
      return phthongs.length === 0 ? [] : [{ name: exercise.name, phthongs }];
    }),
    newerFormat: book.isNewerFormat,
  };
}
