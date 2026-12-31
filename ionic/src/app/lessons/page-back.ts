import { ElementRef, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { IonRouterOutlet, NavController } from '@ionic/angular';

/** A page's way out, which takes away the page that is shown: so it is taken once, and only by the page shown. */
export interface PageExit {
  /** The page is shown, and not on its way out. */
  canLeave(): boolean;
  /** Leaves with [go] if it can. True when the page is on its way out, false when another page is over it. */
  leave(go: () => void): boolean;
}

/** The [PageExit] of the page that asks for it, in a field. */
export function injectPageExit(): PageExit {
  const outlet = inject(IonRouterOutlet, { optional: true });
  const host = inject<ElementRef<HTMLElement>>(ElementRef, { optional: true })?.nativeElement;
  let shown = true;
  let left = false;
  // A shortcut or a notification opens a page over this one at any moment, also as it leaves: a late exit would take that
  // page away (ClickUp 1amndjnxbqn). Shown again, this one is still to leave.
  outlet?.stackWillChange.pipe(takeUntilDestroyed()).subscribe(({ enteringView }) => {
    if (!host) return;
    shown = enteringView.element.contains(host);
    if (shown) left = false;
  });
  const canLeave = (): boolean => shown && !left;
  return {
    canLeave,
    leave: (go) => {
      if (canLeave()) {
        left = true;
        go();
      }
      return left;
    },
  };
}

/**
 * A page's own back button, the native `finish()`: to the page below, or to [home] when this one was opened first. Only
 * the first press counts: while the page leaves, a second one would also leave the page below. Asked for in a field.
 * It answers as [PageExit.leave].
 */
export function injectPageBack(home = '/'): () => boolean {
  const nav = inject(NavController);
  const outlet = inject(IonRouterOutlet, { optional: true });
  const exit = injectPageExit();
  return () =>
    exit.leave(() => {
      if (outlet?.canGoBack()) nav.back();
      else void nav.navigateRoot(home, { animationDirection: 'back' });
    });
}
