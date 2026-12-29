import { Component, type OnInit, inject, viewChild } from '@angular/core';
import { Router } from '@angular/router';
import { App } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import { IonApp, IonRouterOutlet, NavController, Platform } from '@ionic/angular';

import { BackgroundIson } from './audio/background-ison';
import { LanguageFlow } from './i18n/language-flow';
import { EIGHT_MODES_ROUTE } from './learning/lesson-screens';
import { listenForEdgeBack } from './lessons/edge-back';
import { PracticeReminders } from './practice/practice-reminders';
import { AppShortcuts } from './shortcuts/app-shortcuts';
import { OPEN_OVERLAYS, closeOverlays } from './theme/open-overlays';

/**
 * Whether back leaves the app: on the first page only, and not while a dialog is up. Ionic hands back to an overlay
 * only when it can be dismissed, and the first launch's language dialog cannot: there, as natively, back does nothing.
 */
export function shouldLeaveApp(canGoBack: boolean, doc: Document): boolean {
  return !canGoBack && doc.querySelector(OPEN_OVERLAYS) === null;
}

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
  private readonly backgroundIson = inject(BackgroundIson);
  private readonly nav = inject(NavController);
  private readonly router = inject(Router);
  private readonly shortcuts = inject(AppShortcuts);
  private readonly reminders = inject(PracticeReminders);
  private readonly outlet = viewChild.required(IonRouterOutlet);

  ngOnInit(): void {
    // The first-launch language choice, over the home, as the native MainActivity shows it.
    void this.languageFlow.maybeShowOnboarding();
    // The background ison's notification opens «8 Ήχοι» on its mode, and «Αναπαραγωγή» sounds it again there
    // (ClickUp 1amndjntq9b, PR 6b): only a visible page may start the service.
    this.backgroundIson.connect();
    this.backgroundIson.opens.subscribe((open) => {
      const queryParams: Record<string, string> = { mode: open.modeKey, opened: String(Date.now()) };
      if (open.play && open.index >= 0) queryParams['ison'] = String(open.index);
      closeOverlays(document);
      void this.nav.navigateForward(EIGHT_MODES_ROUTE, { queryParams });
    });
    // The app icon's shortcuts «Νέα ηχογράφηση» and «Ίσο» (ClickUp 1amndjntq9b, PR 7).
    this.shortcuts.connect();
    // The daily practice reminder (ClickUp 1amndjntq9c, PR 9): set again at every start, and a tap opens the practice.
    this.reminders.connect();
    // Android's back on the home leaves the app, as on the native one (ClickUp 1amndjntq9b): since Android 12 a
    // launcher activity is moved to the back rather than finished, and that is what minimizing does.
    if (Capacitor.getPlatform() === 'android') {
      this.platform.backButton.subscribeWithPriority(LEAVE_APP_PRIORITY, () => {
        if (shouldLeaveApp(this.outlet().canGoBack(), document)) void App.minimizeApp();
      });
    }
    // The iPhone has no back to press: a swipe from the left edge is one (ClickUp 1amndjnuznb). A page that the phone
    // loaded again by itself has none below it, and goes to the home, as most arrows do («Ανάλυση φθόγγων»'s goes to
    // «Ηχογραφήσεις»).
    if (Capacitor.getPlatform() === 'ios') {
      const onHome = (): boolean => this.router.url === '/';
      listenForEdgeBack(document, () => !onHome());
      this.platform.backButton.subscribeWithPriority(LEAVE_APP_PRIORITY, () => {
        if (onHome() || !shouldLeaveApp(this.outlet().canGoBack(), document)) return;
        void this.nav.navigateRoot('/', { animationDirection: 'back' });
      });
    }
  }
}
