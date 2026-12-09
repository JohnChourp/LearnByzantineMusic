import { ChangeDetectionStrategy, Component, type OnDestroy, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { App } from '@capacitor/app';
import type { PluginListenerHandle } from '@capacitor/core';
import { IonContent } from '@ionic/angular';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';

import { LessonHeroComponent } from '../../lessons/lesson-hero.component';
import type { LocalDate } from '../../logic/calendar/local-date';
import { type PracticeSummary, weekDaysPractised, weekTotalMinutes } from '../../logic/practice/practice-summary';
import { PracticeLogStore } from '../../practice/practice-log-store';
import { registerMaterialIcons } from '../../theme/material-icons';

/** The native `BAR_MAX_HEIGHT_DP`: the tallest bar of the week. */
const BAR_MAX_HEIGHT = 96;

/** One bar of the weekly chart, ready for the template. */
export interface PracticeBar {
  readonly label: string;
  readonly fullDay: string;
  readonly minutes: number;
  readonly height: number;
}

/**
 * «Ιστορικό εξάσκησης», ported from the native `PracticeHistoryActivity` (ClickUp 1amndjntq9c): the streak, the best
 * streak and the last seven days as bars of minutes. The reminder card comes with the reminder itself.
 *
 * Read again on every entry and every return to the app, as the native `onResume`: a session completed elsewhere has
 * to show.
 */
@Component({
  selector: 'app-practice-history',
  standalone: true,
  imports: [IonContent, TranslocoPipe, LessonHeroComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './practice-history.page.html',
  styleUrl: './practice-history.page.scss',
})
export class PracticeHistoryPage implements OnDestroy {
  private readonly store = inject(PracticeLogStore);
  private readonly transloco = inject(TranslocoService);
  private readonly language = toSignal(this.transloco.langChanges$, { initialValue: this.transloco.getActiveLang() });
  private readonly resume: Promise<PluginListenerHandle | null>;

  /** Null until the first read; a read that fails keeps what is shown. */
  readonly summary = signal<PracticeSummary | null>(null);

  readonly bars = computed<PracticeBar[]>(() => {
    const week = this.summary()?.week ?? [];
    const language = this.language();
    // Native: the tallest bar of the week, at least 5 minutes, and integer dp, never under 3.
    const tallest = Math.max(...week.map((bar) => bar.minutes), 5);
    return week.map((bar) => ({
      label: weekday(bar.date, language, 'short'),
      fullDay: weekday(bar.date, language, 'long'),
      minutes: bar.minutes,
      height: Math.max(Math.trunc((BAR_MAX_HEIGHT * bar.minutes) / tallest), 3),
    }));
  });

  readonly weekDays = computed(() => weekDaysPractised(this.summary()?.week ?? []));
  readonly weekMinutes = computed(() => weekTotalMinutes(this.summary()?.week ?? []));

  constructor() {
    registerMaterialIcons();
    this.resume = App.addListener('resume', () => void this.refresh()).catch(() => null);
  }

  /** Ionic's `onResume` of a page: shown, or shown again after back. */
  ionViewWillEnter(): void {
    void this.refresh();
  }

  ngOnDestroy(): void {
    void this.resume.then((handle) => handle?.remove());
  }

  async refresh(): Promise<void> {
    try {
      this.summary.set(await this.store.summary());
    } catch (error) {
      console.error('The practice history could not be read.', error);
    }
  }
}

/** The name of [date]'s day, as the native `DayOfWeek.getDisplayName`, in [language]. */
function weekday(date: LocalDate, language: string, width: 'short' | 'long'): string {
  return new Intl.DateTimeFormat(language, { weekday: width, timeZone: 'UTC' }).format(
    Date.UTC(date.year, date.month - 1, date.day),
  );
}
