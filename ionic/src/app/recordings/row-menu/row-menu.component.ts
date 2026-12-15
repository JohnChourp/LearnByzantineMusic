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
  /** A choice made, its menu still closing: the ⋮ waits, so the choice is neither lost nor the menu shut at once. */
  private closing = false;

  constructor() {
    registerMaterialIcons();
  }

  show(event: Event): void {
    if (this.open() || this.closing) return;
    this.menuEvent = event;
    this.picked = null;
    this.open.set(true);
  }

  place(event: Event, anchor: HTMLElement): void {
    placeDropdownMenu(event.target as HTMLElement, anchor);
  }

  pick(id: string): void {
    if (this.closing) return;
    this.picked = id;
    this.closing = true;
    this.open.set(false);
  }

  /** The action runs once the menu is gone, so a dialog it opens is not under it. */
  closed(anchor?: HTMLElement): void {
    this.open.set(false);
    this.closing = false;
    const picked = this.picked;
    this.picked = null;
    // Focus goes back to the ⋮, as a native menu returns it (TalkBack, VoiceOver, keyboard).
    anchor?.querySelector<HTMLElement>('ion-button')?.focus();
    if (picked !== null) this.chosen.emit(picked);
  }

  /** Focus starts on the first line, as natively. */
  presented(menu: HTMLElement): void {
    menu.querySelector<HTMLElement>('[role="menuitem"]')?.focus();
  }

  /** Up and down arrows (and Home, End) move between the lines, wrapping round; Escape is Ionic's own. */
  keydown(event: KeyboardEvent): void {
    const lines = Array.from((event.currentTarget as HTMLElement).querySelectorAll<HTMLElement>('[role="menuitem"]'));
    if (lines.length === 0) return;
    const at = lines.indexOf(event.target as HTMLElement);
    const next: Record<string, number> = {
      ArrowDown: (at + 1) % lines.length,
      ArrowUp: (at - 1 + lines.length) % lines.length,
      Home: 0,
      End: lines.length - 1,
    };
    const to = next[event.key];
    if (to === undefined) return;
    event.preventDefault();
    lines[to]?.focus();
  }
}
