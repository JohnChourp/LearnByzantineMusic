import { ChangeDetectionStrategy, Component, input, linkedSignal, output } from '@angular/core';
import { IonInput, IonModal, IonRippleEffect } from '@ionic/angular';
import { TranslocoPipe } from '@jsverse/transloco';

import { MAX_SYLLABLE_LENGTH } from '../../logic/trainer/trainer-note';

/** The syllable dialog of one note: which note, how it is named, and its syllable now ('' for none). */
export interface SyllableDialog {
  readonly index: number;
  readonly phthongLabel: string;
  readonly syllable: string;
}

/**
 * Types the syllable of one note, ported from the native `SyllableDialog` (ClickUp 1amndjntq9c). Cut to
 * [MAX_SYLLABLE_LENGTH] as it is typed; the page cleans it again when it keeps it. «Αφαίρεση», shown when the note has
 * a syllable, takes it off, and the line shows that note's φθόγγος again.
 */
@Component({
  selector: 'app-trainer-syllable-dialog',
  standalone: true,
  imports: [IonInput, IonModal, IonRippleEffect, TranslocoPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './trainer-syllable-dialog.component.html',
  styleUrl: './trainer-syllable-dialog.component.scss',
})
export class TrainerSyllableDialogComponent {
  readonly dialog = input<SyllableDialog | null>(null);
  /** «Εντάξει» with what was typed, or «Αφαίρεση» with ''. */
  readonly saved = output<{ readonly index: number; readonly text: string }>();
  /** «Άκυρο», or the dialog closed by a press outside it or Back. */
  readonly dismissed = output<void>();

  readonly maxLength = MAX_SYLLABLE_LENGTH;

  /** The dialog still drawn while it closes, so it does not empty first. */
  readonly shown = linkedSignal<SyllableDialog | null, SyllableDialog | null>({
    source: this.dialog,
    computation: (dialog, previous) => dialog ?? previous?.value ?? null,
  });

  /** What is typed: the note's syllable each time a dialog opens, as the native `remember(dialog.index)`. */
  readonly text = linkedSignal(() => this.shown()?.syllable ?? '');
}
