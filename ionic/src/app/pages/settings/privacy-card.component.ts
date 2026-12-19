import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { Capacitor } from '@capacitor/core';
import { IonIcon, IonRippleEffect, ToastController } from '@ionic/angular';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';

import { ExternalPage, type ExternalPagePlugin } from '../../settings/external-page';
import { registerMaterialIcons } from '../../theme/material-icons';

/** The page the Play listing declares (native `PRIVACY_POLICY_URL`). */
const PRIVACY_POLICY_URL = 'https://github.com/JohnChourp/LearnByzantineMusic/blob/master/PRIVACY.md';

/** The native `Toast.LENGTH_LONG`. */
const TOAST_LONG_MS = 3500;

/**
 * «Πολιτική απορρήτου» (native `PrivacyCard`, ClickUp 1amndjnwev8), in the look of «Δεδομένα μάθησης». The page is a
 * link to another host, which the phone's browser opens: the app itself has no internet. On Android the app opens it
 * itself ([ExternalPage]), to say so when there is no browser, as natively.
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

  private readonly toasts = inject(ToastController);
  private readonly transloco = inject(TranslocoService);
  private page: ExternalPagePlugin = ExternalPage;

  constructor() {
    registerMaterialIcons();
  }

  /** For tests: another plugin. */
  usePage(page: ExternalPagePlugin): void {
    this.page = page;
  }

  async open(event: Event): Promise<void> {
    if (Capacitor.getPlatform() !== 'android') return;
    event.preventDefault();
    const { opened } = await this.page.open({ url: this.policyUrl }).catch(() => ({ opened: false }));
    if (opened) return;
    const toast = await this.toasts.create({
      message: this.transloco.translate('settings_privacy_no_browser'),
      duration: TOAST_LONG_MS,
      position: 'bottom',
    });
    await toast.present();
  }
}
