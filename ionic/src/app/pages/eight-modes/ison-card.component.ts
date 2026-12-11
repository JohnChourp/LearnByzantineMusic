import { ChangeDetectionStrategy, Component, input, output, viewChild } from '@angular/core';
import { IonToggle } from '@ionic/angular';
import { TranslocoPipe } from '@jsverse/transloco';

import type { Phthong } from '../../logic/music/phthong';

import { IsonSelectorComponent, type IsonState } from './ison-selector.component';

/**
 * «Ισοκράτημα», ported from the native `IsonDroneCard` and `IsonNoteSelector` (ClickUp 1amndjntq9b): the switch,
 * naming the φθόγγος it holds so the singer knows what they chant against, and «Ίσον σε…» to move it. The move is a
 * menu, not a tap on the ladder, because a tap there already plays a tone: the mode's δεσπόζοντες first, then the
 * other φθόγγοι, then the way back to the base; and «Συνέχισε στο παρασκήνιο» on a phone. The page owns the ison itself.
 */
@Component({
  selector: 'app-ison-card',
  standalone: true,
  imports: [IonToggle, IsonSelectorComponent, TranslocoPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './ison-card.component.html',
  styleUrl: './ison-card.component.scss',
})
export class IsonCardComponent {
  /** Null when the mode's base is not on the ladder: the switch is then off limits. */
  readonly ison = input.required<IsonState | null>();
  readonly on = input.required<boolean>();
  /** «Συνέχισε στο παρασκήνιο», or null where it is not offered (a browser has no background). */
  readonly background = input<boolean | null>(null);
  readonly toggled = output<boolean>();
  /** A φθόγγος to hold, or null for the mode's base. */
  readonly chosen = output<Phthong | null>();
  readonly backgroundChanged = output<boolean>();
  private readonly selector = viewChild(IsonSelectorComponent);

  /** The page is left: the menu of «Ίσον σε…» does not stay over the next one. */
  closeMenu(): void {
    this.selector()?.menuOpen.set(false);
  }
}
