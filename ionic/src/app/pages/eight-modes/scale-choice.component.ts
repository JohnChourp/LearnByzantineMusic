import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { IonRippleEffect } from '@ionic/angular';
import { TranslocoPipe } from '@jsverse/transloco';

import type { SecondScale } from '../../logic/modes/second-scales';

/**
 * «Κλίμακα» (ClickUp 1amndjnwyb3, 8, 55, 56), under the mode's picker in the three ήχοι that have a second scale: the
 * mode's own and the second as one radio group, and a line on the one chosen, which a screen reader hears as it
 * changes. The page owns the choice.
 */
@Component({
  selector: 'app-scale-choice',
  standalone: true,
  imports: [IonRippleEffect, TranslocoPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './scale-choice.component.html',
  styleUrl: './scale-choice.component.scss',
})
export class ScaleChoiceComponent {
  readonly scale = input.required<SecondScale>();
  /** The second scale is the one chosen. */
  readonly second = input.required<boolean>();
  readonly chosen = output<boolean>();

  readonly options = computed(() => [
    { second: false, label: this.scale().ownLabel },
    { second: true, label: this.scale().label },
  ]);

  /** The arrow keys of a radio group: with two chips, each of them goes to the other. */
  step(event: KeyboardEvent, from: boolean): void {
    if (!['ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp'].includes(event.key)) return;
    event.preventDefault();
    this.chosen.emit(!from);
    const chips = (event.currentTarget as HTMLElement).parentElement?.querySelectorAll<HTMLElement>('[role="radio"]');
    chips?.[from ? 0 : 1]?.focus();
  }
}
