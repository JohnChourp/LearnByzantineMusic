import { inject } from '@angular/core';
import { IonRouterOutlet, NavController } from '@ionic/angular';

/**
 * A page's own back button, the native `finish()`: to the page below, or to [home] when this one was opened first. Only
 * the first press counts: while the page leaves, a second one would also leave the page below. Asked for in a field.
 */
export function injectPageBack(home = '/'): () => void {
  const nav = inject(NavController);
  const outlet = inject(IonRouterOutlet, { optional: true });
  let left = false;
  return () => {
    if (left) return;
    left = true;
    if (outlet?.canGoBack()) nav.back();
    else void nav.navigateRoot(home, { animationDirection: 'back' });
  };
}
