/** A page turn in the lectern's reader: one page on, or one back. */
export type PageTurn = 1 | -1;

/**
 * How a finger turns a page, as plain rules from the native `LecternPageTurns` (ClickUp 1amndjntq9e, PR 4). The keys
 * never reach the page: `LecternKeys.kt` and `LecternKeys.swift` read them before the system.
 *
 * - A tap: the left third of the page goes back, the right third on, and the middle shows or hides the bars.
 * - A swipe: right to left is on, as on paper. A shorter drag, or one that goes more up or down, turns nothing.
 */

/** What a tap [x] px from the page's left side does, on a page [width] px wide. */
export function turnForTap(x: number, width: number): PageTurn | 'bars' {
  if (width <= 0) return 'bars';
  if (x < width / 3) return -1;
  return x > (width * 2) / 3 ? 1 : 'bars';
}

/** A drag at least this long, in px, turns the page. */
export const SWIPE_THRESHOLD = 56;

/** A press that moved further than this, in px, is a drag and no tap. */
export const TAP_SLOP = 16;

/** The whole drag, positive to the right and down. */
export function turnForSwipe(dragX: number, dragY: number): PageTurn | null {
  if (Math.abs(dragX) < SWIPE_THRESHOLD || Math.abs(dragX) <= Math.abs(dragY)) return null;
  return dragX < 0 ? 1 : -1;
}

/** [current] after a turn, kept inside a PDF of [pageCount] pages. */
export function turnedPage(current: number, turn: PageTurn, pageCount: number): number {
  return Math.max(0, Math.min(current + turn, pageCount - 1));
}
