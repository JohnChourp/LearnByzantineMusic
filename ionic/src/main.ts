import { inject, provideAppInitializer } from '@angular/core';
import { bootstrapApplication } from '@angular/platform-browser';
import { RouteReuseStrategy, provideRouter, withComponentInputBinding } from '@angular/router';
import { IonicRouteStrategy, provideIonicAngular } from '@ionic/angular';

import { AppComponent } from './app/app.component';
import { routes } from './app/app.routes';
import { LanguageFlow } from './app/i18n/language-flow';
import { provideAppTransloco } from './app/i18n/transloco';
import { LegacyMigration, MIGRATION_START_TIMEOUT_MS } from './app/prefs/legacy-migration';
import { AppRecordings } from './app/recordings/app-recordings';
import { AppFontScale } from './app/settings/app-font-scale';
import { AppTheme } from './app/settings/app-theme';

bootstrapApplication(AppComponent, {
  providers: [
    { provide: RouteReuseStrategy, useClass: IonicRouteStrategy },
    // Material look on Android and on the iPhone alike (decision 9 of subtask 00: same look as the native app).
    provideIonicAngular({ mode: 'md' }),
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
