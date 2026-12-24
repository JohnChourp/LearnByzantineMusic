import {
  EMPTY_NOTES_STATE,
  type Note,
  type NotesState,
  beginNote,
  noteToStore,
  onBodyEdited,
  onDeleteFailed,
  onDeleteRequested,
  onImportFinished,
  onNoteCreated,
  onNotesChanged,
  onSaveFailed,
  onSaveFinished,
  onSearchChanged,
  onTitleEdited,
  openNote,
  retryFailedSaves,
  saveOpenNote,
  saveRequest,
  staysOpen,
} from './notes-editor-sync';

/**
 * The native `NotesEditorSyncTest`, through the same sequences the page goes through: typing, a save starting, the
 * database sending its list back, the save finishing.
 */
describe('the notes editor against its own autosave (native NotesEditorSyncTest)', () => {
  function note(id: string, title = '', body = '', updatedAtEpochMs = 1): Note {
    return { id, title, body, createdAtEpochMs: 1, updatedAtEpochMs };
  }

  /** A page that has just received these notes. */
  function pageWith(...notes: Note[]): NotesState {
    return onNotesChanged(EMPTY_NOTES_STATE, notes);
  }

  it('stores exactly what was typed', () => {
    const request = { noteId: 'a', title: '  Ήχος πλάγιος ', body: '\nπρώτη γραμμή \n\n' };
    expect(noteToStore(request, note('a', 'Ήχος', 'κείμενο'), 9)).toEqual({
      id: 'a',
      title: '  Ήχος πλάγιος ',
      body: '\nπρώτη γραμμή \n\n',
      createdAtEpochMs: 1,
      updatedAtEpochMs: 9,
    });
    expect(noteToStore(request, null, 9).createdAtEpochMs).toBe(9);
  });

  it('keeps a trailing space and a new line through their own autosave', () => {
    const a = note('a', 'Ήχος', 'Πρώτη γραμμή');
    const typed = onBodyEdited(onTitleEdited(pageWith(a), 'Ήχος '), 'Πρώτη γραμμή\n');
    const { state: saving, save } = saveOpenNote(typed);
    expect(save).toEqual({ noteId: 'a', title: 'Ήχος ', body: 'Πρώτη γραμμή\n' });

    const echoed = onNotesChanged(saving, [noteToStore(save!, a, 2)]);
    const saved = onSaveFinished(echoed, save!);
    expect([saved.editorTitle, saved.editorBody]).toEqual(['Ήχος ', 'Πρώτη γραμμή\n']);
    // Nothing left to save, so no second backup file.
    expect(saveRequest(saved)).toBeNull();
  });

  it('takes the imported text although the same note stays open, and saves nothing over it', () => {
    const imported = note('a', 'Από το backup', 'κείμενο του backup', 5);
    let state = onNotesChanged(pageWith(note('a', 'Πριν', 'παλιό κείμενο')), [imported]);
    state = onImportFinished(state);
    expect([state.editorTitle, state.editorBody]).toEqual(['Από το backup', 'κείμενο του backup']);
    expect(saveRequest(state)).toBeNull();
    // From the first letter on, the user's text wins over any list again.
    state = onNotesChanged(onBodyEdited(state, 'κείμενο του backup, διορθωμένο'), [imported]);
    expect(state.editorBody).toBe('κείμενο του backup, διορθωμένο');
  });

  it('opens the first note when the import has not the open one, and forgets saves that failed before it', () => {
    const [a, b] = [note('a', 'Α', 'α'), note('b', 'Β', 'β')];
    const step = saveOpenNote(onBodyEdited(pageWith(a, b), 'α που δεν σώθηκε'));
    const failed = onSaveFailed(openNote(step.state, 'b'), step.save!);
    const state = onImportFinished(onNotesChanged(failed, [a], true));
    expect([state.selectedNoteId, state.editorBody]).toEqual(['a', 'α']);
    expect(retryFailedSaves(state).saves).toEqual([]);
    expect(onImportFinished(onNotesChanged(failed, [], true)).selectedNoteId).toBeNull();
  });

  it('keeps the letters typed while a save runs, and saves them next', () => {
    const a = note('a', 'Εσπερινός', 'Κύριε');
    const first = saveOpenNote(onBodyEdited(pageWith(a), 'Κύριε ἐκέκραξα'));
    let state = onBodyEdited(first.state, 'Κύριε ἐκέκραξα πρὸς σέ');
    // The database sends back what the save wrote: older than the editor by now.
    state = onNotesChanged(state, [noteToStore(first.save!, a, 2)]);
    expect(state.editorBody).toBe('Κύριε ἐκέκραξα πρὸς σέ');
    state = onSaveFinished(state, first.save!);
    expect(state.editorBody).toBe('Κύριε ἐκέκραξα πρὸς σέ');
    expect(saveRequest(state)).toEqual({ noteId: 'a', title: 'Εσπερινός', body: 'Κύριε ἐκέκραξα πρὸς σέ' });
  });

  it('does not save twice what a running save is writing', () => {
    const { state, save } = saveOpenNote(onBodyEdited(pageWith(note('a', 'Α', 'α')), 'αβ'));
    expect(save).not.toBeNull();
    expect(saveOpenNote(state).save).toBeNull();
    // Undoing the edit mid-save is due: the running save is about to store «αβ».
    expect(saveRequest(onBodyEdited(state, 'α'))).toEqual({ noteId: 'a', title: 'Α', body: 'α' });
  });

  it('waits for the later of two saves', () => {
    const first = saveOpenNote(onBodyEdited(pageWith(note('a', 'Α', 'α')), 'αβ'));
    const second = saveOpenNote(onBodyEdited(first.state, 'αβγ'));
    const state = onSaveFinished(second.state, first.save!);
    expect(saveRequest(state)).toBeNull();
    expect(saveRequest(onSaveFinished(state, second.save!))).toBeNull();
  });

  it('takes the text of a failed save up again', () => {
    const { state, save } = saveOpenNote(onBodyEdited(pageWith(note('a', 'Α', 'α')), 'αβ'));
    const failed = onSaveFailed(state, save!);
    expect(failed.editorBody).toBe('αβ');
    expect(saveRequest(failed)).toEqual(save);
  });

  it('opens a new note with the list it arrives in, also after a search', () => {
    const a = note('a', 'Κύριε ἐκέκραξα', '', 2);
    const b = note('b', 'Ἀπολυτίκιον');
    // A search for «Κύριε» lists only A, which is open with unsaved text.
    let state = onNoteCreated(onBodyEdited(pageWith(a), 'στίχοι'), 'new');
    expect([state.selectedNoteId, state.editorBody]).toEqual(['a', 'στίχοι']);

    state = onNotesChanged(state, [note('new', '', '', 3), a, b]);
    expect([state.selectedNoteId, state.editorTitle, state.editorBody]).toEqual(['new', '', '']);
    expect(saveRequest(state)).toBeNull();
  });

  it('opens a new note at once when its list is already there', () => {
    const a = note('a', 'Α', 'α', 2);
    // The echo of the creation arrives first, and alone does not move the editor off A.
    const listed = onNotesChanged(pageWith(a), [note('new', '', '', 3), a]);
    expect(listed.selectedNoteId).toBe('a');
    const state = onNoteCreated(listed, 'new');
    expect([state.selectedNoteId, state.editorTitle, state.editorBody]).toEqual(['new', '', '']);
  });

  it('begins a note for text typed with none open, saved once there is text (1amndjnxbw4)', () => {
    const begun = beginNote(pageWith(), 'x');
    expect([begun.selectedNoteId, saveRequest(begun)]).toEqual(['x', null]);
    const { state: saving, save } = saveOpenNote(onBodyEdited(begun, 'στίχοι'));
    expect(save).toEqual({ noteId: 'x', title: '', body: 'στίχοι' });

    // It stays open past a list that has not got it yet, unless it is being deleted.
    const others = [note('a', 'Α')];
    expect(staysOpen(saving, others)).toBe(true);
    expect(staysOpen(onDeleteRequested(saving), others)).toBe(false);
    // Its own list has it, and once saved it is a note like the others.
    const saved = onSaveFinished(onNotesChanged(saving, [noteToStore(save!, null, 2), ...others]), save!);
    expect([saved.selectedNoteId, saved.editorBody, saveRequest(saved)]).toEqual(['x', 'στίχοι', null]);
    expect(staysOpen(saved, others)).toBe(false);
    expect(staysOpen(EMPTY_NOTES_STATE, others)).toBe(false);
  });

  it('has no note open again when all that was typed is deleted before any save (1amndjnxbw4)', () => {
    const typed = onTitleEdited(onBodyEdited(beginNote(pageWith(), 'x'), 'β'), 'τ');
    expect(onBodyEdited(typed, '').selectedNoteId).toBe('x');
    const emptied = onTitleEdited(onBodyEdited(typed, ''), '');
    expect([emptied.selectedNoteId, emptied.begunNoteId]).toEqual([null, null]);
    // A save that runs writes the note: it stays, and the next save empties it, as with any other.
    const { state: saving, save } = saveOpenNote(onBodyEdited(typed, ''));
    const cleared = onTitleEdited(saving, '');
    expect([cleared.selectedNoteId, saveRequest(cleared)]).toEqual(['x', { noteId: 'x', title: '', body: '' }]);
    expect(onTitleEdited(onSaveFinished(saving, save!), '').selectedNoteId).toBe('x');
  });

  it('loads another note that is opened, and keeps what is typed when the open one is tapped', () => {
    const typed = onBodyEdited(pageWith(note('a', 'Α', 'α'), note('b', 'Β', 'β')), 'α και νέο');
    expect(openNote(typed, 'a').editorBody).toBe('α και νέο');
    const state = openNote(typed, 'b');
    expect([state.selectedNoteId, state.editorTitle, state.editorBody]).toEqual(['b', 'Β', 'β']);
    expect(saveRequest(state)).toBeNull();
    // A row that is gone by now changes nothing.
    expect(openNote(typed, 'gone')).toBe(typed);
  });

  it('shows a note opened again while its save still runs as it was typed, not as listed', () => {
    const typed = onBodyEdited(pageWith(note('a', 'Α', 'α'), note('b', 'Β', 'β')), 'α και νέο');
    const { state } = saveOpenNote(typed);
    expect(openNote(openNote(state, 'b'), 'a').editorBody).toBe('α και νέο');
  });

  it('keeps the newest text of every note being saved, not only of the last one (review 1)', () => {
    const a = note('a', 'Α', 'α');
    const b = note('b', 'Β', 'β');
    const first = saveOpenNote(onBodyEdited(pageWith(a, b), 'α νέο'));
    const second = saveOpenNote(onBodyEdited(openNote(first.state, 'b'), 'β νέο'));
    let state = openNote(second.state, 'a');
    expect(state.editorBody).toBe('α νέο');
    state = onSaveFinished(onNotesChanged(state, [noteToStore(first.save!, a, 2), b]), first.save!);
    state = onSaveFinished(state, second.save!);
    expect(state.editorBody).toBe('α νέο');
    expect(saveRequest(state)).toBeNull();
    expect(state.unstored.size).toBe(0);
  });

  it('keeps the text of a failed save after another note opened (review 2)', () => {
    const typed = onBodyEdited(pageWith(note('a', 'Α', 'α'), note('b', 'Β', 'β')), 'α νέο');
    const { state: saving, save } = saveOpenNote(typed);
    const failed = onSaveFailed(openNote(saving, 'b'), save!);
    expect(failed.editorBody).toBe('β');

    // Back in the note: its text is there, unsaved, and undoing it leaves nothing behind.
    const back = openNote(failed, 'a');
    expect(back.editorBody).toBe('α νέο');
    expect(saveRequest(back)).toEqual(save);
    expect(openNote(openNote(onBodyEdited(back, 'α'), 'b'), 'a').editorBody).toBe('α');

    // Or it is saved again from where the user is, once at a time.
    const retried = retryFailedSaves(failed);
    expect(retried.saves).toEqual([save]);
    expect(retryFailedSaves(retried.state).saves).toEqual([]);
    expect(onSaveFinished(retried.state, save!).unstored.size).toBe(0);
  });

  it('opens the first note left when the open one leaves the list', () => {
    const b = note('b', 'Β', 'β');
    const state = onNotesChanged(pageWith(note('a', 'Α', 'α', 2), b), [b]);
    expect([state.selectedNoteId, state.editorBody]).toEqual(['b', 'β']);
    const empty = onNotesChanged(state, []);
    expect([empty.selectedNoteId, empty.editorTitle, empty.editorBody]).toEqual([null, '', '']);
  });

  it('saves the open note before a new search, so a search that hides it loses nothing', () => {
    const a = note('a', 'Κύριε ἐκέκραξα', 'στίχοι', 2);
    const b = note('b', 'Δόξα', 'δοξαστικό');
    expect(onSearchChanged(pageWith(a, b), 'Δ').save).toBeNull();

    // Typed less than 1.2 s ago: the autosave is still pending.
    const step = onSearchChanged(onBodyEdited(pageWith(a, b), 'στίχοι και ψαλμοί'), 'Δόξα');
    expect(step.state.searchQuery).toBe('Δόξα');
    expect(step.save).toEqual({ noteId: 'a', title: 'Κύριε ἐκέκραξα', body: 'στίχοι και ψαλμοί' });
    // The next letter in the search box, while that save runs, does not repeat it.
    expect(onSearchChanged(step.state, 'Δόξα Π').save).toBeNull();

    // The search hides A: the editor moves to B, and A's text is already on its way to the database.
    const hidden = onNotesChanged(step.state, [b]);
    expect(hidden.selectedNoteId).toBe('b');
    expect(onSearchChanged(hidden, 'Δόξα Πατρί').save).toBeNull();
  });

  it('saves a note being deleted by nothing, until the editor holds another note', () => {
    const a = note('a', 'Α', 'α', 2);
    const b = note('b', 'Β', 'β');
    const running = saveOpenNote(onBodyEdited(pageWith(a, b), 'α και κάτι'));
    // More typing: its autosave is pending when the user confirms the delete.
    let state = onDeleteRequested(onBodyEdited(running.state, 'α και κάτι ακόμη'));
    expect(saveOpenNote(state).save).toBeNull();
    state = onSaveFinished(state, running.save!);
    expect(saveRequest(state)).toBeNull();

    state = onNotesChanged(state, [b]);
    expect(state.selectedNoteId).toBe('b');
    // A backup can bring the same note back, and its edits must be saved again.
    state = onBodyEdited(openNote(onNotesChanged(state, [a, b]), 'a'), 'α ξανά');
    expect(saveRequest(state)).toEqual({ noteId: 'a', title: 'Α', body: 'α ξανά' });
  });

  it('never retries the failed save of a note being deleted, which would bring it back', () => {
    const typed = onBodyEdited(pageWith(note('a', 'Α', 'α'), note('b', 'Β', 'β')), 'αβ');
    const { state, save } = saveOpenNote(typed);
    const left = openNote(onDeleteRequested(state), 'b');
    expect(retryFailedSaves(onSaveFailed(left, save!)).saves).toEqual([]);
  });

  it('saves the note again when its delete did not happen', () => {
    const state = onDeleteRequested(onBodyEdited(pageWith(note('a', 'Α', 'α')), 'αβ'));
    expect(saveRequest(onDeleteFailed(state))).toEqual({ noteId: 'a', title: 'Α', body: 'αβ' });
  });
});
