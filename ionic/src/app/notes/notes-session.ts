import { DestroyRef, Injectable, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';

import {
  EMPTY_NOTES_STATE,
  type NoteSaveRequest,
  type NotesState,
  type NotesStep,
  onBodyEdited,
  onDeleteFailed,
  onDeleteRequested,
  onNoteCreated,
  onNotesChanged,
  onSaveFailed,
  onSaveFinished,
  onSearchChanged,
  onTitleEdited,
  openNote,
  retryFailedSaves,
  saveOpenNote,
} from '../logic/notes/notes-editor-sync';
import { filterNotes, indexNotes } from '../logic/notes/notes-search';

import { AppNotes } from './app-notes';

/** The native `AUTO_SAVE_DELAY_MS`. */
export const AUTO_SAVE_DELAY_MS = 1_200;

/** What the page last says: a string key, and whether it went wrong. */
export interface NotesStatus {
  readonly key: string;
  readonly failed: boolean;
}

/**
 * One visit to the notes page, from the native `NotesViewModel` (ClickUp 1amndjntq9e): it runs what
 * `notes-editor-sync.ts` decides, and saves 1.2 s after the last letter. Provided by the page.
 */
@Injectable()
export class NotesSession {
  private readonly notes = inject(AppNotes);
  private readonly current = signal<NotesState>(EMPTY_NOTES_STATE);
  /** Each note in its searchable form, made once per list and not on every letter of a search. */
  private indexed = indexNotes(EMPTY_NOTES_STATE.notes);
  private autoSave: ReturnType<typeof setTimeout> | undefined;

  readonly state = this.current.asReadonly();
  /** The first list has arrived: until then the page does not say there are no notes. */
  readonly loaded = signal(false);
  /** A change the user asked for is running; an autosave is not shown. */
  readonly saving = signal(false);
  readonly status = signal<NotesStatus | null>(null);

  constructor() {
    this.notes.changes.pipe(takeUntilDestroyed()).subscribe((notes) => {
      this.indexed = indexNotes(notes);
      this.loaded.set(true);
      // Only a new search, or its delete, takes the open note out of the editor; not an edit that the search misses.
      this.showFound(notes.some(({ id }) => id === this.current().selectedNoteId));
    });
    inject(DestroyRef).onDestroy(() => clearTimeout(this.autoSave));
    this.notes.load().catch((error: unknown) => this.failed('port_notes_load_failed', error));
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
    this.current.update((state) => onTitleEdited(state, title));
    this.scheduleAutoSave();
  }

  editBody(body: string): void {
    this.current.update((state) => onBodyEdited(state, body));
    this.scheduleAutoSave();
  }

  async create(): Promise<void> {
    this.saveOpen();
    // The new note is empty, so a search would keep it out of the list, and so out of the editor too.
    if (this.current().searchQuery !== '') this.search('');
    await this.shown('notes_status_created', async () => {
      const noteId = await this.notes.create();
      // Anything typed into the old note while this one was being created is saved to it.
      this.saveOpen();
      this.current.update((state) => onNoteCreated(state, noteId));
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
        await this.notes.delete(noteId);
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

  private scheduleAutoSave(): void {
    clearTimeout(this.autoSave);
    this.autoSave = setTimeout(() => this.saveOpen(), AUTO_SAVE_DELAY_MS);
  }

  /** Starts again the saves that failed for notes left since. */
  private retryFailed(): Promise<void>[] {
    const { state, saves } = retryFailedSaves(this.current());
    this.current.set(state);
    return saves.map((save) => this.write(save));
  }

  /** Takes [step] on, and its save and the [retried] ones as an autosave, which says only how it ended. */
  private async run(step: NotesStep, retried: Promise<void>[] = []): Promise<void> {
    if (step.save === null && retried.length === 0) {
      this.current.set(step.state);
      return;
    }
    try {
      await this.store(step, retried);
      this.status.set({ key: 'notes_status_auto_saved', failed: false });
    } catch (error) {
      this.failed('port_notes_change_failed', error);
    }
  }

  /** Takes [step] on, with its save already recorded as running, and waits for that save and the [retried] ones. */
  private async store({ state, save }: NotesStep, retried: Promise<void>[]): Promise<void> {
    this.current.set(state);
    await Promise.all(save === null ? retried : [...retried, this.write(save)]);
  }

  private async write(save: NoteSaveRequest): Promise<void> {
    try {
      await this.notes.save(save);
    } catch (error) {
      this.current.update((now) => onSaveFailed(now, save));
      throw error;
    }
    this.current.update((now) => onSaveFinished(now, save));
  }

  /** Runs a change the user asked for, shown as it runs, and says how it ended. */
  private async shown(done: string, change: () => Promise<void>): Promise<void> {
    this.saving.set(true);
    try {
      await change();
      this.status.set({ key: done, failed: false });
    } catch (error) {
      this.failed('port_notes_change_failed', error);
    } finally {
      this.saving.set(false);
    }
  }

  private failed(key: string, error: unknown): void {
    console.error('The notes could not be read or changed.', error);
    this.status.set({ key, failed: true });
  }

  private showFound(keepOpen: boolean): void {
    const found = filterNotes(this.indexed, this.current().searchQuery);
    this.current.update((state) => onNotesChanged(state, found, keepOpen));
  }
}
