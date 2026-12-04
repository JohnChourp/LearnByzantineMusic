import { Component, type OnInit, inject } from '@angular/core';
import { IonApp, IonRouterOutlet } from '@ionic/angular';

import { LanguageFlow } from './i18n/language-flow';

@Component({
  selector: 'app-root',
  templateUrl: 'app.component.html',
  imports: [IonApp, IonRouterOutlet],
})
export class AppComponent implements OnInit {
  private readonly languageFlow = inject(LanguageFlow);

  ngOnInit(): void {
    // The first-launch language choice, over the home, as the native MainActivity shows it.
    void this.languageFlow.maybeShowOnboarding();
  }
}
