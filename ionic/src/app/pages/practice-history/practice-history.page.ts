import {
  ChangeDetectionStrategy,
  Component,
  type ElementRef,
  type OnDestroy,
  computed,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { App } from '@capacitor/app';
import type { PluginListenerHandle } from '@capacitor/core';
import { IonContent, IonRippleEffect, IonToggle } from '@ionic/angular';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';

import { LessonHeroComponent } from '../../lessons/lesson-hero.component';
import type { LocalDate } from '../../logic/calendar/local-date';
import { millisUntilNextDay } from '../../logic/calendar/next-day';
import type { ReminderTime } from '../../logic/practice/practice-reminder-policy';
import { type PracticeSummary, weekDaysPractised, weekTotalMinutes } from '../../logic/practice/practice-summary';
import { PracticeLogStore } from '../../practice/practice-log-store';
import { PracticeReminders } from '../../practice/practice-reminders';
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

/** The reminder card's state, as the native `PracticeHistoryUi` has it. */
export interface ReminderCard {
  readonly enabled: boolean;
  readonly time: ReminderTime;
  /** The phone's clock format; undefined in a browser, where the language decides. */
  readonly is24Hour: boolean | undefined;
  /** Notifications refused: the card says so while the reminder is on. */
  readonly blocked: boolean;
}

/**
 * «Ιστορικό εξάσκησης», ported from the native `PracticeHistoryActivity` (ClickUp 1amndjntq9c): the streak, the best
 * streak, the last seven days as bars of minutes, and the reminder (PR 9). Its time is picked in the phone's own
 * time picker, as the native `TimePickerDialog`.
 *
 * Read again on every entry and every return to the app, as the native `onResume`: a session completed elsewhere has
 * to show. The figures are read again at midnight too, for a page left open (ClickUp 1amndjnx99e).
 */
@Component({
  selector: 'app-practice-history',
  standalone: true,
  imports: [IonContent, IonRippleEffect, IonToggle, TranslocoPipe, LessonHeroComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './practice-history.page.html',
  styleUrl: './practice-history.page.scss',
})
export class PracticeHistoryPage implements OnDestroy {
  private readonly store = inject(PracticeLogStore);
  private readonly reminders = inject(PracticeReminders);
  private readonly timeInput = viewChild<ElementRef<HTMLInputElement>>('timeInput');
  private readonly transloco = inject(TranslocoService);
  private readonly language = toSignal(this.transloco.langChanges$, { initialValue: this.transloco.getActiveLang() });
  private readonly resume: Promise<PluginListenerHandle | null>;
  private midnight: ReturnType<typeof setTimeout> | undefined;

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

  /** Null until the first read; a read that fails keeps what is shown. */
  readonly reminder = signal<ReminderCard | null>(null);

  readonly timeLabel = computed(() => {
    const card = this.reminder();
    return card === null ? '' : formatReminderTime(card.time, this.language(), card.is24Hour);
  });

  /** The time as the picker reads it: `HH:mm`. */
  readonly timeValue = computed(() => {
    const time = this.reminder()?.time;
    return time === undefined ? '' : `${pad(time.hour)}:${pad(time.minute)}`;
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
    clearTimeout(this.midnight);
    void this.resume.then((handle) => handle?.remove());
  }

  async refresh(): Promise<void> {
    await Promise.all([this.refreshSummary(), this.refreshReminder()]);
  }

  /** As the native switch; the card is read again after the permission's answer. */
  async setReminder(on: boolean): Promise<void> {
    this.reminder.update((card) => card && { ...card, enabled: on });
    try {
      await this.reminders.setEnabled(on);
    } catch (error) {
      console.error('The practice reminder could not be saved.', error);
    }
    await this.refreshReminder();
  }

  /** The native clock dialog is open. */
  private picking = false;

  /**
   * «Αλλαγή ώρας». On Android, the native app's own clock dialog, in the app's language (B-HIST-08). Elsewhere the
   * phone's time picker of the input; where `showPicker` is missing, a tap on the input does it.
   */
  async pickTime(): Promise<void> {
    if (this.reminders.platform === 'android') {
      const card = this.reminder();
      // One dialog at a time: a second quick tap opens no second one.
      if (card === null || this.picking) return;
      this.picking = true;
      try {
        const picked = await this.reminders.pickTime(card.time);
        if (picked !== null) await this.storeTime(picked);
      } finally {
        this.picking = false;
      }
      return;
    }
    const input = this.timeInput()?.nativeElement;
    if (input === undefined) return;
    // iOS's WebView has `showPicker()` but opens nothing from it: its time wheel opens when the tap focuses the input.
    if (this.reminders.platform === 'ios') {
      input.focus();
      return;
    }
    try {
      input.showPicker();
    } catch {
      input.focus();
      input.click();
    }
  }

  async timePicked(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const [hour, minute] = input.value.split(':').map(Number);
    if (!Number.isInteger(hour) || !Number.isInteger(minute)) {
      // The WebView's picker can clear the time: the reminder keeps its own, and the picker opens on it again.
      input.value = this.timeValue();
      return;
    }
    await this.storeTime({ hour, minute });
  }

  private async storeTime(time: ReminderTime): Promise<void> {
    try {
      await this.reminders.setTime(time);
    } catch (error) {
      console.error('The practice reminder could not be saved.', error);
    }
    await this.refreshReminder();
  }

  openNotificationSettings(): void {
    this.reminders.openNotificationSettings();
  }

  private async refreshSummary(): Promise<void> {
    // One reading of the clock for both: with two, a midnight in between would leave the old day on screen for a day.
    const now = new Date();
    clearTimeout(this.midnight);
    this.midnight = setTimeout(() => void this.refreshSummary(), millisUntilNextDay(now));
    try {
      this.summary.set(await this.store.summary(now.getTime()));
    } catch (error) {
      console.error('The practice history could not be read.', error);
    }
  }

  private async refreshReminder(): Promise<void> {
    try {
      const [enabled, time, canShow, is24Hour] = await Promise.all([
        this.reminders.enabled(),
        this.reminders.time(),
        this.reminders.canShow(),
        this.reminders.is24Hour(),
      ]);
      this.reminder.set({ enabled, time, is24Hour, blocked: !canShow });
    } catch (error) {
      console.error('The practice reminder could not be read.', error);
    }
  }
}

/**
 * [time] as the native `formatTime`: `HH:mm` on a 24-hour phone, else `h:mm a`, in [language]. In a browser
 * ([is24Hour] undefined), as the language writes times.
 */
export function formatReminderTime(time: ReminderTime, language: string, is24Hour: boolean | undefined): string {
  const options: Intl.DateTimeFormatOptions = {
    hour: is24Hour === true ? '2-digit' : 'numeric',
    minute: '2-digit',
    timeZone: 'UTC',
  };
  if (is24Hour !== undefined) options.hourCycle = is24Hour ? 'h23' : 'h12';
  return new Intl.DateTimeFormat(language, options).format(Date.UTC(2000, 0, 1, time.hour, time.minute));
}

function pad(value: number): string {
  return String(value).padStart(2, '0');
}

/** The name of [date]'s day, as the native `DayOfWeek.getDisplayName`, in [language]. */
function weekday(date: LocalDate, language: string, width: 'short' | 'long'): string {
  return new Intl.DateTimeFormat(language, { weekday: width, timeZone: 'UTC' }).format(
    Date.UTC(date.year, date.month - 1, date.day),
  );
}
