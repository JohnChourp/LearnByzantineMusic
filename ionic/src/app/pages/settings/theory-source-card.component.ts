import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { IonIcon, IonRippleEffect, NavController } from '@ionic/angular';
import { TranslocoPipe } from '@jsverse/transloco';

import { THEORY_SOURCE_ROUTE } from '../../lessons/theory-source-line.component';
import { registerMaterialIcons } from '../../theme/material-icons';

/** «Πηγή της θεωρίας» (ClickUp 1amndjnwycv), in the look of «Δεδομένα μάθησης»: opens the page of that name. */
@Component({
  selector: 'app-theory-source-card',
  standalone: true,
  imports: [IonIcon, IonRippleEffect, TranslocoPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './theory-source-card.component.html',
  styleUrls: ['./learning-data-card.component.scss'],
})
export class TheorySourceCardComponent {
  private readonly nav = inject(NavController);

  constructor() {
    registerMaterialIcons();
  }

  open(): void {
    void this.nav.navigateForward(THEORY_SOURCE_ROUTE);
  }
}
