import { Injectable, inject } from '@angular/core';
import { AlertController, NavController } from '@ionic/angular';
import { TranslocoService } from '@jsverse/transloco';
import { firstValueFrom } from 'rxjs';

import {
  AppLanguage,
  LANGUAGE_ENGLISH,
  LANGUAGE_GREEK,
  type LanguageCode,
  nativeLanguageName,
  normalizeLanguageCode,
} from '../settings/app-language';

/**
 * The language dialogs of the native app (ClickUp 1amndjntq98), from `MainActivity` and `SettingsActivity`:
 *
 * - On the first launch, until a language is confirmed, «Επιλογή γλώσσας» asks for one and cannot be dismissed.
 * - Choosing a language asks to confirm it **in that language**. Yes saves it, marks the first-launch choice
 *   done and starts the app again from the home in the new language; no goes back to the choice on the first
 *   launch, and just closes the dialog from the settings.
 *
 * Buttons keep the native order of an `AlertDialog` (negative on the left, positive on the right): English and
 * Ελληνικά, then cancel and accept.
 */
@Injectable({ providedIn: 'root' })
export class LanguageFlow {
  private readonly alerts = inject(AlertController);
  private readonly nav = inject(NavController);
  private readonly transloco = inject(TranslocoService);
  private readonly language = inject(AppLanguage);

  /** The saved language made active, before the first screen shows its texts. */
  async applySavedLanguage(): Promise<LanguageCode> {
    const code = await this.language.savedLanguageCode();
    await firstValueFrom(this.transloco.load(code));
    this.transloco.setActiveLang(code);
    document.documentElement.lang = code;
    return code;
  }

  /** `maybeShowLanguageOnboarding`: the first-launch choice, unless it was already made. */
  async maybeShowOnboarding(): Promise<void> {
    if (!(await this.language.isOnboardingCompleted())) {
      await this.showSelection();
    }
  }

  async showSelection(): Promise<void> {
    const alert = await this.alerts.create({
      header: this.transloco.translate('language_first_launch_title'),
      message: this.transloco.translate('language_first_launch_message'),
      backdropDismiss: false,
      cssClass: 'lbm-language-selection',
      buttons: [
        { text: nativeLanguageName(LANGUAGE_ENGLISH), handler: () => void this.confirm(LANGUAGE_ENGLISH, true) },
        { text: nativeLanguageName(LANGUAGE_GREEK), handler: () => void this.confirm(LANGUAGE_GREEK, true) },
      ],
    });
    await alert.present();
  }

  /** `showLanguageConfirmationDialog`: the question in [target]'s own language. */
  async confirm(target: string, isOnboardingFlow: boolean): Promise<void> {
    const code = normalizeLanguageCode(target);
    await firstValueFrom(this.transloco.load(code));
    const text = (key: string, args?: unknown[]) => this.transloco.translate(key, args && { args }, code);
    const alert = await this.alerts.create({
      header: text('language_change_confirm_title'),
      message: text('language_change_confirm_message', [nativeLanguageName(code)]),
      backdropDismiss: !isOnboardingFlow,
      cssClass: 'lbm-language-confirmation',
      buttons: [
        {
          text: text('language_change_confirm_cancel'),
          role: 'cancel',
          handler: () => {
            if (isOnboardingFlow) {
              void this.showSelection();
            }
          },
        },
        { text: text('language_change_confirm_accept'), handler: () => void this.accept(code) },
      ],
    });
    await alert.present();
  }

  private async accept(code: LanguageCode): Promise<void> {
    await this.language.saveLanguageCode(code);
    await this.language.setOnboardingCompleted(true);
    await this.applySavedLanguage();
    // `restartToMainActivity`: the home again, with nothing to go back to.
    await this.nav.navigateRoot('/', { animated: false });
  }
}
