import { Component, input, output, signal } from '@angular/core';
import { IonButton, IonIcon, IonPopover } from '@ionic/angular';
import { TranslocoPipe } from '@jsverse/transloco';

import { placeDropdownMenu } from '../../theme/dropdown-menu';
import { registerMaterialIcons } from '../../theme/material-icons';

/** One line of a row's ⋮ menu: its text, its Material icon, and red for the destructive one. */
export interface RowMenuItem {
  readonly id: string;
  readonly labelKey: string;
  readonly icon: string;
  readonly danger?: boolean;
}

/**
 * A recordings row's ⋮ and its menu, as natively (`RecordingListItemRow`, `ManagerListItemRow`): Material 3's
 * `DropdownMenu` hanging from the button (`placeDropdownMenu`), not an action sheet from the bottom.
 */
@Component({
  selector: 'app-row-menu',
  standalone: true,
  imports: [IonButton, IonIcon, IonPopover, TranslocoPipe],
  templateUrl: './row-menu.component.html',
  // A tap in the menu, or on its ⋮, never reaches the row it sits in (which would open the recording).
  host: { '(click)': '$event.stopPropagation()' },
  styleUrl: './row-menu.component.scss',
})
export class RowMenuComponent {
  readonly items = input.required<readonly RowMenuItem[]>();
  /** The chosen line's id, once the menu has closed. */
  readonly chosen = output<string>();

  readonly open = signal(false);
  /** The tap that opened the menu. */
  menuEvent?: Event;
  private picked: string | null = null;

  constructor() {
    registerMaterialIcons();
  }

  show(event: Event): void {
    this.menuEvent = event;
    this.picked = null;
    this.open.set(true);
  }

  place(event: Event, anchor: HTMLElement): void {
    placeDropdownMenu(event.target as HTMLElement, anchor);
  }

  pick(id: string): void {
    this.picked = id;
    this.open.set(false);
  }

  /** The action runs once the menu is gone, so a dialog it opens is not under it. */
  closed(): void {
    this.open.set(false);
    const picked = this.picked;
    this.picked = null;
    if (picked !== null) this.chosen.emit(picked);
  }
}
