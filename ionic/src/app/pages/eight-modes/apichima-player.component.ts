import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { IonIcon } from '@ionic/angular';
import { TranslocoPipe } from '@jsverse/transloco';
import { addIcons } from 'ionicons';
import { play, stop } from 'ionicons/icons';

import type { ApichimaStep } from '../../logic/modes/apichima';

/**
 * «Άκου το απήχημα», ported from the native `ApichimaPlayer` (ClickUp 1amndjntq9b): play (a stop while it sounds)
 * and «Αργά», sharing one enabled state, and the syllables with the sounding one lit. Nothing shows for a text with no
 * steps. The page plays it, on the same touch tones as the ladder.
 */
@Component({
  selector: 'app-apichima-player',
  standalone: true,
  imports: [IonIcon, TranslocoPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './apichima-player.component.html',
  styleUrl: './apichima-player.component.scss',
})
export class ApichimaPlayerComponent {
  readonly steps = input.required<readonly ApichimaStep[]>();
  /** False when a φθόγγος of it is not on the ladder: better silent than a wrong pitch. */
  readonly playable = input.required<boolean>();
  readonly playing = input.required<boolean>();
  /** The step that is heard, or -1. */
  readonly index = input.required<number>();
  readonly toggled = output<void>();
  readonly slow = output<void>();

  constructor() {
    addIcons({ play, stop });
  }
}
