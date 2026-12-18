import { TestBed } from '@angular/core/testing';
import { AlertController, Platform } from '@ionic/angular';
import { TranslocoService } from '@jsverse/transloco';
import { of, throwError } from 'rxjs';

import { AppLanguage } from '../settings/app-language';

import { LanguageFlow, ONBOARDING_BACK_BUTTON_PRIORITY } from './language-flow';

interface AlertButton {
  text: string;
  handler?: () => void;
}
interface AlertOptions {
  cssClass: string;
  buttons: AlertButton[];
}

/** The language flow against stand-ins for Ionic, Transloco and the saved settings. */
function setUp(options: { savedCode?: () => Promise<string>; failingLoads?: string[] } = {}) {
  const alerts: AlertOptions[] = [];
  const unsubscribe = vi.fn();
  const subscribeWithPriority = vi.fn(() => ({ unsubscribe }));
  const transloco = {
    load: vi.fn((code: string) => (options.failingLoads?.includes(code) ? throwError(() => new Error(code)) : of({}))),
    setActiveLang: vi.fn(),
    translate: vi.fn((key: string) => key),
  };
  const language = {
    savedLanguageCode: vi.fn(options.savedCode ?? (() => Promise.resolve('el'))),
    saveLanguageCode: vi.fn(() => Promise.resolve()),
    setOnboardingCompleted: vi.fn(() => Promise.resolve()),
    isOnboardingCompleted: vi.fn(() => Promise.resolve(false)),
  };
  TestBed.configureTestingModule({
    providers: [
      {
        provide: AlertController,
        useValue: {
          create: (alert: AlertOptions) => {
            alerts.push(alert);
            return Promise.resolve({ present: () => Promise.resolve() });
          },
        },
      },
      { provide: Platform, useValue: { backButton: { subscribeWithPriority } } },
      { provide: TranslocoService, useValue: transloco },
      { provide: AppLanguage, useValue: language },
    ],
  });
  const restartApp = vi
    .spyOn(LanguageFlow.prototype as unknown as { restartApp(): void }, 'restartApp')
    .mockImplementation(() => undefined);
  /** Presses [text] on the [nth] alert of [cssClass] (from 1), once that alert is up. */
  const press = async (cssClass: string, nth: number, text: string) => {
    const shown = () => alerts.filter((a) => a.cssClass === cssClass);
    await vi.waitFor(() => expect(shown().length).toBeGreaterThanOrEqual(nth));
    shown()
      [nth - 1].buttons.find((b) => b.text === text)
      ?.handler?.();
  };
  return {
    flow: TestBed.inject(LanguageFlow),
    alerts,
    transloco,
    language,
    subscribeWithPriority,
    unsubscribe,
    restartApp,
    press,
  };
}

describe('LanguageFlow', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('applySavedLanguage', () => {
    beforeEach(() => {
      vi.spyOn(console, 'error').mockImplementation(() => undefined);
    });

    it('makes the saved language active', async () => {
      const { flow, transloco } = setUp({ savedCode: () => Promise.resolve('en') });
      await expect(flow.applySavedLanguage()).resolves.toBe('en');
      expect(transloco.setActiveLang).toHaveBeenCalledWith('en');
      expect(document.documentElement.lang).toBe('en');
    });

    it('starts in Greek when the saved language cannot be read', async () => {
      const { flow, transloco } = setUp({ savedCode: () => Promise.reject(new Error('store')) });
      await expect(flow.applySavedLanguage()).resolves.toBe('el');
      expect(transloco.setActiveLang).toHaveBeenCalledWith('el');
    });

    it('starts in Greek when the English texts do not load', async () => {
      const { flow, transloco } = setUp({ savedCode: () => Promise.resolve('en'), failingLoads: ['en'] });
      await expect(flow.applySavedLanguage()).resolves.toBe('el');
      expect(transloco.load).toHaveBeenLastCalledWith('el');
      expect(transloco.setActiveLang).toHaveBeenCalledWith('el');
    });

    it('still starts when not even the Greek texts load', async () => {
      const { flow, transloco } = setUp({ failingLoads: ['el', 'en'] });
      await expect(flow.applySavedLanguage()).resolves.toBe('el');
      expect(transloco.setActiveLang).toHaveBeenCalledWith('el');
    });
  });

  describe('the first-launch choice', () => {
    it('takes Android back above the overlays until a language is accepted, then starts the app again', async () => {
      const { flow, language, subscribeWithPriority, unsubscribe, restartApp, press } = setUp();
      await flow.maybeShowOnboarding();
      expect(subscribeWithPriority).toHaveBeenCalledTimes(1);
      expect(subscribeWithPriority).toHaveBeenCalledWith(ONBOARDING_BACK_BUTTON_PRIORITY, expect.any(Function));
      expect(ONBOARDING_BACK_BUTTON_PRIORITY).toBeGreaterThan(100);

      // «Όχι» goes back to the choice, still holding back, with one handler only.
      await press('lbm-language-selection', 1, 'Ελληνικά');
      await press('lbm-language-confirmation', 1, 'language_change_confirm_cancel');
      await press('lbm-language-selection', 2, 'English');
      expect(subscribeWithPriority).toHaveBeenCalledTimes(1);
      expect(unsubscribe).not.toHaveBeenCalled();

      await press('lbm-language-confirmation', 2, 'language_change_confirm_accept');
      await vi.waitFor(() => expect(restartApp).toHaveBeenCalledTimes(1));
      expect(language.saveLanguageCode).toHaveBeenCalledWith('en');
      expect(language.setOnboardingCompleted).toHaveBeenCalledWith(true);
      expect(unsubscribe).toHaveBeenCalledTimes(1);
    });

    it('does not take back when the language is changed from the settings', async () => {
      const { flow, subscribeWithPriority } = setUp();
      await flow.confirm('en', false);
      expect(subscribeWithPriority).not.toHaveBeenCalled();
    });

    it('confirms from the settings in the app’s own dialog, and on the first launch in the framework’s', async () => {
      const { flow, alerts } = setUp();
      await flow.confirm('en', false);
      await flow.confirm('en', true);
      expect(alerts.map((alert) => alert.cssClass)).toEqual([
        'lbm-settings-language-confirmation',
        'lbm-language-confirmation',
      ]);
    });
  });
});
