import { ChangeDetectionStrategy, Component, input, output, signal } from '@angular/core';
import { IonIcon, IonPopover, IonToggle } from '@ionic/angular';
import { TranslocoPipe } from '@jsverse/transloco';

import type { IsonChoices } from '../../logic/modes/ison-drone';
import type { LadderStep } from '../../logic/music/mode-ladder';
import type { Phthong } from '../../logic/music/phthong';
import { placeDropdownMenu } from '../../theme/dropdown-menu';
import { registerMaterialIcons } from '../../theme/material-icons';

/** What the ison can hold for the current mode, and the rung it holds now. */
export interface IsonState {
  readonly choices: IsonChoices;
  readonly held: LadderStep;
  readonly onBase: boolean;
}

/**
 * «Ισοκράτημα», ported from the native `IsonDroneCard` and `IsonNoteSelector` (ClickUp 1amndjntq9b): the switch,
 * naming the φθόγγος it holds so the singer knows what they chant against, and «Ίσον σε…» to move it. The move is a
 * menu, not a tap on the ladder, because a tap there already plays a tone: the mode's δεσπόζοντες first, then the
 * other φθόγγοι, then the way back to the base; and «Συνέχισε στο παρασκήνιο» on a phone. The page owns the ison itself.
 */
@Component({
  selector: 'app-ison-card',
  standalone: true,
  imports: [IonIcon, IonPopover, IonToggle, TranslocoPipe],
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

  readonly menuOpen = signal(false);
  /** The tap that opened the menu; it hangs under the field as Material's `DropdownMenu` places it. */
  menuEvent?: Event;

  constructor() {
    registerMaterialIcons();
  }

  openMenu(event: Event): void {
    this.menuEvent = event;
    this.menuOpen.set(true);
  }

  /** The menu, under its [field] (`placeDropdownMenu`). */
  placeMenu(event: Event, field: HTMLElement): void {
    placeDropdownMenu(event.target as HTMLElement, field);
  }

  choose(phthong: Phthong | null): void {
    this.menuOpen.set(false);
    this.chosen.emit(phthong);
  }
}
