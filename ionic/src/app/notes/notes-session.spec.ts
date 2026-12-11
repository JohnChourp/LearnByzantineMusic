import { TestBed } from '@angular/core/testing';
import { Subject } from 'rxjs';

import type { Note, NoteSaveRequest } from '../logic/notes/notes-editor-sync';

import { AppNotes } from './app-notes';
import { AUTO_SAVE_DELAY_MS, NotesSession } from './notes-session';

function note(id: string, title: string, body: string, updatedAtEpochMs = 1): Note {
  return { id, title, body, createdAtEpochMs: 1, updatedAtEpochMs };
}

/** The native `NotesViewModel`: what it saves, and when. The rules themselves are `notes-editor-sync.spec.ts`. */
describe('NotesSession (native NotesViewModel)', () => {
  let rows: Note[];
  let saves: NoteSaveRequest[];
  /** Each change waits here until the test ends it. */
  let pending: { end: () => void; fail: () => void }[];
  let session: NotesSession;
  let changes: Subject<readonly Note[]>;

  beforeEach(async () => {
    vi.useFakeTimers();
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    rows = [note('a', 'Κύριε ἐκέκραξα', 'στίχοι', 2), note('b', 'Δόξα', 'δοξαστικό')];
    saves = [];
    pending = [];
    changes = new Subject();
    const change = <T>(result: T, apply: () => void): Promise<T> =>
      new Promise((resolve, reject) =>
        pending.push({
          end: () => {
            apply();
            changes.next(rows);
            resolve(result);
          },
          fail: () => reject(new Error('database')),
        }),
      );
    TestBed.configureTestingModule({
      providers: [
        NotesSession,
        {
          provide: AppNotes,
          useValue: {
            changes,
            load: () => change(undefined, () => undefined),
            create: () => change('new', () => (rows = [note('new', '', '', 3), ...rows])),
            delete: (id: string) => change(undefined, () => (rows = rows.filter((row) => row.id !== id))),
            save: (request: NoteSaveRequest) => {
              saves.push(request);
              return change(undefined, () => {
                rows = rows.map((row) =>
                  row.id === request.noteId ? { ...row, ...request, updatedAtEpochMs: 9 } : row,
                );
              });
            },
          },
        },
      ],
    });
    session = TestBed.inject(NotesSession);
    expect(session.loaded()).toBe(false);
    await end();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  async function end(): Promise<void> {
    pending.shift()!.end();
    await settle();
  }

  async function settle(): Promise<void> {
    for (let i = 0; i < 10; i++) await Promise.resolve();
  }

  function said(): [string, boolean] | null {
    const status = session.status();
    return status && [status.key, status.failed];
  }

  it('opens the newest note, and says nothing yet', () => {
    expect(session.loaded()).toBe(true);
    expect(session.state().selectedNoteId).toBe('a');
    expect(said()).toBeNull();
  });

  it('saves 1.2 s after the last letter, once, and says so without showing it as running', async () => {
    session.editBody('στίχοι κ');
    vi.advanceTimersByTime(AUTO_SAVE_DELAY_MS - 1);
    session.editBody('στίχοι και');
    vi.advanceTimersByTime(AUTO_SAVE_DELAY_MS - 1);
    expect(saves).toEqual([]);
    vi.advanceTimersByTime(1);
    expect(saves).toEqual([{ noteId: 'a', title: 'Κύριε ἐκέκραξα', body: 'στίχοι και' }]);
    expect(session.saving()).toBe(false);
    await end();
    expect(said()).toEqual(['notes_status_auto_saved', false]);
    vi.advanceTimersByTime(10 * AUTO_SAVE_DELAY_MS);
    expect(saves).toHaveLength(1);
  });

  it('saves at once when asked, and nothing when there is nothing new', async () => {
    await session.saveNow();
    expect(saves).toEqual([]);
    session.editTitle('Κύριε');
    void session.saveNow();
    expect(session.saving()).toBe(true);
    await end();
    expect(session.saving()).toBe(false);
    expect(said()).toEqual(['notes_status_saved', false]);
    vi.advanceTimersByTime(AUTO_SAVE_DELAY_MS);
    expect(saves).toHaveLength(1);
  });

  it('saves the open note before another opens, a search hides it, or the page is left', async () => {
    session.editBody('1');
    session.open('b');
    session.editBody('2');
    session.search('κυριε');
    expect(session.state().selectedNoteId).toBe('a');
    session.editBody('3');
    session.saveOpen();
    expect(saves.map(({ noteId, body }) => [noteId, body])).toEqual([
      ['a', '1'],
      ['b', '2'],
      ['a', '3'],
    ]);
    while (pending.length > 0) await end();
    expect(rows.map(({ id, body }) => [id, body])).toEqual([
      ['a', '3'],
      ['b', '2'],
    ]);
  });

  it('opens a new note past a search, and saves what was typed into the old one meanwhile', async () => {
    session.search('δοξα');
    void session.create();
    expect(session.state().searchQuery).toBe('');
    expect(session.state().selectedNoteId).toBe('b');
    session.editBody('γραμμένο στο μεταξύ');
    await end();
    expect(session.state().selectedNoteId).toBe('new');
    expect(said()).toEqual(['notes_status_created', false]);
    expect(saves).toEqual([{ noteId: 'b', title: 'Δόξα', body: 'γραμμένο στο μεταξύ' }]);
  });

  it('keeps the open note while an edit takes it out of the search, until the search changes (review 7)', async () => {
    session.search('στίχοι');
    session.editBody('ψαλμοί');
    vi.advanceTimersByTime(AUTO_SAVE_DELAY_MS);
    session.editBody('ψαλμοί και');
    await end();
    expect(session.state().notes).toEqual([]);
    expect([session.state().selectedNoteId, session.state().editorBody]).toEqual(['a', 'ψαλμοί και']);
    // Also after a pause that saved everything.
    vi.advanceTimersByTime(AUTO_SAVE_DELAY_MS);
    await end();
    session.editBody('ψαλμοί και ύμνοι');
    session.search('δοξα');
    await end();
    expect(session.state().selectedNoteId).toBe('b');
    expect(saves.map(({ noteId, body }) => [noteId, body])).toEqual([
      ['a', 'ψαλμοί'],
      ['a', 'ψαλμοί και'],
      ['a', 'ψαλμοί και ύμνοι'],
    ]);
  });

  it('opens another note when the one left out of the search is deleted', async () => {
    session.search('στίχοι');
    session.editBody('ψαλμοί');
    session.saveOpen();
    await end();
    void session.delete();
    await end();
    expect(session.state().selectedNoteId).toBeNull();
    session.search('');
    expect(session.state().selectedNoteId).toBe('b');
  });

  it('never saves a note it is deleting', async () => {
    session.editBody('στίχοι και');
    void session.delete();
    vi.advanceTimersByTime(AUTO_SAVE_DELAY_MS);
    session.editBody('στίχοι και κάτι');
    vi.advanceTimersByTime(AUTO_SAVE_DELAY_MS);
    session.saveOpen();
    await end();
    expect(saves).toEqual([]);
    expect(said()).toEqual(['notes_status_deleted', false]);
    expect(session.state().selectedNoteId).toBe('b');
  });

  it('says when a save failed, keeps the text, and saves it the next time', async () => {
    session.editBody('στίχοι και');
    void session.saveNow();
    pending.shift()!.fail();
    await settle();
    expect(said()).toEqual(['port_notes_change_failed', true]);
    expect(session.saving()).toBe(false);
    expect(session.state().editorBody).toBe('στίχοι και');
    void session.saveNow();
    await end();
    expect(saves).toHaveLength(2);
    expect(said()).toEqual(['notes_status_saved', false]);
  });

  it('keeps the text of a save that failed after another note opened, and saves it again (review 2)', async () => {
    session.editBody('στίχοι και');
    session.open('b');
    pending.shift()!.fail();
    await settle();
    expect(said()).toEqual(['port_notes_change_failed', true]);
    // «Save τώρα», with nothing new in the open note, tries the failed one again.
    void session.saveNow();
    pending.shift()!.fail();
    await settle();
    expect(session.saving()).toBe(false);
    // So does leaving the page.
    session.saveOpen();
    await end();
    expect(said()).toEqual(['notes_status_auto_saved', false]);
    expect(rows.find(({ id }) => id === 'a')?.body).toBe('στίχοι και');
    expect(session.state().selectedNoteId).toBe('b');
    session.saveOpen();
    expect(saves).toHaveLength(3);
  });

  it('saves the edits of a note whose delete failed', async () => {
    session.editBody('στίχοι και');
    void session.delete();
    pending.shift()!.fail();
    await settle();
    expect(said()).toEqual(['port_notes_change_failed', true]);
    session.saveOpen();
    expect(saves).toEqual([{ noteId: 'a', title: 'Κύριε ἐκέκραξα', body: 'στίχοι και' }]);
  });
});
