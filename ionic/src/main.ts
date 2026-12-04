import { inject, provideAppInitializer } from '@angular/core';
import { bootstrapApplication } from '@angular/platform-browser';
import { RouteReuseStrategy, provideRouter, withComponentInputBinding } from '@angular/router';
import { IonicRouteStrategy, provideIonicAngular } from '@ionic/angular';

import { AppComponent } from './app/app.component';
import { routes } from './app/app.routes';
import { LanguageFlow } from './app/i18n/language-flow';
import { provideAppTransloco } from './app/i18n/transloco';
import { AppFontScale } from './app/settings/app-font-scale';
import { AppTheme } from './app/settings/app-theme';

bootstrapApplication(AppComponent, {
  providers: [
    { provide: RouteReuseStrategy, useClass: IonicRouteStrategy },
    // Material look on Android and on the iPhone alike (decision 9 of subtask 00: same look as the native app).
    provideIonicAngular({ mode: 'md' }),
    provideRouter(routes, withComponentInputBinding()),
    provideAppTransloco(),
    // The saved language before the first screen, as the native BaseActivity sets the locale before it inflates.
    provideAppInitializer(() => inject(LanguageFlow).applySavedLanguage()),
    // The saved theme too, as BaseActivity applies it before anything inflates.
    provideAppInitializer(() => inject(AppTheme).applySaved()),
    // And the saved size of the letters, as BaseActivity wraps its context with it.
    provideAppInitializer(() => inject(AppFontScale).applySaved()),
  ],
});
