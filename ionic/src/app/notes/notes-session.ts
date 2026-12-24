import { DestroyRef, Injectable, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';

import { NotesBackupError, decodeSnapshot } from '../logic/notes/notes-backup-codec';
import {
  EMPTY_NOTES_STATE,
  type Note,
  type NoteSaveRequest,
  type NotesState,
  type NotesStep,
  beginNote,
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
  staysOpen,
} from '../logic/notes/notes-editor-sync';
import { filterNotes, indexNotes } from '../logic/notes/notes-search';

import { AppNotes, type StoredChange } from './app-notes';
import { type BackupResult, type FolderChoice, NotesBackup, type ResyncResult } from './notes-backup';

/** The native `AUTO_SAVE_DELAY_MS`. */
export const AUTO_SAVE_DELAY_MS = 1_200;

/** What the page last says: a string key, and how it went, by the native `statusVisual`. */
export interface NotesStatus {
  readonly key: string;
  readonly tone: 'good' | 'info' | 'bad';
}

const good = (key: string): NotesStatus => ({ key, tone: 'good' });
const info = (key: string): NotesStatus => ({ key, tone: 'info' });
const bad = (key: string): NotesStatus => ({ key, tone: 'bad' });

/** What a change says instead when its snapshot did not reach the folder, or older ones still wait. */
const NOT_BACKED_UP: Readonly<Record<Exclude<BackupResult, 'done'>, NotesStatus>> = {
  partial: info('notes_status_sync_partial_pending'),
  failed: bad('notes_status_sync_failed_local_saved'),
};

const IMPORT_REFUSED = {
  invalid: 'notes_status_import_invalid_json',
  newer: 'notes_status_import_newer_version',
  unread: 'notes_status_import_read_failed',
} as const;

const RESYNCED: Readonly<Record<ResyncResult, NotesStatus>> = {
  done: good('notes_status_resync_success'),
  nothing: info('notes_status_resync_nothing'),
  failed: bad('notes_status_resync_failed'),
};

/**
 * One visit to the notes page, from the native `NotesViewModel` (ClickUp 1amndjntq9e): it runs what
 * `notes-editor-sync.ts` decides, and saves 1.2 s after the last letter. Provided by the page.
 *
 * As natively, nothing is written without a backup folder ([enabled]), and the page asks for one as it opens.
 */
@Injectable()
export class NotesSession {
  private readonly notes = inject(AppNotes);
  private readonly backup = inject(NotesBackup);
  private readonly current = signal<NotesState>(EMPTY_NOTES_STATE);
  /** Each note in its searchable form, made once per list and not on every letter of a search. */
  private indexed = indexNotes(EMPTY_NOTES_STATE.notes);
  private autoSave: ReturnType<typeof setTimeout> | undefined;
  /** Which visit asks for a folder: another one, or the way out, ends the one before. */
  private visit = 0;
  /** Saves that did not reach the database so far. */
  private failedSaves = 0;
  private readonly importing = signal(false);

  readonly state = this.current.asReadonly();
  /** The first list has arrived: until then the page does not say there are no notes. */
  readonly loaded = signal(false);
  /** A change the user asked for is running; an autosave is not shown. */
  readonly saving = signal(false);
  readonly status = signal<NotesStatus | null>(null);
  readonly sync = this.backup.state;
  /** The stored folder has been looked up: until then the page does not ask for one. */
  readonly folderKnown = signal(false);
  /** The native `canInteractWithNotes`; nor does anybody type into a note that an import is replacing. */
  readonly enabled = computed(() => this.sync().folderUri !== null && !this.importing());
  /**
   * The title and the body take text. Not before the first list, which puts its open note over whatever they hold;
   * natively they do, and text typed that early is lost (ClickUp 1amndjnxbvq).
   */
  readonly editable = computed(() => this.enabled() && this.loaded());

  constructor() {
    this.notes.changes.pipe(takeUntilDestroyed()).subscribe((notes) => {
      this.indexed = indexNotes(notes);
      this.loaded.set(true);
      // Only a new search, or its delete, takes the open note out of the editor; not an edit that the search misses.
      this.showFound(staysOpen(this.current(), notes));
    });
    inject(DestroyRef).onDestroy(() => {
      this.stopAsking();
      clearTimeout(this.autoSave);
    });
    // The native re-entry wait (`lastExitFlush`): a save still running from the page left before is waited for, with
    // the saving bar shown until the notes are read after it.
    const waiting = this.notes.busy;
    if (waiting) this.saving.set(true);
    this.notes
      .load()
      .catch((error: unknown) => this.failed('port_notes_load_failed', error))
      .finally(() => {
        if (waiting) this.saving.set(false);
      });
  }

  /**
   * The native `ensureBackupFolderConfigured`: without a folder the app may use, its picker opens, and again each time
   * it closes without one. [say] shows a string key for a moment. It ends as the page is left ([stopAsking]), or if no
   * picker can open.
   */
  async requireFolder(say: (key: string) => Promise<void>): Promise<void> {
    const visit = ++this.visit;
    let ready = await this.backup.refresh();
    this.folderKnown.set(true);
    while (!ready && visit === this.visit) {
      const choice = await this.chooseFolder(say);
      if (choice === 'failed' || choice === 'busy') return;
      if (choice === 'cancelled') await say('notes_folder_required_hint');
      ready = choice === 'chosen';
    }
  }

  /** The page is being left: no picker opens over the next one. */
  stopAsking(): void {
    this.visit++;
  }

  /** «Επιλογή φακέλου». */
  async chooseFolder(say: (key: string) => Promise<void>): Promise<FolderChoice> {
    const choice = await this.backup.chooseFolder();
    if (choice === 'chosen') this.status.set(good('notes_status_folder_selected'));
    if (choice === 'denied') await say('notes_status_folder_permission_error');
    if (choice === 'failed') this.status.set(bad('notes_status_folder_permission_error'));
    return choice;
  }

  /** «Επανασυγχρονισμός». */
  async resync(): Promise<void> {
    this.saving.set(true);
    this.status.set(RESYNCED[await this.backup.syncPending()]);
    this.saving.set(false);
  }

  /** «Εξαγωγή τώρα», with what is typed and not saved yet; not a success when that text could not be saved. */
  async export(): Promise<void> {
    const failedBefore = this.failedSaves;
    this.saveOpen();
    await this.shown('notes_status_exported', async () => {
      // Every save asked for before it, one already running too, has ended by now.
      const change = await this.notes.export();
      if (this.failedSaves > failedBefore) throw new Error('The snapshot lacks text that was not saved.');
      return change;
    });
  }

  /** «Import backup»: the notes of a file the user picks, in place of all of these. A file it refuses changes nothing. */
  async import(): Promise<void> {
    let imported: readonly Note[];
    try {
      const text = await this.backup.pickBackup();
      if (text === null) return;
      imported = decodeSnapshot(text);
    } catch (error) {
      console.error('The backup was not imported.', error);
      const reason = error instanceof NotesBackupError ? error.reason : 'unread';
      this.status.set(bad(IMPORT_REFUSED[reason]));
      return;
    }
    // Saved before the import: after it, this text would go over the imported notes.
    this.saveOpen();
    this.importing.set(true);
    await this.shown('notes_status_imported', async () => {
      try {
        const change = await this.notes.replaceAll(imported);
        this.current.update(onImportFinished);
        return change;
      } finally {
        this.importing.set(false);
      }
    });
  }

  search(query: string): void {
    // The search may hide the open note: its unsaved text is saved now, not by the pending autosave.
    clearTimeout(this.autoSave);
    void this.run(onSearchChanged(this.current(), query));
    this.showFound(false);
  }

  open(noteId: string): void {
    this.saveOpen();
    this.current.update((state) => openNote(state, noteId));
  }

  editTitle(title: string): void {
    this.current.update((state) => onTitleEdited(this.typedInto(state), title));
    this.scheduleAutoSave();
  }

  editBody(body: string): void {
    this.current.update((state) => onBodyEdited(this.typedInto(state), body));
    this.scheduleAutoSave();
  }

  /** A new note, open in the editor; not a success when the text of the note left for it could not be saved. */
  async create(): Promise<void> {
    const failedBefore = this.failedSaves;
    this.saveOpen();
    // The new note is empty, so a search would keep it out of the list, and so out of the editor too.
    if (this.current().searchQuery !== '') this.search('');
    await this.shown('notes_status_created', async () => {
      const created = await this.notes.create();
      // Anything typed into the old note while this one was being created is saved to it.
      this.saveOpen();
      this.current.update((state) => onNoteCreated(state, created.noteId));
      const backup = created.backup.then((result) => {
        if (this.failedSaves > failedBefore) throw new Error('The text of the note before was not saved.');
        return result;
      });
      return { backup };
    });
  }

  async delete(): Promise<void> {
    const noteId = this.current().selectedNoteId;
    if (noteId === null) return;
    // No save of this note from here on: one queued behind the delete would write it back.
    clearTimeout(this.autoSave);
    this.current.update(onDeleteRequested);
    await this.shown('notes_status_deleted', async () => {
      try {
        return await this.notes.delete(noteId);
      } catch (error) {
        this.current.update(onDeleteFailed);
        throw error;
      }
    });
  }

  /** «Save τώρα». */
  async saveNow(): Promise<void> {
    clearTimeout(this.autoSave);
    const retried = this.retryFailed();
    const step = saveOpenNote(this.current());
    if (step.save === null && retried.length === 0) return;
    await this.shown('notes_status_saved', () => this.store(step, retried));
  }

  /** All unsaved text, saved now: the editor or the page is about to leave the open note. */
  saveOpen(): void {
    clearTimeout(this.autoSave);
    const retried = this.retryFailed();
    void this.run(saveOpenNote(this.current()), retried);
  }

  /** What is typed goes into the open note, or else into a new one (ClickUp 1amndjnxbw4). */
  private typedInto(state: NotesState): NotesState {
    return state.selectedNoteId === null ? beginNote(state, crypto.randomUUID()) : state;
  }

  private scheduleAutoSave(): void {
    clearTimeout(this.autoSave);
    this.autoSave = setTimeout(() => this.saveOpen(), AUTO_SAVE_DELAY_MS);
  }

  /** Starts again the saves that failed for notes left since. */
  private retryFailed(): Promise<StoredChange>[] {
    const { state, saves } = retryFailedSaves(this.current());
    this.current.set(state);
    return saves.map((save) => this.write(save));
  }

  /** Takes [step] on, and its save and the [retried] ones as an autosave, which says only how it ended. */
  private async run(step: NotesStep, retried: Promise<StoredChange>[] = []): Promise<void> {
    if (step.save === null && retried.length === 0) {
      this.current.set(step.state);
      return;
    }
    try {
      await this.store(step, retried);
      this.status.set(good('notes_status_auto_saved'));
    } catch (error) {
      this.failed('port_notes_change_failed', error);
    }
  }

  /**
   * Takes [step] on, with its save already recorded as running, and waits for that save and the [retried] ones. The
   * last of them is returned, whose snapshot holds them all.
   */
  private async store({ state, save }: NotesStep, retried: Promise<StoredChange>[]): Promise<StoredChange> {
    this.current.set(state);
    const changes = await Promise.all(save === null ? retried : [...retried, this.write(save)]);
    return changes[changes.length - 1];
  }

  private async write(save: NoteSaveRequest): Promise<StoredChange> {
    let change: StoredChange;
    try {
      change = await this.notes.save(save);
    } catch (error) {
      this.failedSaves++;
      this.current.update((now) => onSaveFailed(now, save));
      throw error;
    }
    this.current.update((now) => onSaveFinished(now, save));
    return change;
  }

  /** Runs a change the user asked for, shown until its snapshot has ended too, and says how both did. */
  private async shown(done: string, change: () => Promise<StoredChange>): Promise<void> {
    this.saving.set(true);
    try {
      const { backup } = await change();
      const result = await backup;
      this.status.set(result === 'done' ? good(done) : NOT_BACKED_UP[result]);
    } catch (error) {
      this.failed('port_notes_change_failed', error);
    } finally {
      this.saving.set(false);
    }
  }

  private failed(key: string, error: unknown): void {
    console.error('The notes could not be read or changed.', error);
    this.status.set(bad(key));
  }

  private showFound(keepOpen: boolean): void {
    const found = filterNotes(this.indexed, this.current().searchQuery);
    this.current.update((state) => onNotesChanged(state, found, keepOpen));
  }
}
