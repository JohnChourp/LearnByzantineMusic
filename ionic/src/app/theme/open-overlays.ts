/** Every dialog, menu and sheet on the screen; not the toasts, which go by themselves. */
export const OPEN_OVERLAYS =
  ':is(ion-alert, ion-modal, ion-action-sheet, ion-popover, ion-loading, ion-picker):not(.overlay-hidden)';

/**
 * Closes whatever is open, unanswered, before a shortcut or a notification opens a page (ClickUp 1amndjntq9e):
 * Ionic keeps the overlays apart from their page, so they would stay on top of the new one. Natively the new screen
 * covers them.
 *
 * Two stay: the first launch's language dialogs, which no one may dismiss, and «Βρες τη φωνή σου», where a dismissal
 * is an answer; the «8 Ήχοι» page sets that one aside itself as it leaves.
 */
export function closeOverlays(doc: Document): void {
  for (const overlay of doc.querySelectorAll<HTMLIonModalElement>(OPEN_OVERLAYS)) {
    if (overlay.backdropDismiss === false || overlay.matches('.lbm-voice-dialog')) continue;
    overlay.dismiss().catch((error: unknown) => console.error('A dialog did not close.', error));
  }
}
