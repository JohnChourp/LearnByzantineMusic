import { ElementRef, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { IonRouterOutlet, NavController } from '@ionic/angular';

/**
 * A page's own back button, the native `finish()`: to the page below, or to [home] when this one was opened first. Only
 * the first press counts: while the page leaves, a second one would also leave the page below. Asked for in a field.
 */
export function injectPageBack(home = '/'): () => void {
  const nav = inject(NavController);
  const outlet = inject(IonRouterOutlet, { optional: true });
  const host = inject<ElementRef<HTMLElement>>(ElementRef, { optional: true })?.nativeElement;
  let left = false;
  // Shown again: the exit took away a page that a shortcut or a reminder had just opened over this one, so it is still
  // to leave.
  outlet?.stackWillChange.pipe(takeUntilDestroyed()).subscribe(({ enteringView }) => {
    if (host && enteringView.element.contains(host)) left = false;
  });
  return () => {
    if (left) return;
    left = true;
    if (outlet?.canGoBack()) nav.back();
    else void nav.navigateRoot(home, { animationDirection: 'back' });
  };
}
