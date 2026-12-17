import { Injectable, inject } from '@angular/core';
import { Subject } from 'rxjs';

import { type Note, type NoteSaveRequest, noteToStore } from '../logic/notes/notes-editor-sync';
import type { SqlQuery } from '../logic/recordings/recordings-index';
import { AppDatabases, NOTES_SCHEMA } from '../storage/app-databases';

import { type BackupResult, NotesBackup } from './notes-backup';

/** The table the notes live in, replaceable in tests. */
export interface NotesTable {
  query(query: SqlQuery): Promise<Record<string, unknown>[]>;
  run(query: SqlQuery): Promise<void>;
  /** All of [queries] or none, in one transaction. */
  runAll(queries: readonly SqlQuery[]): Promise<void>;
}

/** A change that is in the database. Its snapshot goes to the backup folder on its own time, and never fails it. */
export interface StoredChange {
  readonly backup: Promise<BackupResult>;
}

/** The native `NotesDao` statements. */
export const ALL_NOTES = 'SELECT * FROM notes ORDER BY updatedAtEpochMs DESC, createdAtEpochMs DESC';
export const NOTE_BY_ID = 'SELECT * FROM notes WHERE id = ? LIMIT 1';
export const UPSERT_NOTE =
  `INSERT OR REPLACE INTO notes (${NOTES_SCHEMA.columns.join(', ')}) ` +
  `VALUES (${NOTES_SCHEMA.columns.map(() => '?').join(', ')})`;
export const DELETE_NOTE = 'DELETE FROM notes WHERE id = ?';
export const DELETE_ALL_NOTES = 'DELETE FROM notes';

/**
 * The user's notes, from the native `NotesRepository` and `NotesDao` (ClickUp 1amndjntq9e).
 *
 * One change runs at a time, in the order asked for, and each sends the whole list to [changes] before it ends. It
 * goes on when the page that asked for it is gone, so the text saved on the way out is stored, and the next page,
 * whose [load] waits its turn, never opens an older one (the native `lastExitFlush`).
 *
 * A change that reached the database has succeeded, also when the list cannot be read after it: the last list is then
 * sent with the change made in it. Every change is followed by a snapshot of that list in the backup folder
 * ([NotesBackup]); the next change does not wait for it, as a folder in the cloud can be slow.
 */
@Injectable({ providedIn: 'root' })
export class AppNotes {
  private readonly databases = inject(AppDatabases);
  private readonly backup = inject(NotesBackup);
  private table: NotesTable = {
    query: async ({ statement, values }) =>
      (await (await this.databases.connection(NOTES_SCHEMA)).query(statement, values)).values ?? [],
    run: async ({ statement, values }) => {
      await (await this.databases.connection(NOTES_SCHEMA)).run(statement, values);
    },
    runAll: async (queries) => {
      const set = queries.map(({ statement, values }) => ({ statement, values: [...values] }));
      await (await this.databases.connection(NOTES_SCHEMA)).executeSet(set, true);
    },
  };
  private now = (): number => Date.now();
  private last: Promise<unknown> = Promise.resolve();
  /** Writes asked for that have not ended yet. */
  private writing = 0;
  /** The last list sent. */
  private sent: readonly Note[] | null = null;

  /** Every note, newest first, after [load] and after each change. */
  readonly changes = new Subject<readonly Note[]>();

  /** A write is running or waiting its turn, such as the save made on the way out of the notes page; a read is not. */
  get busy(): boolean {
    return this.writing > 0;
  }

  /** For tests: the table and the clock. */
  useParts(parts: { table: NotesTable; now?: () => number }): void {
    this.table = parts.table;
    if (parts.now) this.now = parts.now;
  }

  load(): Promise<void> {
    return this.inTurn(async () => this.send(await this.all()), false);
  }

  /** A new, empty note; its id is what the editor opens next. */
  create(): Promise<StoredChange & { noteId: string }> {
    return this.inTurn(async () => {
      const noteId = crypto.randomUUID();
      await this.upsert(noteToStore({ noteId, title: '', body: '' }, null, this.now()));
      return { noteId, ...this.backedUp() };
    });
  }

  save(request: NoteSaveRequest): Promise<StoredChange> {
    return this.inTurn(async () => {
      const [existing] = await this.table.query({ statement: NOTE_BY_ID, values: [request.noteId] });
      await this.upsert(noteToStore(request, existing ? noteOfRow(existing) : null, this.now()));
      return this.backedUp();
    });
  }

  delete(noteId: string): Promise<StoredChange> {
    return this.inTurn(async () => {
      await this.table.run({ statement: DELETE_NOTE, values: [noteId] });
      await this.sendAfter((notes) => notes.filter(({ id }) => id !== noteId));
      return this.backedUp();
    });
  }

  /** [notes] in place of every note there is, or, when that fails, the notes there were. */
  replaceAll(notes: readonly Note[]): Promise<StoredChange> {
    return this.inTurn(async () => {
      await this.table.runAll([{ statement: DELETE_ALL_NOTES, values: [] }, ...notes.map(upsertOf)]);
      await this.sendAfter(() => notes);
      return this.backedUp();
    });
  }

  /** «Εξαγωγή τώρα»: a snapshot without a change. */
  export(): Promise<StoredChange> {
    return this.inTurn(async () => {
      this.send(await this.all());
      return this.backedUp();
    }, false);
  }

  /** The snapshot of the list as it is after the change just made; in an object, so nobody waits for it unasked. */
  private backedUp(): StoredChange {
    // Without any list there is nothing true to write: the next change that reads one is backed up whole.
    return { backup: this.sent === null ? Promise.resolve('failed') : this.backup.backUp(this.sent) };
  }

  private async upsert(note: Note): Promise<void> {
    await this.table.run(upsertOf(note));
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

  /** Runs [change] after everything asked for before it, whatever came of that; [writes] counts it in [busy]. */
  private inTurn<T>(change: () => Promise<T>, writes = true): Promise<T> {
    if (writes) this.writing++;
    const run = this.last
      .catch(() => undefined)
      .then(change)
      .finally(() => {
        if (writes) this.writing--;
      });
    this.last = run;
    return run;
  }
}

function upsertOf(note: Note): SqlQuery {
  return { statement: UPSERT_NOTE, values: NOTES_SCHEMA.columns.map((column) => note[column as keyof Note]) };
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
