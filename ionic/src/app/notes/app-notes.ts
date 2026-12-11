import { Injectable, inject } from '@angular/core';
import { Subject } from 'rxjs';

import { type Note, type NoteSaveRequest, noteToStore } from '../logic/notes/notes-editor-sync';
import type { SqlQuery } from '../logic/recordings/recordings-index';
import { AppDatabases, NOTES_SCHEMA } from '../storage/app-databases';

/** The table the notes live in, replaceable in tests. */
export interface NotesTable {
  query(query: SqlQuery): Promise<Record<string, unknown>[]>;
  run(query: SqlQuery): Promise<void>;
}

/** The native `NotesDao` statements. */
export const ALL_NOTES = 'SELECT * FROM notes ORDER BY updatedAtEpochMs DESC, createdAtEpochMs DESC';
export const NOTE_BY_ID = 'SELECT * FROM notes WHERE id = ? LIMIT 1';
export const UPSERT_NOTE =
  `INSERT OR REPLACE INTO notes (${NOTES_SCHEMA.columns.join(', ')}) ` +
  `VALUES (${NOTES_SCHEMA.columns.map(() => '?').join(', ')})`;
export const DELETE_NOTE = 'DELETE FROM notes WHERE id = ?';

/**
 * The user's notes, from the native `NotesRepository` and `NotesDao` (ClickUp 1amndjntq9e).
 *
 * One change runs at a time, in the order asked for, and each sends the whole list to [changes] before it ends. It
 * goes on when the page that asked for it is gone, so the text saved on the way out is stored, and the next page,
 * whose [load] waits its turn, never opens an older one (the native `lastExitFlush`).
 *
 * A change that reached the database has succeeded, also when the list cannot be read after it: the last list is then
 * sent with the change made in it.
 */
@Injectable({ providedIn: 'root' })
export class AppNotes {
  private readonly databases = inject(AppDatabases);
  private table: NotesTable = {
    query: async ({ statement, values }) =>
      (await (await this.databases.connection(NOTES_SCHEMA)).query(statement, values)).values ?? [],
    run: async ({ statement, values }) => {
      await (await this.databases.connection(NOTES_SCHEMA)).run(statement, values);
    },
  };
  private now = (): number => Date.now();
  private last: Promise<unknown> = Promise.resolve();
  /** The last list sent. */
  private sent: readonly Note[] | null = null;

  /** Every note, newest first, after [load] and after each change. */
  readonly changes = new Subject<readonly Note[]>();

  /** For tests: the table and the clock. */
  useParts(parts: { table: NotesTable; now?: () => number }): void {
    this.table = parts.table;
    if (parts.now) this.now = parts.now;
  }

  load(): Promise<void> {
    return this.inTurn(async () => this.send(await this.all()));
  }

  /** A new, empty note; its id is what the editor opens next. */
  create(): Promise<string> {
    return this.inTurn(async () => {
      const id = crypto.randomUUID();
      await this.upsert(noteToStore({ noteId: id, title: '', body: '' }, null, this.now()));
      return id;
    });
  }

  save(request: NoteSaveRequest): Promise<void> {
    return this.inTurn(async () => {
      const [existing] = await this.table.query({ statement: NOTE_BY_ID, values: [request.noteId] });
      await this.upsert(noteToStore(request, existing ? noteOfRow(existing) : null, this.now()));
    });
  }

  delete(noteId: string): Promise<void> {
    return this.inTurn(async () => {
      await this.table.run({ statement: DELETE_NOTE, values: [noteId] });
      await this.sendAfter((notes) => notes.filter(({ id }) => id !== noteId));
    });
  }

  private async upsert(note: Note): Promise<void> {
    const values = NOTES_SCHEMA.columns.map((column) => note[column as keyof Note]);
    await this.table.run({ statement: UPSERT_NOTE, values });
    await this.sendAfter((notes) => [note, ...notes.filter(({ id }) => id !== note.id)]);
  }

  /** Sends the list after a change that is in the database; [made] makes it in the last list, if none can be read. */
  private async sendAfter(made: (notes: readonly Note[]) => readonly Note[]): Promise<void> {
    let notes: readonly Note[];
    try {
      notes = await this.all();
    } catch (error) {
      console.error('The notes could not be read after a change.', error);
      if (this.sent === null) return;
      notes = made(this.sent);
    }
    this.send(notes);
  }

  private async all(): Promise<readonly Note[]> {
    return (await this.table.query({ statement: ALL_NOTES, values: [] })).map(noteOfRow);
  }

  private send(notes: readonly Note[]): void {
    this.sent = notes;
    this.changes.next(notes);
  }

  /** Runs [change] after everything asked for before it, whatever came of that. */
  private inTurn<T>(change: () => Promise<T>): Promise<T> {
    const run = this.last.catch(() => undefined).then(change);
    this.last = run;
    return run;
  }
}

function noteOfRow(row: Record<string, unknown>): Note {
  return {
    id: String(row['id']),
    title: String(row['title']),
    body: String(row['body']),
    createdAtEpochMs: Number(row['createdAtEpochMs']),
    updatedAtEpochMs: Number(row['updatedAtEpochMs']),
  };
}
