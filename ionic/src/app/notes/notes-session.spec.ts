import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Subject } from 'rxjs';

import type { Note, NoteSaveRequest } from '../logic/notes/notes-editor-sync';

import { AppNotes, type StoredChange } from './app-notes';
import { type BackupResult, type FolderChoice, NotesBackup, type ResyncResult } from './notes-backup';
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
  /** The [AppNotes] the session sees. */
  let appNotes: { busy: boolean; [part: string]: unknown };
  let changes: Subject<readonly Note[]>;
  /** How the folder takes the next snapshots. */
  let folder: Promise<BackupResult>;
  const sync = signal<{ folderUri: string | null }>({ folderUri: null });
  const backup = {
    state: sync,
    refresh: vi.fn<() => Promise<boolean>>(),
    chooseFolder: vi.fn<() => Promise<FolderChoice>>(),
    syncPending: vi.fn<() => Promise<ResyncResult>>(),
    pickBackup: vi.fn<() => Promise<string | null>>(),
  };

  beforeEach(async () => {
    vi.useFakeTimers();
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    rows = [note('a', 'Κύριε ἐκέκραξα', 'στίχοι', 2), note('b', 'Δόξα', 'δοξαστικό')];
    saves = [];
    pending = [];
    changes = new Subject();
    folder = Promise.resolve('done');
    sync.set({ folderUri: 'content://notes' });
    vi.resetAllMocks();
    const stored = (): StoredChange => ({ backup: folder });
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
        { provide: NotesBackup, useValue: backup },
        {
          provide: AppNotes,
          useValue: (appNotes = {
            busy: false,
            changes,
            load: () => change(undefined, () => undefined),
            create: () => change({ noteId: 'new', ...stored() }, () => (rows = [note('new', '', '', 3), ...rows])),
            replaceAll: (notes: readonly Note[]) => change(stored(), () => (rows = [...notes])),
            export: () => change(stored(), () => undefined),
            delete: (id: string) => change(stored(), () => (rows = rows.filter((row) => row.id !== id))),
            save: (request: NoteSaveRequest) => {
              saves.push(request);
              return change(stored(), () => {
                const { noteId, title, body } = request;
                rows = [note(noteId, title, body, 9), ...rows.filter((row) => row.id !== noteId)];
              });
            },
          }),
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
    return status && [status.key, status.tone === 'bad'];
  }

  it('waits with the saving bar for a save still running from the page left before (C-NOTE-23)', async () => {
    appNotes.busy = true;
    const next = TestBed.runInInjectionContext(() => new NotesSession());
    expect(next.saving()).toBe(true);
    expect(next.loaded()).toBe(false);
    await end();
    expect(next.saving()).toBe(false);
    expect(next.loaded()).toBe(true);
  });

  it('opens the newest note, and says nothing yet', () => {
    expect(session.loaded()).toBe(true);
    expect(session.saving()).toBe(false);
    expect(session.state().selectedNoteId).toBe('a');
    expect(said()).toBeNull();
  });

  it('takes text only once the list has arrived, which would replace it (1amndjnxbvq)', async () => {
    const next = TestBed.runInInjectionContext(() => new NotesSession());
    expect([next.enabled(), next.editable()]).toEqual([true, false]);
    await end();
    expect([next.editable(), next.state().editorTitle]).toEqual([true, 'Κύριε ἐκέκραξα']);
    sync.set({ folderUri: null });
    expect(next.editable()).toBe(false);
  });

  it('takes no text when the notes could not be read, until a new note is there (1amndjnxbvq)', async () => {
    const next = TestBed.runInInjectionContext(() => new NotesSession());
    pending.shift()!.fail();
    await settle();
    expect([next.status()?.key, next.enabled(), next.editable()]).toEqual(['port_notes_load_failed', true, false]);
    void next.create();
    await end();
    expect([next.editable(), next.state().selectedNoteId]).toEqual([true, 'new']);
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

  it('begins one note for all that is typed with none open, and saves it like any other (1amndjnxbw4)', async () => {
    changes.next((rows = []));
    expect(session.state().selectedNoteId).toBeNull();
    session.editTitle('Δοξαστικ');
    session.editTitle('Δοξαστικό');
    session.editBody('Ήχος Δ΄');
    const noteId = session.state().selectedNoteId!;
    vi.advanceTimersByTime(AUTO_SAVE_DELAY_MS);
    expect(saves).toEqual([{ noteId, title: 'Δοξαστικό', body: 'Ήχος Δ΄' }]);
    session.editBody('Ήχος Δ΄, αργό');
    await end();
    expect(said()).toEqual(['notes_status_auto_saved', false]);
    expect(session.state()).toMatchObject({ selectedNoteId: noteId, editorBody: 'Ήχος Δ΄, αργό' });
    expect(rows).toHaveLength(1);
    vi.advanceTimersByTime(AUTO_SAVE_DELAY_MS);
    expect(saves[1]).toEqual({ noteId, title: 'Δοξαστικό', body: 'Ήχος Δ΄, αργό' });
  });

  it('keeps what was typed with no note open through «Νέα σημείωση», also when its save fails first (1amndjnxbw4)', async () => {
    changes.next((rows = []));
    session.editBody('στίχοι');
    const noteId = session.state().selectedNoteId!;
    const created = session.create();
    pending.shift()!.fail();
    await settle();
    // The new note's list arrives without the text that was not saved: it is asked for again, and only then left.
    await end();
    expect(session.state().selectedNoteId).toBe('new');
    expect(saves.map((save) => [save.noteId, save.body])).toEqual([
      [noteId, 'στίχοι'],
      [noteId, 'στίχοι'],
    ]);
    await end();
    await created;
    expect(rows.map(({ id }) => id)).toEqual([noteId, 'new']);
  });

  it('forgets a note typed with none open that is deleted before its first save (1amndjnxbw4)', async () => {
    changes.next((rows = []));
    session.editBody('στίχοι');
    void session.delete();
    await end();
    vi.advanceTimersByTime(AUTO_SAVE_DELAY_MS);
    expect([saves, session.state().selectedNoteId, session.state().editorBody]).toEqual([[], null, '']);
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

  it('says that the text of the note before was not saved, though the new note was created', async () => {
    session.editBody('στίχοι και');
    void session.create();
    pending.shift()!.fail();
    await end();
    expect(session.state().selectedNoteId).toBe('new');
    expect(said()).toEqual(['port_notes_change_failed', true]);
    expect(session.saving()).toBe(false);
    session.saveOpen();
    await end();
    expect(rows.find(({ id }) => id === 'a')?.body).toBe('στίχοι και');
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

  it('shows a change as running until its snapshot has ended, and says when that did not arrive', async () => {
    let answer = (_: BackupResult): void => undefined;
    folder = new Promise((resolve) => (answer = resolve));
    session.editBody('στίχοι και');
    void session.saveNow();
    await end();
    expect(session.saving()).toBe(true);
    answer('failed');
    await settle();
    expect(session.saving()).toBe(false);
    expect(said()).toEqual(['notes_status_sync_failed_local_saved', true]);

    folder = Promise.resolve('partial');
    void session.export();
    await end();
    expect(session.status()).toEqual({ key: 'notes_status_sync_partial_pending', tone: 'info' });

    // An autosave says only that the text is stored; the card shows the rest.
    folder = Promise.resolve('failed');
    session.editBody('στίχοι και άλλα');
    vi.advanceTimersByTime(AUTO_SAVE_DELAY_MS);
    await end();
    expect(said()).toEqual(['notes_status_auto_saved', false]);
  });

  it('exports what is typed too', async () => {
    session.editBody('στίχοι και');
    void session.export();
    expect(saves).toHaveLength(1);
    while (pending.length > 0) await end();
    expect(said()).toEqual(['notes_status_exported', false]);
  });

  it('does not call an export without the typed text a success (review 4)', async () => {
    session.editBody('στίχοι και');
    void session.export();
    pending.shift()!.fail();
    await settle();
    await end();
    expect(said()).toEqual(['port_notes_change_failed', true]);

    // Nor when the save was already running as the export was asked for.
    session.saveOpen();
    void session.export();
    pending.shift()!.fail();
    await settle();
    await end();
    expect(said()).toEqual(['port_notes_change_failed', true]);

    void session.export();
    while (pending.length > 0) await end();
    expect(said()).toEqual(['notes_status_exported', false]);
  });

  it('says how sending what waited went', async () => {
    backup.syncPending.mockResolvedValueOnce('done').mockResolvedValueOnce('nothing').mockResolvedValueOnce('failed');
    const went = [];
    for (let i = 0; i < 3; i++) {
      await session.resync();
      went.push(session.status());
    }
    expect(went).toEqual([
      { key: 'notes_status_resync_success', tone: 'good' },
      { key: 'notes_status_resync_nothing', tone: 'info' },
      { key: 'notes_status_resync_failed', tone: 'bad' },
    ]);
  });

  it('saves the open text before an import, and never over it', async () => {
    const imported = note('a', 'Από το backup', 'κείμενο', 5);
    backup.pickBackup.mockResolvedValue(JSON.stringify({ schemaVersion: 1, notes: [imported] }));
    session.editBody('στίχοι και');
    void session.import();
    await settle();
    expect(saves.map(({ body }) => body)).toEqual(['στίχοι και']);
    expect(session.enabled()).toBe(false);
    await end();
    await end();
    expect(session.enabled()).toBe(true);
    expect(said()).toEqual(['notes_status_imported', false]);
    expect([session.state().selectedNoteId, session.state().editorBody]).toEqual(['a', 'κείμενο']);
    vi.advanceTimersByTime(10 * AUTO_SAVE_DELAY_MS);
    session.saveOpen();
    expect(saves).toHaveLength(1);
  });

  it('changes nothing for no file, a broken one, a newer one, or one that cannot be read', async () => {
    backup.pickBackup.mockResolvedValueOnce(null);
    await session.import();
    expect(said()).toBeNull();
    backup.pickBackup.mockResolvedValueOnce('{ not json');
    await session.import();
    expect(said()).toEqual(['notes_status_import_invalid_json', true]);
    backup.pickBackup.mockResolvedValueOnce('{"schemaVersion":2,"notes":[]}');
    await session.import();
    expect(said()).toEqual(['notes_status_import_newer_version', true]);
    backup.pickBackup.mockRejectedValueOnce(new Error('read'));
    await session.import();
    expect(said()).toEqual(['notes_status_import_read_failed', true]);
    expect(pending).toEqual([]);
  });

  it('keeps the notes and the open text when the import fails in the database', async () => {
    backup.pickBackup.mockResolvedValue('{"schemaVersion":1,"notes":[]}');
    void session.import();
    await settle();
    pending.shift()!.fail();
    await settle();
    expect(said()).toEqual(['port_notes_change_failed', true]);
    expect([session.enabled(), session.saving(), session.state().editorBody]).toEqual([true, false, 'στίχοι']);
  });

  it('asks for a folder as the page opens, again after each refusal, until one is chosen', async () => {
    sync.set({ folderUri: null });
    expect([session.enabled(), session.folderKnown()]).toEqual([false, false]);
    backup.refresh.mockResolvedValue(false);
    backup.chooseFolder
      .mockResolvedValueOnce('cancelled')
      .mockResolvedValueOnce('denied')
      .mockImplementationOnce(async () => {
        sync.set({ folderUri: 'content://new' });
        return 'chosen';
      });
    const said: string[] = [];
    await session.requireFolder(async (key) => void said.push(key));
    expect(said).toEqual(['notes_folder_required_hint', 'notes_status_folder_permission_error']);
    expect(session.status()).toEqual({ key: 'notes_status_folder_selected', tone: 'good' });
    expect([session.enabled(), session.folderKnown()]).toEqual([true, true]);
  });

  it('asks no more once the page is being left, and again when it is back (review 6)', async () => {
    backup.refresh.mockResolvedValue(false);
    backup.chooseFolder.mockResolvedValue('cancelled');
    await session.requireFolder(async () => session.stopAsking());
    expect(backup.chooseFolder).toHaveBeenCalledTimes(1);
    backup.chooseFolder.mockResolvedValueOnce('chosen');
    await session.requireFolder(async () => undefined);
    expect(backup.chooseFolder).toHaveBeenCalledTimes(2);
  });

  it('asks for none when it has one, when no picker can open, or once the page is gone', async () => {
    const say = async (): Promise<void> => undefined;
    backup.refresh.mockResolvedValueOnce(true);
    await session.requireFolder(say);
    expect(backup.chooseFolder).not.toHaveBeenCalled();

    backup.refresh.mockResolvedValue(false);
    backup.chooseFolder.mockResolvedValueOnce('failed');
    await session.requireFolder(say);
    expect(backup.chooseFolder).toHaveBeenCalledTimes(1);

    backup.chooseFolder.mockImplementation(async () => {
      TestBed.resetTestingModule();
      return 'cancelled';
    });
    await session.requireFolder(say);
    expect(backup.chooseFolder).toHaveBeenCalledTimes(2);
  });
});
