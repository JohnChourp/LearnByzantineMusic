import { ChangeDetectionStrategy, Component, type OnDestroy, input, output, signal, viewChild } from '@angular/core';
import { IonIcon, IonPopover } from '@ionic/angular';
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
 * «Ίσον σε…», ported from the native `IsonNoteSelector` (ClickUp 1amndjntq9b): a menu with the mode's δεσπόζοντες
 * first, then the other φθόγγοι, then the way back to the base. The 8 Ήχοι page and the lectern share it.
 */
@Component({
  selector: 'app-ison-selector',
  standalone: true,
  imports: [IonIcon, IonPopover, TranslocoPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './ison-selector.component.html',
  styleUrl: './ison-selector.component.scss',
})
export class IsonSelectorComponent implements OnDestroy {
  readonly ison = input.required<IsonState>();
  /** «Ίσον σε» inside the field, where nothing above it says so. */
  readonly labelled = input(false);
  /** A φθόγγος to hold, or null for the mode's base. */
  readonly chosen = output<Phthong | null>();

  readonly menuOpen = signal(false);
  private readonly menu = viewChild.required(IonPopover);
  /** The tap that opened the menu; it hangs under the field as Material's `DropdownMenu` places it. */
  menuEvent?: Event;

  constructor() {
    registerMaterialIcons();
  }

  /** The menu lies outside the dialog or the page of its field, and would outlive them on the screen. */
  ngOnDestroy(): void {
    if (this.menuOpen()) void this.menu().dismiss();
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
