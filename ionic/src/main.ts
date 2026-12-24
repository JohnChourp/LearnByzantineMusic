import { inject, provideAppInitializer } from '@angular/core';
import { bootstrapApplication } from '@angular/platform-browser';
import { RouteReuseStrategy, provideRouter, withComponentInputBinding } from '@angular/router';
import { Capacitor } from '@capacitor/core';
import { IonicRouteStrategy, provideIonicAngular } from '@ionic/angular';

import { AppComponent } from './app/app.component';
import { routes } from './app/app.routes';
import { LanguageFlow } from './app/i18n/language-flow';
import { provideAppTransloco } from './app/i18n/transloco';
import { LegacyMigration, MIGRATION_START_TIMEOUT_MS } from './app/prefs/legacy-migration';
import { openReplyChannel } from './app/prefs/reply-channel';
import { AppRecordings } from './app/recordings/app-recordings';
import { AppFontScale } from './app/settings/app-font-scale';
import { AppTheme } from './app/settings/app-theme';

// Before anything that asks the phone for something and waits.
openReplyChannel();

bootstrapApplication(AppComponent, {
  providers: [
    { provide: RouteReuseStrategy, useClass: IonicRouteStrategy },
    // Material look on Android and on the iPhone alike (decision 9 of subtask 00: same look as the native app).
    provideIonicAngular({
      mode: 'md',
      // The iPhone's keyboard with the bar above it is 386 px, not the 290 Ionic counts on, and hid the field being
      // written in (1amndjntq9e); the rest is room for a message that pushes the field down. Android needs none of
      // it: there the page gets shorter by itself.
      ...(Capacitor.getPlatform() === 'ios' ? { keyboardHeight: 420 } : {}),
    }),
    provideRouter(routes, withComponentInputBinding()),
    provideAppTransloco(),
    provideAppInitializer(() => {
      const migration = inject(LegacyMigration);
      const language = inject(LanguageFlow);
      const theme = inject(AppTheme);
      const fonts = inject(AppFontScale);
      const recordings = inject(AppRecordings);
      // First the native app's data, on the first launch after the update from Google Play: what the rest reads.
      return migration.runWithin(MIGRATION_START_TIMEOUT_MS).then(() => {
        // Recordings saved while no page was there to hear it, after the move: it may bring the list over. Not
        // waited for; the first screen does not depend on it.
        void recordings.start();
        return Promise.all([
          // The saved language before the first screen, as the native BaseActivity sets the locale before it inflates.
          language.applySavedLanguage(),
          // The saved theme too, as BaseActivity applies it before anything inflates.
          theme.applySaved(),
          // And the saved size of the letters, as BaseActivity wraps its context with it.
          fonts.applySaved(),
        ]);
      });
    }),
  ],
});
