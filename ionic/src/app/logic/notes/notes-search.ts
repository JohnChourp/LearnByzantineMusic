import { normalizeSearchText } from '../search/search-normalizer';

/**
 * What the notes search box finds, ported from the native `NotesSearch` (ClickUp 1amndjntq97): every note
 * whose title or body contains the query once both are normalised, in the order given. Title and body are
 * searched apart, so a match never runs from one into the other. [indexNotes] normalises each note once
 * per list; [filterNotes] only compares strings.
 */
export interface SearchableNote {
  readonly title: string;
  readonly body: string;
}

export interface IndexedNote<T extends SearchableNote> {
  readonly note: T;
  readonly title: string;
  readonly body: string;
}

export function indexNotes<T extends SearchableNote>(notes: readonly T[]): IndexedNote<T>[] {
  return notes.map((note) => ({ note, title: normalizeSearchText(note.title), body: normalizeSearchText(note.body) }));
}

/** The notes containing [query], in the order given; a blank query keeps every note. */
export function filterNotes<T extends SearchableNote>(notes: readonly IndexedNote<T>[], query: string): T[] {
  const needle = normalizeSearchText(query);
  return notes.filter((n) => needle === '' || n.title.includes(needle) || n.body.includes(needle)).map((n) => n.note);
}
