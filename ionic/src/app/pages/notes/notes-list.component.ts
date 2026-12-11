import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import {
  IonIcon,
  IonInfiniteScroll,
  IonInfiniteScrollContent,
  IonRippleEffect,
  type InfiniteScrollCustomEvent,
} from '@ionic/angular';
import { TranslocoPipe } from '@jsverse/transloco';

import { noteDate } from '../../logic/notes/note-date';
import type { Note } from '../../logic/notes/notes-editor-sync';
import { kotlinTrim } from '../../logic/text/kotlin-text';

/** More of a note's text than its row's two lines can show: a long one is not laid out in full for them. */
const PREVIEW_LENGTH = 400;

/** Rows drawn at a time, as in the recordings manager; more come as the list is scrolled (native's is lazy). */
export const NOTES_PAGE_SIZE = 60;

/** The notes found, newest first, the open one marked; from the native `NotesScreen` (ClickUp 1amndjntq9e). */
@Component({
  selector: 'app-notes-list',
  standalone: true,
  imports: [IonIcon, IonInfiniteScroll, IonInfiniteScrollContent, IonRippleEffect, TranslocoPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './notes-list.component.html',
  styleUrl: './notes-list.component.scss',
})
export class NotesListComponent {
  readonly notes = input.required<readonly Note[]>();
  readonly openNoteId = input.required<string | null>();
  readonly searching = input.required<boolean>();
  /** Until the first list arrives, the page does not say there are no notes. */
  readonly loaded = input.required<boolean>();
  readonly opened = output<string>();

  private readonly drawn = signal(NOTES_PAGE_SIZE);
  readonly hasMore = computed(() => this.notes().length > this.drawn());
  readonly rows = computed(() =>
    this.notes()
      .slice(0, this.drawn())
      .map(({ id, title, body, updatedAtEpochMs }) => ({
        id,
        title: kotlinTrim(title) === '' ? null : title,
        body: kotlinTrim(body) === '' ? null : body.slice(0, PREVIEW_LENGTH),
        updated: noteDate(updatedAtEpochMs),
      })),
  );

  drawMore(event: InfiniteScrollCustomEvent): void {
    this.drawn.update((rows) => rows + NOTES_PAGE_SIZE);
    void event.target.complete();
  }
}
