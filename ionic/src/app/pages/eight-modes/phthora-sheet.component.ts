import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { IonContent, IonIcon, IonRippleEffect } from '@ionic/angular';
import { TranslocoPipe } from '@jsverse/transloco';

import { phthoraDiagram, phthoraMovesText } from '../../logic/modes/chroa-diagram';
import {
  ALL_PHTHORA_SIGNS,
  type PhthoraPlacement,
  phthoraByName,
  phthoraNameArgs,
  phthoraSign,
} from '../../logic/modes/phthorai';
import type { ModeScaleDefinition } from '../../logic/modes/scales';
import { PHTHONG_DISPLAY } from '../../logic/music/phthong';

import { PhthoraSignComponent } from './phthora-sign.component';
import { PhthoresComponent } from './phthores.component';
import { ScaleDiagramComponent } from './scale-diagram.component';

/**
 * «Τι είναι;» of the «Φθορά» card (ClickUp 1amndjnwyan, 06.3): what a φθορά does; the one chosen, with the diagram of the
 * mode's scale without and with it and «Άκου τη διαφορά»; every sign beside what it does; and how a φθορά ends.
 */
@Component({
  selector: 'app-phthora-sheet',
  standalone: true,
  imports: [
    IonContent,
    IonIcon,
    IonRippleEffect,
    PhthoraSignComponent,
    PhthoresComponent,
    ScaleDiagramComponent,
    TranslocoPipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './phthora-sheet.component.html',
  styleUrl: './chroa-sheet.component.scss',
  // A modal's component is its page: Ionic sizes the sheet's content by it.
  host: { class: 'ion-page' },
})
export class PhthoraSheetComponent {
  /** The mode's scale without a φθορά. */
  readonly plain = input.required<ModeScaleDefinition>();
  readonly placement = input.required<PhthoraPlacement | null>();
  readonly listen = output<void>();
  readonly closed = output<void>();

  readonly signs = ALL_PHTHORA_SIGNS;
  readonly chosen = computed(() => {
    const placement = this.placement();
    if (!placement) return null;
    const phthora = phthoraByName(placement.phthora)!;
    return {
      sign: phthoraSign(phthora.name),
      name: `phthora_name_${phthora.group}`,
      args: phthoraNameArgs(phthora),
      on: PHTHONG_DISPLAY[placement.on].displayName,
      moves: phthoraMovesText(this.plain(), placement),
      rows: phthoraDiagram(this.plain(), placement).rows,
    };
  });
}
