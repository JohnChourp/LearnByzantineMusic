import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { IonIcon, IonRippleEffect } from '@ionic/angular';
import { TranslocoPipe } from '@jsverse/transloco';

/**
 * «Αναπαραγωγή», «Διακοπή» and «Καθαρισμός», ported from the native `TransportRow` (ClickUp 1amndjntq9c). It only
 * draws the three buttons, each on or off as the page says, and says which was pressed.
 */
@Component({
  selector: 'app-trainer-transport',
  standalone: true,
  imports: [IonIcon, IonRippleEffect, TranslocoPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './trainer-transport.component.html',
  styleUrl: './trainer-transport.component.scss',
})
export class TrainerTransportComponent {
  readonly playEnabled = input.required<boolean>();
  readonly stopEnabled = input.required<boolean>();
  readonly clearEnabled = input.required<boolean>();
  readonly requestPlay = output();
  readonly requestStop = output();
  readonly requestClear = output();
}
