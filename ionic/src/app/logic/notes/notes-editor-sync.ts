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

/** What the notes page shows, and what the rules below keep beside it. */
export interface NotesState {
  /** The notes the search finds, newest first. */
  readonly notes: readonly Note[];
  readonly selectedNoteId: string | null;
  readonly editorTitle: string;
  readonly editorBody: string;
  readonly searchQuery: string;
  // Not shown: what the database holds for the open note, the save still running, a created note waiting for its
  // list, and a note being deleted, which nothing may save again.
  readonly storedTitle: string;
  readonly storedBody: string;
  readonly saveInFlight: NoteSaveRequest | null;
  readonly noteToOpen: string | null;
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
  saveInFlight: null,
  noteToOpen: null,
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
 * - A save is asked for only when the editor differs from what the database holds or is about to hold
 *   ([saveRequest]), never twice for the same text.
 * - Before the editor can lose the open note, its unsaved text is saved: a new search may hide it
 *   ([onSearchChanged]). A note being deleted is the exception: nothing saves it again ([onDeleteRequested]).
 *
 * The native rules for a replaced list (`onImportFinished`) come with the backup. Its `exitSaveRequest` has no place
 * here: it saves again what a save cancelled with its screen would have lost, and no save here is cancelled.
 */

/** A list from the database, already filtered by the search, has arrived. */
export function onNotesChanged(state: NotesState, notes: readonly Note[]): NotesState {
  const listed = { ...state, notes };
  const created = notes.find((note) => note.id === state.noteToOpen);
  if (created) return { ...load(listed, created), noteToOpen: null };
  // The open note left the list (deleted, or hidden by the search), or none was open yet.
  if (!notes.some((note) => note.id === state.selectedNoteId)) return load(listed, notes[0] ?? null);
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

export function onTitleEdited(state: NotesState, editorTitle: string): NotesState {
  return { ...state, editorTitle };
}

export function onBodyEdited(state: NotesState, editorBody: string): NotesState {
  return { ...state, editorBody };
}

/** A new search. It can hide the open note, so the open note's unsaved text is saved first. */
export function onSearchChanged(state: NotesState, searchQuery: string): NotesStep {
  return saveOpenNote({ ...state, searchQuery });
}

/** The open note's unsaved text handed to a save, recorded as running; or no save ([saveRequest]). */
export function saveOpenNote(state: NotesState): NotesStep {
  const save = saveRequest(state);
  return save ? { state: { ...state, saveInFlight: save }, save } : { state, save };
}

/** What a save should write now, or null: the database holds the editor's text, or a running save is writing it. */
export function saveRequest(state: NotesState): NoteSaveRequest | null {
  const noteId = state.selectedNoteId;
  if (noteId === null || noteId === state.noteBeingDeleted) return null;
  const running = state.saveInFlight?.noteId === noteId ? state.saveInFlight : null;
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
    ? { ...ended, storedTitle: request.title, storedBody: request.body }
    : ended;
}

/** [request] did not reach the database: the editor's text counts as unsaved again, and the next save takes it. */
export function onSaveFailed(state: NotesState, request: NoteSaveRequest): NotesState {
  return endSave(state, request);
}

/**
 * The open note is being deleted. Until it has left the list no save is asked for it, since one queued behind the
 * delete would write it back. The guard ends once the editor holds another note ([load]).
 */
export function onDeleteRequested(state: NotesState): NotesState {
  return { ...state, noteBeingDeleted: state.selectedNoteId };
}

/** The delete did not happen: the note's edits are saved again. */
export function onDeleteFailed(state: NotesState): NotesState {
  return { ...state, noteBeingDeleted: null };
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
  return state.saveInFlight === request ? { ...state, saveInFlight: null } : state;
}

/** Puts [note] in the editor, or empties it for null, and records it as what is stored. */
function load(state: NotesState, note: Note | null): NotesState {
  // A save of this note that still runs holds newer text than the list: show that.
  const saving = note !== null && state.saveInFlight?.noteId === note.id ? state.saveInFlight : null;
  return {
    ...state,
    selectedNoteId: note?.id ?? null,
    editorTitle: saving?.title ?? note?.title ?? '',
    editorBody: saving?.body ?? note?.body ?? '',
    storedTitle: note?.title ?? '',
    storedBody: note?.body ?? '',
    // A delete's guard ends with the note it guarded.
    noteBeingDeleted: state.noteBeingDeleted === note?.id ? state.noteBeingDeleted : null,
  };
}
