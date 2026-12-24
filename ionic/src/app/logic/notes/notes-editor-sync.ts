/** A note as the database keeps it: the native `NoteEntity`. */
export interface Note {
  readonly id: string;
  readonly title: string;
  readonly body: string;
  readonly createdAtEpochMs: number;
  readonly updatedAtEpochMs: number;
}

/** One save of the editor: exactly the text typed into [noteId]. */
export interface NoteSaveRequest {
  readonly noteId: string;
  readonly title: string;
  readonly body: string;
}

/** A note's text on its way to the database: its newest save still runs, or it failed after another note had opened. */
export interface UnstoredText {
  readonly request: NoteSaveRequest;
  readonly failed: boolean;
}

/** What the notes page shows, and what the rules below keep beside it. */
export interface NotesState {
  /** The notes the search finds, newest first. */
  readonly notes: readonly Note[];
  readonly selectedNoteId: string | null;
  readonly editorTitle: string;
  readonly editorBody: string;
  readonly searchQuery: string;
  // Not shown: what the database holds for the open note, the text of each note that it does not hold
  // yet, a created note waiting for its list, the open note while typing began it and no save of it has landed
  // ([beginNote]), and a note being deleted, which nothing may save again.
  readonly storedTitle: string;
  readonly storedBody: string;
  readonly unstored: ReadonlyMap<string, UnstoredText>;
  readonly noteToOpen: string | null;
  readonly begunNoteId: string | null;
  readonly noteBeingDeleted: string | null;
}

export const EMPTY_NOTES_STATE: NotesState = {
  notes: [],
  selectedNoteId: null,
  editorTitle: '',
  editorBody: '',
  searchQuery: '',
  storedTitle: '',
  storedBody: '',
  unstored: new Map(),
  noteToOpen: null,
  begunNoteId: null,
  noteBeingDeleted: null,
};

/** A state, and the save it asks for, if any. */
export interface NotesStep {
  readonly state: NotesState;
  readonly save: NoteSaveRequest | null;
}

/**
 * The notes editor against its own autosave, ported from the native `NotesEditorSync` (ClickUp 1amndjntq9e). Every
 * save sends the whole list back, the open note in it as it was saved: older by now than what has been typed since.
 *
 * - A save stores exactly what was typed, title and body, with no trimming ([noteToStore]).
 * - The editor is loaded from the database only when another note opens or the open note leaves the list. Any other
 *   list, the echo of the editor's own save too, leaves the editor alone.
 * - A created note opens as soon as the list with it has arrived ([onNoteCreated]).
 * - Text typed with no note open begins one ([beginNote]), which its first save writes. Native takes the text and
 *   stores it nowhere (ClickUp 1amndjnxbw4).
 * - A save is asked for only when the editor differs from what the database holds or is about to hold
 *   ([saveRequest]), never twice for the same text.
 * - Before the editor can lose the open note, its unsaved text is saved: a new search may hide it
 *   ([onSearchChanged]). A note being deleted is the exception: nothing saves it again ([onDeleteRequested]).
 * - The text of a note that was left stays here until the database holds it, so going back to the note never shows an
 *   older one. Native remembers one running save only, and forgets a failed one.
 * - An edit that takes the open note out of the search leaves it open until the search changes. Native opens another
 *   note under the user's typing.
 *
 * - An import replaces every note, and the editor with them ([onImportFinished]).
 *
 * The native `exitSaveRequest` has no place here: it saves again what a save cancelled with its screen would have lost,
 * and no save here is cancelled. Nor has `editorFollowsDatabase`: an import ends here after its list has arrived.
 */

/**
 * A list from the database, already filtered by the search, has arrived. With [keepOpen] the open note stays in the
 * editor also when the search does not find it: its own text has just changed, and typing may be going on.
 */
export function onNotesChanged(state: NotesState, notes: readonly Note[], keepOpen = false): NotesState {
  const listed = { ...state, notes };
  const created = notes.find((note) => note.id === state.noteToOpen);
  if (created) return { ...load(listed, created), noteToOpen: null };
  // The open note left the list (deleted, or hidden by the search), or none was open yet.
  if (!keepOpen && !notes.some((note) => note.id === state.selectedNoteId)) return load(listed, notes[0] ?? null);
  return listed;
}

/** The user opened a note of the list. Tapping the one already open keeps what is typed. */
export function openNote(state: NotesState, noteId: string): NotesState {
  const chosen = { ...state, noteToOpen: null };
  if (noteId === state.selectedNoteId) return chosen;
  const note = state.notes.find((n) => n.id === noteId);
  return note ? load(chosen, note) : state;
}

/** «Νέα σημείωση» created [noteId]: it opens now if its list is here, else with that list ([onNotesChanged]). */
export function onNoteCreated(state: NotesState, noteId: string): NotesState {
  return state.notes.some((note) => note.id === noteId) ? openNote(state, noteId) : { ...state, noteToOpen: noteId };
}

/** Typing with no note open begins [noteId], a new one: no list has it until its first save. */
export function beginNote(state: NotesState, noteId: string): NotesState {
  return { ...state, selectedNoteId: noteId, begunNoteId: noteId };
}

/**
 * Whether the open note stays in the editor as [all], every note of the database, arrives: it is one of them, or typing
 * began it and its first save has not landed. A note being deleted goes as soon as the list is without it.
 */
export function staysOpen(state: NotesState, all: readonly Note[]): boolean {
  const noteId = state.selectedNoteId;
  if (all.some(({ id }) => id === noteId)) return true;
  return noteId !== null && noteId === state.begunNoteId && noteId !== state.noteBeingDeleted;
}

export function onTitleEdited(state: NotesState, editorTitle: string): NotesState {
  return withoutEmptyBegun({ ...state, editorTitle });
}

export function onBodyEdited(state: NotesState, editorBody: string): NotesState {
  return withoutEmptyBegun({ ...state, editorBody });
}

/** With all of its text deleted before any save, a note that typing began is no note: none is open again. */
function withoutEmptyBegun(state: NotesState): NotesState {
  const { begunNoteId, editorTitle, editorBody, unstored } = state;
  if (begunNoteId === null || editorTitle !== '' || editorBody !== '' || unstored.has(begunNoteId)) return state;
  return { ...state, selectedNoteId: null, begunNoteId: null };
}

/** A new search. It can hide the open note, so the open note's unsaved text is saved first. */
export function onSearchChanged(state: NotesState, searchQuery: string): NotesStep {
  return saveOpenNote({ ...state, searchQuery });
}

/** The open note's unsaved text handed to a save, recorded as running; or no save ([saveRequest]). */
export function saveOpenNote(state: NotesState): NotesStep {
  const save = saveRequest(state);
  return save ? { state: withUnstored(state, { request: save, failed: false }), save } : { state, save };
}

/** The saves that failed for notes left since, to be run again and recorded as running. */
export function retryFailedSaves(state: NotesState): { state: NotesState; saves: readonly NoteSaveRequest[] } {
  const saves = [...state.unstored.values()].filter(({ failed }) => failed).map(({ request }) => request);
  return { state: saves.reduce((now, request) => withUnstored(now, { request, failed: false }), state), saves };
}

/** What a save should write now, or null: the database holds the editor's text, or a running save is writing it. */
export function saveRequest(state: NotesState): NoteSaveRequest | null {
  const noteId = state.selectedNoteId;
  if (noteId === null || noteId === state.noteBeingDeleted) return null;
  const running = state.unstored.get(noteId)?.request;
  // What the database will hold once the running save of this note, if any, has landed.
  const title = running?.title ?? state.storedTitle;
  const body = running?.body ?? state.storedBody;
  if (state.editorTitle === title && state.editorBody === body) return null;
  return { noteId, title: state.editorTitle, body: state.editorBody };
}

/** [request] is now what the database holds for its note. */
export function onSaveFinished(state: NotesState, request: NoteSaveRequest): NotesState {
  const ended = endSave(state, request);
  return request.noteId === state.selectedNoteId
    ? { ...ended, storedTitle: request.title, storedBody: request.body, begunNoteId: null }
    : ended;
}

/**
 * [request] did not reach the database. The open note's text counts as unsaved again, and the next save takes it; that
 * of a note left since is kept for when it opens again ([load]) or is saved again ([retryFailedSaves]).
 */
export function onSaveFailed(state: NotesState, request: NoteSaveRequest): NotesState {
  if (request.noteId === state.selectedNoteId) return endSave(state, request);
  return isNewest(state, request) ? withUnstored(state, { request, failed: true }) : state;
}

/**
 * The open note is being deleted. Until it has left the list no save is asked for it, since one queued behind the
 * delete would write it back. The guard ends once the editor holds another note ([load]); a save that was running and
 * fails is not kept to be tried again either.
 */
export function onDeleteRequested(state: NotesState): NotesState {
  const noteId = state.selectedNoteId;
  return noteId === null ? state : { ...withoutUnstored(state, noteId), noteBeingDeleted: noteId };
}

/** The delete did not happen: the note's edits are saved again. */
export function onDeleteFailed(state: NotesState): NotesState {
  return { ...state, noteBeingDeleted: null };
}

/**
 * An import replaced every note, and its list has arrived: the editor takes the open note's imported text, or the first
 * note if the open one is gone. Text kept from before would be saved over the import.
 */
export function onImportFinished(state: NotesState): NotesState {
  const note = state.notes.find(({ id }) => id === state.selectedNoteId) ?? state.notes[0] ?? null;
  return { ...load({ ...state, unstored: new Map() }, note), noteToOpen: null };
}

/** The row a save writes: the title and the body exactly as typed. */
export function noteToStore(
  request: NoteSaveRequest,
  existing: Pick<Note, 'createdAtEpochMs'> | null,
  nowEpochMs: number,
): Note {
  return {
    id: request.noteId,
    title: request.title,
    body: request.body,
    createdAtEpochMs: existing?.createdAtEpochMs ?? nowEpochMs,
    updatedAtEpochMs: nowEpochMs,
  };
}

/** A later save may already be running: that one stays the save to wait for. */
function endSave(state: NotesState, request: NoteSaveRequest): NotesState {
  return isNewest(state, request) ? withoutUnstored(state, request.noteId) : state;
}

function isNewest(state: NotesState, request: NoteSaveRequest): boolean {
  return state.unstored.get(request.noteId)?.request === request;
}

function withUnstored(state: NotesState, text: UnstoredText): NotesState {
  return { ...state, unstored: new Map(state.unstored).set(text.request.noteId, text) };
}

function withoutUnstored(state: NotesState, noteId: string): NotesState {
  const unstored = new Map(state.unstored);
  unstored.delete(noteId);
  return { ...state, unstored };
}

/** Puts [note] in the editor, or empties it for null, and records it as what is stored. */
function load(state: NotesState, note: Note | null): NotesState {
  // Text of this note that the database does not hold yet is newer than the list: show that. From here on the editor
  // holds what a failed save left, as unsaved text.
  const unstored = note === null ? undefined : state.unstored.get(note.id);
  return {
    ...(unstored?.failed ? withoutUnstored(state, unstored.request.noteId) : state),
    selectedNoteId: note?.id ?? null,
    editorTitle: unstored?.request.title ?? note?.title ?? '',
    editorBody: unstored?.request.body ?? note?.body ?? '',
    storedTitle: note?.title ?? '',
    storedBody: note?.body ?? '',
    begunNoteId: null,
    // A delete's guard ends with the note it guarded.
    noteBeingDeleted: state.noteBeingDeleted === note?.id ? state.noteBeingDeleted : null,
  };
}
