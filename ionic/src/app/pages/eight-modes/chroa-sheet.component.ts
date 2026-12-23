import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { IonContent, IonIcon, IonRippleEffect } from '@ionic/angular';
import { TranslocoPipe } from '@jsverse/transloco';

import { chroaDiagram, chroaMovesText } from '../../logic/modes/chroa-diagram';
import { CHROAI, type ChroaName, signedMoria } from '../../logic/modes/chroai';
import type { ModeScaleDefinition } from '../../logic/modes/scales';

/** px per μόριο of the diagram: one octave is 216 px. */
const PX = 3;
const TOP = 28;
/** Under the octave: room for a Νη that a χρόα lowers, 8 μόρια at most (Ζυγός and Σπάθη on Πλ. Β΄), and its name. */
const BOTTOM = 36;

/**
 * «Τι είναι;» of the «Χρόα» card (ClickUp 1amndjnu38p, 04.3 and 05.1): what a χρόα is, then each of the three with its
 * sign, a few plain sentences and its diagram, the scale of the mode shown without and with it, drawn live from the
 * same numbers the ladder uses (07.2: ours, not an image from a book), and «Άκου τη διαφορά»; last, that the teachers
 * disagree on the numbers, and how a χρόα ends. A χρόα that does not fit the mode says so in place of its diagram.
 */
@Component({
  selector: 'app-chroa-sheet',
  standalone: true,
  imports: [IonContent, IonIcon, IonRippleEffect, TranslocoPipe],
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

  readonly height = 72 * PX + TOP + BOTTOM;
  readonly sections = computed(() =>
    CHROAI.map((chroa) => {
      const diagram = chroaDiagram(this.plain(), chroa);
      return {
        chroa,
        theory: `chroa_theory_${chroa.name.toLowerCase()}`,
        moves: chroaMovesText(this.plain(), chroa),
        rows: (diagram?.rows ?? []).map((row) => ({
          ...row,
          yBefore: this.y(row.before),
          yAfter: this.y(row.after),
          delta: row.after - row.before,
        })),
        fits: diagram !== null,
      };
    }),
  );

  readonly signed = signedMoria;

  private y(moria: number): number {
    return TOP + (72 - moria) * PX;
  }
}
