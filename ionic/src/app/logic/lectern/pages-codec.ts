import { modeLadder } from '../modes/scales';
import { clampBaseShift } from '../music/base-shift';
import { modeFromKey } from '../music/mode';
import { Phthong } from '../music/phthong';
import { decodePhthong } from '../recordings/analysis/stored-phthongs';

import { type PageAssignment, type PageAssignments, normalizedChoice } from './page-assignments';

export const PAGES_SCHEMA_VERSION = 1;
/** The last page index a map may name. */
export const MAX_PAGE_INDEX = 99_999;

/** A map as read: `newer`, from an app this one cannot read, is left alone; `unreadable` is damaged. */
export type DecodedPages = PageAssignments | 'newer' | 'unreadable';

/**
 * The stored form of one PDF's page → ήχος map, under `lectern_pages_<sha256>`; ported from the native
 * `LecternPagesCodec.kt` (ClickUp 1amndjntq9e, PR 5). **Version 1 is on users' phones and is readable forever**:
 *
 * `{"schemaVersion":1,"assignments":[{"pageIndex":4,"mode":"plagal_first","shiftMoria":-3,"ison":{"phthong":"PA","octave":0}}]}`
 *
 * One map is always one text: the keys in this order, no spaces, pages ascending, and no `ison` for the mode's base.
 */
export function encodePages(assignments: PageAssignments): string {
  return JSON.stringify({
    schemaVersion: PAGES_SCHEMA_VERSION,
    assignments: [...assignments]
      .sort((a, b) => a.pageIndex - b.pageIndex)
      .map(({ pageIndex, mode, baseShiftMoria, isonChoice }) => ({
        pageIndex,
        mode: mode.key,
        shiftMoria: baseShiftMoria,
        ...(isonChoice && { ison: { phthong: isonChoice.name, octave: isonChoice.octave } }),
      })),
  });
}

/** All or nothing: one damaged entry, or a page set twice, refuses the whole map rather than guess at half of it. */
export function decodePages(stored: string | null): DecodedPages {
  return readPages(stored, normalizedChoice);
}

/**
 * What the «Δεδομένα μάθησης» import takes for [exported]: the map in today's form, or null when it is not in the form
 * [encodePages] writes or names a φθόγγος off the ladder. The two differ when a φθόγγος chosen in an older version is
 * the base today, or is offered in another octave — Γα or Νη΄ in Βαρύς, whose base was Ζω until v1.19.5 — and that must
 * not refuse the user's whole file (ClickUp 1amndjnwybn). The native `LecternPagesCodec.imported`.
 */
export function importedPages(exported: string): string | null {
  const asWritten = readPages(exported, (mode, shift, choice) =>
    choice && modeLadder(mode, shift).stepFor(choice) ? choice : null,
  );
  if (!Array.isArray(asWritten) || asWritten.length === 0 || encodePages(asWritten) !== exported) return null;
  const pages = decodePages(exported);
  return Array.isArray(pages) ? encodePages(pages) : null;
}

/** [choiceOf] turns the stored φθόγγος of an entry into its choice. */
function readPages(stored: string | null, choiceOf: typeof normalizedChoice): DecodedPages {
  if (stored === null) return [];
  const root = parsed(stored);
  if (!isRecord(root) || !isInteger(root['schemaVersion'])) return 'unreadable';
  if (root['schemaVersion'] > PAGES_SCHEMA_VERSION) return 'newer';
  const items = root['assignments'];
  if (root['schemaVersion'] !== 1 || !Array.isArray(items)) return 'unreadable';
  const assignments = items.map((item) => assignmentOf(item, choiceOf));
  if (!assignments.every((one) => one !== null)) return 'unreadable';
  if (new Set(assignments.map((one) => one.pageIndex)).size !== assignments.length) return 'unreadable';
  return assignments.sort((a, b) => a.pageIndex - b.pageIndex);
}

function assignmentOf(item: unknown, choiceOf: typeof normalizedChoice): PageAssignment | null {
  if (!isRecord(item)) return null;
  const { pageIndex, shiftMoria, ison } = item;
  const mode = typeof item['mode'] === 'string' ? modeFromKey(item['mode']) : null;
  if (!isInteger(pageIndex) || pageIndex < 0 || pageIndex > MAX_PAGE_INDEX) return null;
  if (!mode || !isInteger(shiftMoria)) return null;
  let choice: Phthong | null = null;
  if (ison !== undefined && ison !== null) {
    if (!isRecord(ison) || typeof ison['phthong'] !== 'string' || !isInteger(ison['octave'])) return null;
    const name = decodePhthong(ison['phthong']);
    if (!name) return null;
    choice = new Phthong(name, ison['octave']);
  }
  const baseShiftMoria = clampBaseShift(shiftMoria);
  return { pageIndex, mode, baseShiftMoria, isonChoice: choiceOf(mode, baseShiftMoria, choice) };
}

function parsed(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isInteger(value: unknown): value is number {
  return Number.isInteger(value);
}
