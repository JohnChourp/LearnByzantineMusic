import { TestBed } from '@angular/core/testing';

import type { Note } from '../logic/notes/notes-editor-sync';
import type { SqlQuery } from '../logic/recordings/recordings-index';

import { ALL_NOTES, AppNotes, DELETE_NOTE, NOTE_BY_ID, UPSERT_NOTE } from './app-notes';

const A: Note = { id: 'a', title: 'Α', body: 'α', createdAtEpochMs: 1, updatedAtEpochMs: 1 };

/** The native `NotesRepository` and its `mutationMutex`, on a table that answers when the test lets it. */
describe('AppNotes (native NotesRepository)', () => {
  let rows: Map<string, Note>;
  let asked: string[];
  let held: (() => void)[] | null;
  let fails: string | null;
  let notes: AppNotes;
  let lists: string[][];

  beforeEach(() => {
    rows = new Map([['a', A]]);
    asked = [];
    held = null;
    fails = null;
    lists = [];
    const answer = async <T>(query: SqlQuery, result: () => T): Promise<T> => {
      asked.push(query.statement);
      if (held) await new Promise<void>((resolve) => held!.push(resolve));
      if (query.statement === fails) throw new Error('database');
      return result();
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
        run: (query) =>
          answer(query, () => {
            if (query.statement === DELETE_NOTE) rows.delete(String(query.values[0]));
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
          }),
      },
    });
    notes.changes.subscribe((list) => lists.push(list.map((note) => `${note.id}:${note.body}`)));
  });

  it('creates an empty note and sends the list with it before it ends', async () => {
    const id = await notes.create();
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
    const saved = notes.save({ noteId: 'a', title: 'Α', body: 'νεότερο' });
    const loaded = notes.load();
    while (lists.length < 2) {
      await Promise.resolve();
      held.shift()?.();
    }
    await Promise.all([saved, loaded]);
    expect(asked).toEqual([NOTE_BY_ID, UPSERT_NOTE, ALL_NOTES, ALL_NOTES]);
    expect(lists).toEqual([['a:νεότερο'], ['a:νεότερο']]);
  });

  it('counts a change as made when only the list after it cannot be read (review 3)', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    await notes.load();
    fails = ALL_NOTES;
    const id = await notes.create();
    await notes.save({ noteId: 'a', title: 'Α', body: 'αβ' });
    await notes.delete(id);
    expect([...rows.keys()]).toEqual(['a']);
    expect(lists).toEqual([['a:α'], [`${id}:`, 'a:α'], ['a:αβ', `${id}:`], ['a:αβ']]);
    await expect(notes.load()).rejects.toThrow('database');
    error.mockRestore();
  });

  it('rejects a change that failed, sends no list for it, and goes on with the next', async () => {
    fails = UPSERT_NOTE;
    await expect(notes.save({ noteId: 'a', title: 'Α', body: 'αβ' })).rejects.toThrow('database');
    expect(lists).toEqual([]);
    await notes.delete('a');
    expect(lists).toEqual([[]]);
  });
});
