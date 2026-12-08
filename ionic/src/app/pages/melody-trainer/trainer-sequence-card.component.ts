import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { IonIcon, IonRippleEffect } from '@ionic/angular';
import { TranslocoPipe } from '@jsverse/transloco';

/** One note row, as the native `TrainerNoteUi` draws it. */
export interface TrainerNoteRow {
  readonly index: number;
  /** The φθόγγος with its octave marks: «Πα΄», «Δι,». */
  readonly label: string;
  /** What the line shows: the φθόγγος, or its syllable once «Συλλαβές» is chosen. */
  readonly lineLabel: string;
  /** For a note with a syllable, the label the line is not showing, so both stay in sight; null otherwise. */
  readonly otherLabel: string | null;
  readonly syllable: string | null;
  /** Its length once the rhythm rules are applied, as the Trainer prints it: «1», «1,5». */
  readonly beats: string;
  readonly hasGorgo: boolean;
  readonly lengthChangeable: boolean;
  readonly gorgoToggleable: boolean;
  /** The note sounding now, or the one to sing now: the row glows amber. */
  readonly active: boolean;
  /** Sung right in a practice mode: the row turns green. */
  readonly matched: boolean;
}

/**
 * «Η σειρά σου», ported from the native `SequenceCard` (ClickUp 1amndjntq9c): the total, the φθόγγος sounding, and a
 * row per note with its length, its γοργόν, its syllable and its removal. It only draws [rows] and says which row was
 * pressed; the page changes the melody.
 */
@Component({
  selector: 'app-trainer-sequence-card',
  standalone: true,
  imports: [IonIcon, IonRippleEffect, TranslocoPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './trainer-sequence-card.component.html',
  styleUrl: './trainer-sequence-card.component.scss',
})
export class TrainerSequenceCardComponent {
  readonly rows = input.required<readonly TrainerNoteRow[]>();
  /** The melody's length in χρόνοι, as the Trainer prints it. */
  readonly total = input.required<string>();
  /** The note sounding, as the line shows it; null when nothing sounds. */
  readonly nowPlaying = input<string | null>(null);
  /** False while something sounds: no row changes then. */
  readonly enabled = input(true);

  /** A row's −, by its index. */
  readonly shorter = output<number>();
  /** A row's +, by its index. */
  readonly longer = output<number>();
  readonly gorgo = output<number>();
  readonly syllable = output<number>();
  readonly remove = output<number>();

  /** Drawn anew for each note, so each one fades in, as the native Crossfade does. */
  readonly nowPlayingShown = computed(() => {
    const playing = this.nowPlaying();
    return playing === null ? [] : [playing];
  });
}
