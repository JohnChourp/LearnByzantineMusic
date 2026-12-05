import { Component, type OnInit, inject, viewChild } from '@angular/core';
import { App } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import { IonApp, IonRouterOutlet, Platform } from '@ionic/angular';

import { LanguageFlow } from './i18n/language-flow';

/** After Ionic's own handlers: an open dialog or menu closes, a page goes back, and only then the app leaves. */
const LEAVE_APP_PRIORITY = -1;

@Component({
  selector: 'app-root',
  templateUrl: 'app.component.html',
  imports: [IonApp, IonRouterOutlet],
})
export class AppComponent implements OnInit {
  private readonly languageFlow = inject(LanguageFlow);
  private readonly platform = inject(Platform);
  private readonly outlet = viewChild.required(IonRouterOutlet);

  ngOnInit(): void {
    // The first-launch language choice, over the home, as the native MainActivity shows it.
    void this.languageFlow.maybeShowOnboarding();
    // Android's back on the home leaves the app, as on the native one (ClickUp 1amndjntq9b): since Android 12 a
    // launcher activity is moved to the back rather than finished, and that is what minimizing does.
    if (Capacitor.getPlatform() === 'android') {
      this.platform.backButton.subscribeWithPriority(LEAVE_APP_PRIORITY, () => {
        if (!this.outlet().canGoBack()) void App.minimizeApp();
      });
    }
  }
}
