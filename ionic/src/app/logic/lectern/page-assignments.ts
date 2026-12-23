import { type IsonRequest, allIsonChoices, isonChoices } from '../modes/ison-drone';
import { modeLadder } from '../modes/scales';
import { clampBaseShift, combinedBaseShift } from '../music/base-shift';
import type { Mode } from '../music/mode';
import type { Phthong } from '../music/phthong';

/**
 * What the lectern's ison bar holds from [pageIndex] (from 0) on, until a later page says otherwise: a ήχος, the
 * page's own «Μεταφορά βάσης», and «Ίσον σε…»'s φθόγγος, null for the mode's base.
 */
export interface PageAssignment {
  readonly pageIndex: number;
  readonly mode: Mode;
  readonly baseShiftMoria: number;
  readonly isonChoice: Phthong | null;
}

/**
 * The page → ήχος map of one PDF, ported from the native `PageAssignments.kt` with its rules (ClickUp 1amndjntq9e,
 * PR 5). A page uses the latest assignment at or before it, so a ήχος is set where a hymn starts and covers the pages
 * after it. Every edit is written on the page the reader is on, starting from what holds there, and leaves the pages
 * before it as they were. Lists stay sorted, with at most one assignment per page; every function returns a new list.
 */
export type PageAssignments = readonly PageAssignment[];

/** The ison [assignment] sounds for a voice with this global shift: added at the point of use, never written back. */
export function isonOfPage(assignment: PageAssignment, globalShiftMoria: number): IsonRequest {
  return {
    mode: assignment.mode,
    baseShiftMoria: combinedBaseShift(assignment.baseShiftMoria, globalShiftMoria),
    choice: assignment.isonChoice,
  };
}

/** The assignment that holds on [pageIndex]: the latest one at or before it, or null. */
export function holdingOn(assignments: PageAssignments, pageIndex: number): PageAssignment | null {
  return assignments.reduce<PageAssignment | null>(
    (latest, one) =>
      one.pageIndex <= pageIndex && (latest === null || one.pageIndex > latest.pageIndex) ? one : latest,
    null,
  );
}

/** [pageIndex] carries its own assignment rather than follow an earlier page's. */
export function isSetOn(assignments: PageAssignments, pageIndex: number): boolean {
  return assignments.some((one) => one.pageIndex === pageIndex);
}

/** [assignments] with [assignment] on its page, replacing whatever that page had. */
export function assign(assignments: PageAssignments, assignment: PageAssignment): PageAssignments {
  return [...clearPage(assignments, assignment.pageIndex), assignment].sort((a, b) => a.pageIndex - b.pageIndex);
}

/** [assignments] without [pageIndex]'s own: that page follows the pages before it again. */
export function clearPage(assignments: PageAssignments, pageIndex: number): PageAssignments {
  return assignments.filter((one) => one.pageIndex !== pageIndex);
}

/**
 * [mode] chosen on [pageIndex]. A new ήχος starts on its own base, at the shift the user keeps for it on the 8 Ήχοι
 * page ([shiftForMode]); the one that already holds there keeps its shift and φθόγγος.
 */
export function chooseMode(
  assignments: PageAssignments,
  pageIndex: number,
  mode: Mode,
  shiftForMode: number,
): PageAssignments {
  const holding = holdingOn(assignments, pageIndex);
  return assign(
    assignments,
    holding?.mode === mode
      ? { ...holding, pageIndex }
      : { pageIndex, mode, baseShiftMoria: clampBaseShift(shiftForMode), isonChoice: null },
  );
}

/** The shift moved on [pageIndex]; unchanged when no ήχος holds there yet. */
export function chooseShift(assignments: PageAssignments, pageIndex: number, shiftMoria: number): PageAssignments {
  const holding = holdingOn(assignments, pageIndex);
  return holding
    ? assign(assignments, { ...holding, pageIndex, baseShiftMoria: clampBaseShift(shiftMoria) })
    : assignments;
}

/** «Ίσον σε…» on [pageIndex]: a φθόγγος, or null for the base. */
export function chooseIson(assignments: PageAssignments, pageIndex: number, choice: Phthong | null): PageAssignments {
  const holding = holdingOn(assignments, pageIndex);
  if (!holding) return assignments;
  const isonChoice = normalizedChoice(holding.mode, holding.baseShiftMoria, choice);
  return assign(assignments, { ...holding, pageIndex, isonChoice });
}

/**
 * [choice] as the app keeps it: null for the base, and for a φθόγγος off [mode]'s ladder, so no stored value can name
 * one it cannot sound. A φθόγγος of the ladder in an octave «Ίσον σε…» does not offer is kept in the one it does: Βαρύς
 * offered Νη΄ and Πα΄ until its base moved from Ζω to Γα, and a page set to them holds Νη and Πα (ClickUp 1amndjnwybn).
 */
export function normalizedChoice(mode: Mode, baseShiftMoria: number, choice: Phthong | null): Phthong | null {
  if (choice === null) return null;
  const ladder = modeLadder(mode, baseShiftMoria);
  const choices = isonChoices(mode, ladder);
  if (!choices || !ladder.stepFor(choice)) return null;
  const offered = allIsonChoices(choices).find((one) => one.name === choice.name);
  return offered && !offered.equals(choices.base) ? offered : null;
}
