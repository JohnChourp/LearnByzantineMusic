import { TestBed } from '@angular/core/testing';

import type { Note } from '../logic/notes/notes-editor-sync';
import type { SqlQuery } from '../logic/recordings/recordings-index';

import { ALL_NOTES, AppNotes, DELETE_ALL_NOTES, DELETE_NOTE, NOTE_BY_ID, UPSERT_NOTE } from './app-notes';
import { type BackupResult, NotesBackup } from './notes-backup';

const A: Note = { id: 'a', title: 'Α', body: 'α', createdAtEpochMs: 1, updatedAtEpochMs: 1 };

/** The native `NotesRepository` and its `mutationMutex`, on a table that answers when the test lets it. */
describe('AppNotes (native NotesRepository)', () => {
  let rows: Map<string, Note>;
  let asked: string[];
  let held: (() => void)[] | null;
  let fails: string | null;
  let notes: AppNotes;
  let lists: string[][];
  /** What each snapshot held, and how the folder answers. */
  let snapshots: string[][];
  let folder: Promise<BackupResult>;

  beforeEach(() => {
    rows = new Map([['a', A]]);
    asked = [];
    held = null;
    fails = null;
    lists = [];
    snapshots = [];
    folder = Promise.resolve('done');
    const backUp = (list: readonly Note[]) => {
      snapshots.push(list.map((note) => `${note.id}:${note.body}`));
      return folder;
    };
    TestBed.configureTestingModule({ providers: [{ provide: NotesBackup, useValue: { backUp } }] });
    const answer = async <T>(query: SqlQuery, result: () => T): Promise<T> => {
      asked.push(query.statement);
      if (held) await new Promise<void>((resolve) => held!.push(resolve));
      if (query.statement === fails) throw new Error('database');
      return result();
    };
    const change = (query: SqlQuery): void => {
      if (query.statement === DELETE_ALL_NOTES) rows.clear();
      else if (query.statement === DELETE_NOTE) rows.delete(String(query.values[0]));
      else {
        const [id, title, body, created, updated] = query.values;
        rows.set(String(id), {
          id: String(id),
          title: String(title),
          body: String(body),
          createdAtEpochMs: Number(created),
          updatedAtEpochMs: Number(updated),
        });
      }
    };
    notes = TestBed.inject(AppNotes);
    notes.useParts({
      now: () => 9,
      table: {
        query: (query) =>
          answer(query, () =>
            [...rows.values()]
              .filter((row) => query.statement === ALL_NOTES || row.id === query.values[0])
              .map((row) => ({ ...row })),
          ),
        run: (query) => answer(query, () => change(query)),
        // One transaction: all of them, or none when one fails.
        runAll: async (queries) => {
          asked.push(...queries.map(({ statement }) => statement));
          if (queries.some(({ statement }) => statement === fails)) throw new Error('database');
          queries.forEach(change);
        },
      },
    });
    notes.changes.subscribe((list) => lists.push(list.map((note) => `${note.id}:${note.body}`)));
  });

  it('creates an empty note and sends the list with it before it ends', async () => {
    const { noteId: id } = await notes.create();
    expect(rows.get(id)).toEqual({ id, title: '', body: '', createdAtEpochMs: 9, updatedAtEpochMs: 9 });
    expect(lists).toEqual([['a:α', `${id}:`]]);
  });

  it('saves the text as typed and keeps when the note was made', async () => {
    await notes.save({ noteId: 'a', title: ' Α ', body: "α'\n" });
    expect(rows.get('a')).toEqual({ ...A, title: ' Α ', body: "α'\n", updatedAtEpochMs: 9 });
    expect(lists).toEqual([["a:α'\n"]]);
  });

  it('runs one change at a time, in the order asked: a page opened after a save waits for it', async () => {
    held = [];
    expect(notes.busy).toBe(false);
    const saved = notes.save({ noteId: 'a', title: 'Α', body: 'νεότερο' });
    const loaded = notes.load();
    expect(notes.busy).toBe(true);
    while (lists.length < 2) {
      await Promise.resolve();
      held.shift()?.();
    }
    await Promise.all([saved, loaded]);
    expect(notes.busy).toBe(false);
    expect(asked).toEqual([NOTE_BY_ID, UPSERT_NOTE, ALL_NOTES, ALL_NOTES]);
    expect(lists).toEqual([['a:νεότερο'], ['a:νεότερο']]);
  });

  it('counts only writes as busy: a page that waits behind a read alone shows no saving bar (review of PR 294)', async () => {
    held = [];
    const loaded = notes.load();
    const exported = notes.export();
    expect(notes.busy).toBe(false);
    while (lists.length < 2) {
      await Promise.resolve();
      held.shift()?.();
    }
    await Promise.all([loaded, exported]);
    expect(notes.busy).toBe(false);
  });

  it('counts a change as made when only the list after it cannot be read (review 3)', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    await notes.load();
    fails = ALL_NOTES;
    const { noteId: id } = await notes.create();
    await notes.save({ noteId: 'a', title: 'Α', body: 'αβ' });
    await notes.delete(id);
    expect([...rows.keys()]).toEqual(['a']);
    expect(lists).toEqual([['a:α'], [`${id}:`, 'a:α'], ['a:αβ', `${id}:`], ['a:αβ']]);
    await expect(notes.load()).rejects.toThrow('database');
    error.mockRestore();
  });

  it('backs up the whole list after each change, and the next change does not wait for the folder', async () => {
    folder = new Promise(() => undefined);
    await notes.save({ noteId: 'a', title: 'Α', body: 'αβ' });
    const { noteId } = await notes.create();
    await notes.delete('a');
    await notes.export();
    expect(snapshots).toEqual([['a:αβ'], ['a:αβ', `${noteId}:`], [`${noteId}:`], [`${noteId}:`]]);
    expect(lists).toEqual(snapshots);
  });

  it('puts the imported notes in place of all others, or changes nothing', async () => {
    const B: Note = { id: 'b', title: 'Β', body: 'β', createdAtEpochMs: 1, updatedAtEpochMs: 5 };
    fails = UPSERT_NOTE;
    await expect(notes.replaceAll([B])).rejects.toThrow('database');
    expect([...rows.keys()]).toEqual(['a']);
    expect([lists, snapshots]).toEqual([[], []]);
    fails = null;
    expect(await (await notes.replaceAll([B])).backup).toBe('done');
    expect([...rows.values()]).toEqual([B]);
    expect([lists, snapshots]).toEqual([[['b:β']], [['b:β']]]);
    expect(asked.slice(-3)).toEqual([DELETE_ALL_NOTES, UPSERT_NOTE, ALL_NOTES]);
  });

  it('rejects a change that failed, sends no list for it, and goes on with the next', async () => {
    fails = UPSERT_NOTE;
    await expect(notes.save({ noteId: 'a', title: 'Α', body: 'αβ' })).rejects.toThrow('database');
    expect(lists).toEqual([]);
    await notes.delete('a');
    expect(lists).toEqual([[]]);
  });
});
