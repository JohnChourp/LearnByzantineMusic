import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { IonIcon, IonRange, IonRippleEffect } from '@ionic/angular';
import { TranslocoPipe } from '@jsverse/transloco';

import { RangeValueTextDirective } from '../eight-modes/range-value-text.directive';

/** The three sounds of «Ψάλλε μαζί» that have a volume of their own. */
export type SingAlongSound = 'melody' | 'ison' | 'metronome';

/** «Ψάλλε μαζί» as the card draws it, as the native `SingAlongUi`. */
export interface SingAlongState {
  readonly running: boolean;
  /** There is a line, and nothing else sounds. */
  readonly startEnabled: boolean;
  /** The round being played, from 1, while running; null otherwise. */
  readonly round: number | null;
  /** The guide's level in that round, as a percentage; 0 is silence. */
  readonly guidePercent: number | null;
  /** The lit note as the line shows it, while running, so the card can be read without the line. */
  readonly nowLabel: string | null;
  /** The line shows syllables instead of φθόγγοι. */
  readonly showSyllables: boolean;
  /** At least one note has a syllable; with none, the card says how to add them. */
  readonly hasSyllables: boolean;
  /** Each sound's volume, 0 … 100. */
  readonly volumes: Readonly<Record<SingAlongSound, number>>;
  /** The φθόγγος the ison holds: the ήχος's base, or Νη on «Διατονικός». */
  readonly isonLabel: string;
}

const VOLUME_ROWS: readonly { sound: SingAlongSound; icon: string; label: string }[] = [
  { sound: 'melody', icon: 'md-music-note', label: 'melody_trainer_sing_along_volume_melody' },
  { sound: 'ison', icon: 'md-graphic-eq', label: 'melody_trainer_sing_along_volume_ison' },
  { sound: 'metronome', icon: 'md-timer', label: 'melody_trainer_sing_along_volume_metronome' },
];

/**
 * «Ψάλλε μαζί», ported from the native `SingAlongCard` (ClickUp 1amndjntq9c): start and stop the loop, see which round
 * it is and how loud the guide still is, choose what the line shows, and set the three volumes. It only draws [state]
 * and says what was pressed or moved; the page runs the loop. The volumes and the line can change while it runs.
 */
@Component({
  selector: 'app-trainer-sing-along-card',
  standalone: true,
  imports: [IonIcon, IonRange, IonRippleEffect, TranslocoPipe, RangeValueTextDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './trainer-sing-along-card.component.html',
  styleUrl: './trainer-sing-along-card.component.scss',
})
export class TrainerSingAlongCardComponent {
  readonly state = input.required<SingAlongState>();

  readonly start = output<void>();
  readonly stop = output<void>();
  /** «Φθόγγους» (false) or «Συλλαβές» (true). */
  readonly showSyllables = output<boolean>();
  /** A volume moved to, 0 … 100. */
  readonly volume = output<{ readonly sound: SingAlongSound; readonly percent: number }>();

  readonly volumeRows = computed(() =>
    VOLUME_ROWS.map((row) => ({ ...row, percent: this.state().volumes[row.sound] })),
  );

  move(sound: SingAlongSound, value: unknown): void {
    const percent = Math.min(100, Math.max(0, Math.round(Number(value))));
    if (Number.isFinite(percent) && percent !== this.state().volumes[sound]) this.volume.emit({ sound, percent });
  }
}
