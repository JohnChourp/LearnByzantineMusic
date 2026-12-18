import { DOCUMENT, Injectable, inject } from '@angular/core';
import { AlertController, Platform } from '@ionic/angular';
import { TranslocoService } from '@jsverse/transloco';
import { type Subscription, firstValueFrom } from 'rxjs';

import {
  AppLanguage,
  LANGUAGE_ENGLISH,
  LANGUAGE_GREEK,
  type LanguageCode,
  nativeLanguageName,
  normalizeLanguageCode,
} from '../settings/app-language';

/** Above Ionic's overlays (100), so the first-launch dialogs get Android's back before anything else. */
export const ONBOARDING_BACK_BUTTON_PRIORITY = 101;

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
 *
 * The first-launch dialogs are `setCancelable(false)` natively, so Android's back does nothing while they are up.
 * Ionic leaves the back press of an alert that cannot be dismissed to the next handler (the router, or leaving the
 * app), so the flow takes it itself, above Ionic's overlays, from the first choice until a language is accepted.
 */
/** The first launch's confirmation, the framework dialog. */
export const LANGUAGE_CONFIRMATION = 'lbm-language-confirmation';
/** The confirmation from «Ρυθμίσεις», a Compose `AlertDialog` in the app's palette. */
export const SETTINGS_LANGUAGE_CONFIRMATION = 'lbm-settings-language-confirmation';

@Injectable({ providedIn: 'root' })
export class LanguageFlow {
  private readonly alerts = inject(AlertController);
  private readonly platform = inject(Platform);
  private readonly document = inject(DOCUMENT);
  private readonly transloco = inject(TranslocoService);
  private readonly language = inject(AppLanguage);
  private onboardingBack?: Subscription;

  /**
   * The saved language made active, before the first screen shows its texts. Whatever fails here, the app still
   * starts: an unreadable setting or texts that do not load fall back to Greek, the native default, and with not
   * even Greek loaded the app starts on the keys rather than on a blank screen.
   */
  async applySavedLanguage(): Promise<LanguageCode> {
    let code: LanguageCode = LANGUAGE_GREEK;
    try {
      code = await this.language.savedLanguageCode();
    } catch (error) {
      console.error('The saved language could not be read; using Greek.', error);
    }
    try {
      await firstValueFrom(this.transloco.load(code));
    } catch (error) {
      console.error(`The ${code} texts did not load.`, error);
      if (code !== LANGUAGE_GREEK) {
        code = LANGUAGE_GREEK;
        await firstValueFrom(this.transloco.load(code)).catch((greekError: unknown) => {
          console.error('The el texts did not load either.', greekError);
        });
      }
    }
    this.transloco.setActiveLang(code);
    this.document.documentElement.lang = code;
    return code;
  }

  /** `maybeShowLanguageOnboarding`: the first-launch choice, unless it was already made. */
  async maybeShowOnboarding(): Promise<void> {
    if (!(await this.language.isOnboardingCompleted())) {
      await this.showSelection();
    }
  }

  async showSelection(): Promise<void> {
    this.onboardingBack ??= this.platform.backButton.subscribeWithPriority(ONBOARDING_BACK_BUTTON_PRIORITY, () => {
      // Swallowed, as the native dialog ignores back.
    });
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

  /**
   * The question in [target]'s own language. On the first launch the framework dialog of the native
   * `showLanguageConfirmationDialog`; from «Ρυθμίσεις» the Compose `LanguageConfirmDialog` of `SettingsScreen`, in the
   * app's palette with its «translate» icon (ClickUp 1amndjntq9h, seen on the phone).
   */
  async confirm(target: string, isOnboardingFlow: boolean): Promise<void> {
    const code = normalizeLanguageCode(target);
    await firstValueFrom(this.transloco.load(code));
    const text = (key: string, args?: unknown[]) => this.transloco.translate(key, args && { args }, code);
    const alert = await this.alerts.create({
      header: text('language_change_confirm_title'),
      message: text('language_change_confirm_message', [nativeLanguageName(code)]),
      backdropDismiss: !isOnboardingFlow,
      cssClass: isOnboardingFlow ? LANGUAGE_CONFIRMATION : SETTINGS_LANGUAGE_CONFIRMATION,
      buttons: [
        {
          text: text('language_change_confirm_cancel'),
          role: 'cancel',
          cssClass: 'dialog-dismiss',
          handler: () => {
            if (isOnboardingFlow) {
              void this.showSelection();
            }
          },
        },
        {
          text: text('language_change_confirm_accept'),
          cssClass: 'dialog-confirm',
          handler: () => void this.accept(code),
        },
      ],
    });
    await alert.present();
  }

  private async accept(code: LanguageCode): Promise<void> {
    await this.language.saveLanguageCode(code);
    await this.language.setOnboardingCompleted(true);
    this.onboardingBack?.unsubscribe();
    this.onboardingBack = undefined;
    this.restartApp();
  }

  /**
   * `restartToMainActivity`: the app starts again from the home, with nothing to go back to, and every screen is
   * built anew in the saved language, text read once included. A route change cannot do that from the home itself,
   * where the router keeps the page it already has.
   */
  protected restartApp(): void {
    this.document.location.assign(this.document.baseURI);
  }
}
