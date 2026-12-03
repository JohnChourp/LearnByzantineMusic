import { bootstrapApplication } from '@angular/platform-browser';
import { RouteReuseStrategy, provideRouter, withComponentInputBinding } from '@angular/router';
import { IonicRouteStrategy, provideIonicAngular } from '@ionic/angular';

import { AppComponent } from './app/app.component';
import { routes } from './app/app.routes';

bootstrapApplication(AppComponent, {
  providers: [
    { provide: RouteReuseStrategy, useClass: IonicRouteStrategy },
    // Material look on Android and on the iPhone alike (decision 9 of subtask 00: same look as the native app).
    provideIonicAngular({ mode: 'md' }),
    provideRouter(routes, withComponentInputBinding()),
  ],
});
