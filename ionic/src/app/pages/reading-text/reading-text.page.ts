import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { IonContent, IonRippleEffect } from '@ionic/angular';
import { TranslocoPipe } from '@jsverse/transloco';

import { CalendarDataset } from '../../calendar/calendar-dataset';
import { findReading } from '../../calendar/calendar-screen';
import { LessonHeroComponent } from '../../lessons/lesson-hero.component';
import type { CalendarRepository } from '../../logic/calendar/celebrations';

/**
 * «Κείμενο αναγνώσματος», ported from the native `ReadingTextActivity` and `ReadingTextScreen` (ClickUp 1amndjntq9d):
 * the reference, an Αρχαία / Νεοελληνικά choice and the passage. It always opens on the ancient text.
 *
 * The reading is looked up in the εορτολόγιο the calendar has already read (`CalendarDataset`), so coming from the
 * calendar it is there at once; opened on its own, the two cards say «Φόρτωση…» until the file is read. A reading
 * that is not found shows the native messages for that, and no choice.
 */
@Component({
  selector: 'app-reading-text',
  standalone: true,
  imports: [IonContent, IonRippleEffect, TranslocoPipe, LessonHeroComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './reading-text.page.html',
  styleUrl: './reading-text.page.scss',
})
export class ReadingTextPage {
  private readonly dataset = inject(CalendarDataset);

  /** The query's `?id=` and `?date=` (ISO), in place of the native extras `reading_id` and `reading_date`. */
  readonly id = input<string>();
  readonly date = input<string>();

  /** Null until the εορτολόγιο is read. */
  private readonly repository = signal<CalendarRepository | null>(null);
  readonly loading = computed(() => this.repository() === null);
  readonly reading = computed(() => {
    const repository = this.repository();
    return repository && findReading(repository, this.id(), this.date());
  });
  readonly ancientSelected = signal(true);
  readonly passage = computed(() => {
    const reading = this.reading();
    if (reading === null) return '';
    return this.ancientSelected() ? reading.textAncient : reading.textModern;
  });

  constructor() {
    void this.load();
  }

  private async load(): Promise<void> {
    try {
      this.repository.set(await this.dataset.load());
    } catch (error) {
      console.error('The calendar dataset could not be read.', error);
    }
  }
}
