import { ChangeDetectionStrategy, Component, computed, input, linkedSignal, model, output } from '@angular/core';
import { IonIcon, IonInput, IonModal, IonRippleEffect } from '@ionic/angular';
import { TranslocoPipe } from '@jsverse/transloco';

import { modeNameKey } from '../../logic/music/mode-resources';
import { type ExerciseBook, MAX_EXERCISES, MAX_NAME_LENGTH } from '../../logic/trainer/exercise-book';

/** A name the exercises refuse, as the native `ExerciseNameError`: the dialog stays open and says why. */
export type ExerciseNameError = 'NameBlank' | 'NameTooLong' | 'NameTaken' | 'Full' | 'NewerFormat';

/** The dialog that is open, as the native `ExerciseDialogUi`. */
export type ExerciseDialog =
  | { readonly kind: 'save'; readonly error: ExerciseNameError | null }
  | { readonly kind: 'rename'; readonly name: string; readonly error: ExerciseNameError | null }
  | { readonly kind: 'open' | 'delete'; readonly name: string };

const NAME_ERRORS: Readonly<Record<ExerciseNameError, { readonly key: string; readonly args: readonly number[] }>> = {
  NameBlank: { key: 'melody_trainer_exercise_name_blank', args: [] },
  NameTooLong: { key: 'melody_trainer_exercise_name_too_long', args: [MAX_NAME_LENGTH] },
  NameTaken: { key: 'melody_trainer_exercise_name_taken', args: [] },
  Full: { key: 'melody_trainer_exercise_full', args: [MAX_EXERCISES] },
  NewerFormat: { key: 'melody_trainer_exercises_newer', args: [] },
};

const CONFIRM_LABELS: Readonly<Record<ExerciseDialog['kind'], string>> = {
  save: 'melody_trainer_exercise_save',
  rename: 'melody_trainer_exercise_rename',
  open: 'melody_trainer_exercise_open',
  delete: 'melody_trainer_exercise_delete',
};

/**
 * «Οι ασκήσεις μου», ported from the native `TrainerExercisesCard` (ClickUp 1amndjntq9c): save the melody under a
 * name, and open, rename or delete a saved one. It only draws [book] and [dialog] and says what was pressed: the
 * rules are `ExerciseBook`'s and the page applies them, so a refused name comes back as the dialog's error. Deleting
 * always asks first; so does opening while a melody is being written, which the page decides.
 */
@Component({
  selector: 'app-trainer-exercises-card',
  standalone: true,
  imports: [IonIcon, IonInput, IonModal, IonRippleEffect, TranslocoPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './trainer-exercises-card.component.html',
  styleUrl: './trainer-exercises-card.component.scss',
})
export class TrainerExercisesCardComponent {
  readonly book = input.required<ExerciseBook>();
  readonly canSave = input.required<boolean>();
  /** False while something sounds: open, rename and delete do nothing then, and keep their look, as natively. */
  readonly enabled = input(true);
  readonly dialog = input.required<ExerciseDialog | null>();
  /** The name in the dialog's field; the page sets where it starts. */
  readonly draft = model.required<string>();

  readonly requestSave = output<void>();
  readonly requestOpen = output<string>();
  readonly requestRename = output<string>();
  readonly requestDelete = output<string>();
  /** The dialog's main button. */
  readonly confirmed = output<void>();
  /** «Άκυρο», or the dialog closed by a press outside it or Back. */
  readonly dismissed = output<void>();

  readonly maxNameLength = MAX_NAME_LENGTH;
  readonly confirmLabels = CONFIRM_LABELS;

  /** The dialog still drawn while it closes, so it does not empty first. */
  readonly shownDialog = linkedSignal<ExerciseDialog | null, ExerciseDialog | null>({
    source: this.dialog,
    computation: (dialog, previous) => dialog ?? previous?.value ?? null,
  });

  /** Each exercise: its name, then how many notes, its ήχος and its tempo. */
  readonly rows = computed(() =>
    this.book().exercises.map(({ name, melody }) => ({
      name,
      notes: melody.notes.length,
      scale: melody.scale.mode === null ? 'melody_trainer_scale_default' : modeNameKey(melody.scale.mode),
      bpm: melody.bpm,
    })),
  );

  errorKey(error: ExerciseNameError | null): { readonly key: string; readonly args: readonly number[] } | null {
    return error === null ? null : NAME_ERRORS[error];
  }
}
