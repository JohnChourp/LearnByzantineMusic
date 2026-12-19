import { ChangeDetectionStrategy, Component } from '@angular/core';
import { IonIcon, IonRippleEffect } from '@ionic/angular';
import { TranslocoPipe } from '@jsverse/transloco';

import { registerMaterialIcons } from '../../theme/material-icons';

/** The page the Play listing declares (native `PRIVACY_POLICY_URL`). */
const PRIVACY_POLICY_URL = 'https://github.com/JohnChourp/LearnByzantineMusic/blob/master/PRIVACY.md';

/**
 * «Πολιτική απορρήτου» (native `PrivacyCard`, ClickUp 1amndjnwev8), in the look of «Δεδομένα μάθησης». The page is a
 * link to another host, which Capacitor hands to the phone's browser: the app itself has no internet.
 */
@Component({
  selector: 'app-privacy-card',
  standalone: true,
  imports: [IonIcon, IonRippleEffect, TranslocoPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './privacy-card.component.html',
  styleUrls: ['./learning-data-card.component.scss'],
})
export class PrivacyCardComponent {
  readonly policyUrl = PRIVACY_POLICY_URL;

  constructor() {
    registerMaterialIcons();
  }
}
