import { addIcons } from 'ionicons';
import { arrowBack } from 'ionicons/icons';

import { OPEN_OVERLAYS } from '../theme/open-overlays';

/** In CSS pixels: how near the left edge the finger goes down, and how far right it goes at least. */
const EDGE = 30;
const FAR_ENOUGH = 80;

/** Where a finger going right does something else: a slider, the drawings played by touch, a field, a page of a PDF. */
const OWN_FINGER = 'ion-range, app-scale-ladder, app-mode-keyboard, input, textarea, app-lectern-reader';

/**
 * The iPhone's way back, a swipe from the left edge (ClickUp 1amndjnuznb). It counts as Android's back once the finger
 * is lifted, so each page's own back holds: «Ηχογραφήσεις» asks while it records, the manager goes up a folder. Ionic's
 * own swipe, closed in the Material look, asks no page, starts on a slider too, and one that is let go of leaves its
 * page thinking that it was left.
 *
 * An arrow comes out of the edge as the finger moves, filled once lifting it goes back. None comes, and nothing goes
 * back, while [canLeave] says that the page has nowhere to go: the home.
 */
export function listenForEdgeBack(doc: Document, canLeave: () => boolean): void {
  const arrow = addArrow(doc);
  let start: { x: number; y: number } | null = null;
  const options = { capture: true, passive: true };
  const forget = (): void => {
    start = null;
    arrow.hide();
  };
  doc.addEventListener(
    'touchstart',
    ({ touches, target }) => {
      forget();
      const { clientX: x, clientY: y } = touches[0];
      // A second finger is no swipe.
      if (touches.length > 1 || x > EDGE || dialogUp(doc) || !isFree(target as Element) || !canLeave()) return;
      start = { x, y };
    },
    options,
  );
  doc.addEventListener(
    'touchmove',
    ({ touches }) => {
      if (start === null) return;
      const [right, down] = [touches[0].clientX - start.x, touches[0].clientY - start.y];
      // What lifting the finger here would do, so that the arrow never says more. Up or down is a scroll.
      if (isSideways(right, down) && !dialogUp(doc)) arrow.pull(right / FAR_ENOUGH, start.y);
      else arrow.hide();
    },
    options,
  );
  doc.addEventListener('touchcancel', forget, options);
  doc.addEventListener(
    'touchend',
    ({ changedTouches }) => {
      if (start === null) return;
      const [right, down] = [changedTouches[0].clientX - start.x, changedTouches[0].clientY - start.y];
      forget();
      if (right < FAR_ENOUGH || !isSideways(right, down)) return;
      // Ionic hands this event to its back handlers, as it does the one Capacitor sends on Android. A dialog that came up
      // under the moving finger would be the first of them.
      if (!dialogUp(doc)) doc.dispatchEvent(new Event('backbutton'));
    },
    options,
  );
}

/** The arrow of the edge (`theme/edge-back.scss`), out of sight until it is pulled. A picture: a screen reader has none. */
function addArrow(doc: Document): { pull(part: number, y: number): void; hide(): void } {
  addIcons({ arrowBack });
  const element = doc.createElement('div');
  element.className = 'edge-back';
  element.setAttribute('aria-hidden', 'true');
  const icon = doc.createElement('ion-icon');
  icon.setAttribute('name', 'arrow-back');
  element.append(icon);
  // Among the dialogs, which are over it by their own numbers: beside `ion-app` it would be over them all.
  (doc.querySelector('ion-app') ?? doc.body).append(element);
  return {
    /** [part] of the way that goes back, 1 and more is enough; [y] is where the finger went down. */
    pull(part, y) {
      element.style.top = `${y}px`;
      element.style.setProperty('--pull', String(Math.min(part, 1)));
      element.classList.add('edge-back--pulled');
      element.classList.toggle('edge-back--ready', part >= 1);
    },
    hide() {
      element.style.removeProperty('--pull');
      element.classList.remove('edge-back--pulled', 'edge-back--ready');
    },
  };
}

function isSideways(right: number, down: number): boolean {
  return right > 2 * Math.abs(down);
}

function dialogUp(doc: Document): boolean {
  return doc.querySelector(OPEN_OVERLAYS) !== null;
}

/** The finger is not on something that it moves itself. */
function isFree(target: Element): boolean {
  if (target.closest(OWN_FINGER) !== null) return false;
  // A row that scrolls sideways goes back to its start first.
  for (let at: Element | null = target; at !== null; at = at.parentElement) if (at.scrollLeft > 0) return false;
  return true;
}
