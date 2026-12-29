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
 */
export function listenForEdgeBack(doc: Document): void {
  let start: { x: number; y: number } | null = null;
  const options = { capture: true, passive: true };
  doc.addEventListener(
    'touchstart',
    ({ touches, target }) => {
      const { clientX: x, clientY: y } = touches[0];
      // A second finger is no swipe.
      start = touches.length === 1 && x <= EDGE && !dialogUp(doc) && isFree(target as Element) ? { x, y } : null;
    },
    options,
  );
  doc.addEventListener('touchcancel', () => (start = null), options);
  doc.addEventListener(
    'touchend',
    ({ changedTouches }) => {
      if (start === null) return;
      const [right, down] = [changedTouches[0].clientX - start.x, changedTouches[0].clientY - start.y];
      start = null;
      if (right < FAR_ENOUGH || right <= 2 * Math.abs(down)) return;
      // Ionic hands this event to its back handlers, as it does the one Capacitor sends on Android. A dialog that came up
      // under the moving finger would be the first of them.
      if (!dialogUp(doc)) doc.dispatchEvent(new Event('backbutton'));
    },
    options,
  );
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
