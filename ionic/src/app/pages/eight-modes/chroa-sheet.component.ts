import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { IonContent, IonIcon, IonRippleEffect } from '@ionic/angular';
import { TranslocoPipe } from '@jsverse/transloco';

import { chroaDiagram, chroaMovesText } from '../../logic/modes/chroa-diagram';
import { CHROAI, type ChroaName } from '../../logic/modes/chroai';
import type { ModeScaleDefinition } from '../../logic/modes/scales';

import { ScaleDiagramComponent } from './scale-diagram.component';

/**
 * «Τι είναι;» of the «Χρόα» card (ClickUp 1amndjnu38p, 04.3 and 05.1): what a χρόα is, then each of the three with its
 * sign, a few plain sentences and its diagram, the scale of the mode shown without and with it, drawn live from the
 * same numbers the ladder uses (07.2: ours, not an image from a book), and «Άκου τη διαφορά»; last, how a χρόα ends. A
 * χρόα that does not fit the mode says so in place of its diagram.
 */
@Component({
  selector: 'app-chroa-sheet',
  standalone: true,
  imports: [IonContent, IonIcon, IonRippleEffect, ScaleDiagramComponent, TranslocoPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './chroa-sheet.component.html',
  styleUrl: './chroa-sheet.component.scss',
  // A modal's component is its page: Ionic sizes the sheet's content by it.
  host: { class: 'ion-page' },
})
export class ChroaSheetComponent {
  /** The mode's scale without a χρόα. */
  readonly plain = input.required<ModeScaleDefinition>();
  readonly listen = output<ChroaName>();
  readonly closed = output<void>();

  readonly sections = computed(() =>
    CHROAI.map((chroa) => {
      const diagram = chroaDiagram(this.plain(), chroa);
      return {
        chroa,
        theory: `chroa_theory_${chroa.name.toLowerCase()}`,
        moves: chroaMovesText(this.plain(), chroa),
        rows: diagram?.rows ?? [],
        fits: diagram !== null,
      };
    }),
  );
}
