import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { IonIcon, IonRippleEffect } from '@ionic/angular';
import { TranslocoPipe } from '@jsverse/transloco';

import type { ChroaDefinition, ChroaName } from '../../logic/modes/chroai';

/** One chip of the card: a χρόα, and whether it fits the mode's scale. */
export interface ChroaOption {
  readonly chroa: ChroaDefinition;
  readonly fits: boolean;
}

/** The line under the chips: a string key and its arguments. */
export interface ChroaSummary {
  readonly key: string;
  readonly args: readonly (string | number)[];
}

/**
 * «Χρόα» (ClickUp 1amndjnu38p, 04.1), right under the ladder so its change shows at once: «Καμία», Ζυγός, Κλιτόν and
 * Σπάθη as one radio group, each with its sign from the app's font; a line saying what moved, which a screen reader
 * hears as it changes; and «Τι είναι;» for the theory sheet. A χρόα that does not fit the scale is disabled, with the
 * reason on a line of its own. The page owns the choice.
 */
@Component({
  selector: 'app-chroa-card',
  standalone: true,
  imports: [IonIcon, IonRippleEffect, TranslocoPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './chroa-card.component.html',
  styleUrl: './chroa-card.component.scss',
})
export class ChroaCardComponent {
  readonly options = input.required<readonly ChroaOption[]>();
  readonly selected = input.required<ChroaName | null>();
  readonly summary = input.required<ChroaSummary>();
  readonly chosen = output<ChroaName | null>();
  readonly info = output<void>();

  /** The arrow keys of a radio group: the next or previous chip that can be chosen, round the ends. */
  step(event: KeyboardEvent, from: number): void {
    const delta = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
    if (!delta) return;
    event.preventDefault();
    const names: (ChroaName | null)[] = [
      null,
      ...this.options()
        .filter((o) => o.fits)
        .map((o) => o.chroa.name),
    ];
    const current = names.indexOf(from === 0 ? null : this.options()[from - 1].chroa.name);
    const next = names[(current + delta + names.length) % names.length];
    this.chosen.emit(next);
    // By its place, not by what is checked: the new choice is drawn only later.
    const chips = (event.currentTarget as HTMLElement).parentElement?.querySelectorAll<HTMLElement>('[role="radio"]');
    chips?.[next === null ? 0 : this.options().findIndex((o) => o.chroa.name === next) + 1]?.focus();
  }
}
