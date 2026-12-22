import { NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  type OnDestroy,
  computed,
  inject,
  linkedSignal,
  signal,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { App } from '@capacitor/app';
import { IonContent, IonIcon, IonRippleEffect, NavController } from '@ionic/angular';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';

import { ANASTASIMATARION_ROUTE } from '../../anastasimatarion/anastasimatarion-route';
import { CalendarDataset } from '../../calendar/calendar-dataset';
import { calendarFormats } from '../../calendar/calendar-formats';
import {
  READING_TEXT_ROUTE,
  buildMonthGrid,
  celebrationTypeKey,
  coverageNoticeKey,
  moveMonth,
  pickMonth,
  selectDay,
  selectToday,
} from '../../calendar/calendar-screen';
import { LessonHeroComponent } from '../../lessons/lesson-hero.component';
import { modeKeyOf } from '../../logic/anastasimatarion/week-mode';
import type { CalendarCelebration, CalendarRepository } from '../../logic/calendar/celebrations';
import { resolveTone } from '../../logic/calendar/liturgical-tone';
import { type LocalDate, type YearMonth, formatLocalDate, localDate } from '../../logic/calendar/local-date';
import { millisUntilNextDay } from '../../logic/calendar/next-day';
import type { CalendarSelection } from '../../logic/calendar/opening-selection';
import { modeNameKey } from '../../logic/music/mode-resources';
import { AppTheme, paletteName } from '../../settings/app-theme';
import { registerMaterialIcons } from '../../theme/material-icons';
import { CELEBRATION_TYPES, PALETTES, celebrationColors, toHex } from '../../theme/palette';

import { CalendarMonthCardComponent, type DayCellView } from './calendar-month-card.component';
import { MonthYearPickerComponent } from './month-year-picker.component';

/** A celebration as its card draws it: its kind's name and colours, in the theme in force. */
export interface CelebrationView {
  readonly typeKey: string;
  readonly title: string;
  readonly description: string;
  readonly colours: Readonly<Record<string, string>>;
}

/**
 * «Ημερολόγιο Ήχου Εβδομάδας», ported from the native `WeeklyModeCalendarActivity` and `WeeklyModeCalendarScreen`
 * (ClickUp 1amndjntq9d): the month's grid, the tone of the selected day's week, the day's celebrations and its
 * readings.
 *
 * The grid, the tone and the date are there at once. The εορτολόγιο is read in the background the first time
 * (`CalendarDataset`), and until it comes the two cards that need it show a spinner, as natively. Should it not
 * come, they keep it: the native screen has no message for that either.
 *
 * The page lives as long as it is on the stack, so the selected day is kept without the native saved state. Like
 * the native screen, it takes today's date again at every press, each time it is shown and at midnight; the selected
 * day stays (ClickUp 1amndjnuxw8).
 */
@Component({
  selector: 'app-calendar',
  standalone: true,
  imports: [
    IonContent,
    IonIcon,
    IonRippleEffect,
    NgTemplateOutlet,
    TranslocoPipe,
    LessonHeroComponent,
    CalendarMonthCardComponent,
    MonthYearPickerComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './calendar.page.html',
  styleUrl: './calendar.page.scss',
})
export class CalendarPage implements OnDestroy {
  private readonly dataset = inject(CalendarDataset);
  private readonly nav = inject(NavController);
  private readonly theme = inject(AppTheme);
  private readonly transloco = inject(TranslocoService);
  private readonly language = toSignal(this.transloco.langChanges$, { initialValue: this.transloco.getActiveLang() });
  private readonly formats = computed(() => calendarFormats(this.language()));

  private readonly today = signal(today());
  /** The selected date, always inside the visible month. */
  readonly selection = signal<CalendarSelection>(selectToday(this.today()));
  /** Null until the εορτολόγιο is read. */
  readonly repository = signal<CalendarRepository | null>(null);
  /** The month the picker is open on; null, closed. */
  readonly picker = signal<YearMonth | null>(null);

  readonly legendTypes = CELEBRATION_TYPES.filter((type) => type !== 'normal_day');
  readonly typeKey = celebrationTypeKey;

  readonly monthLabel = computed(() => this.formats().monthYear(this.selection().month));
  readonly monthShortLabel = computed(() => this.formats().monthYearShort(this.selection().month));
  readonly monthNames = computed(() => this.formats().monthNames);
  readonly monthShortNames = computed(() => this.formats().monthShortNames);

  private readonly grid = computed(() => buildMonthGrid(this.selection().month, this.today(), this.repository()));
  readonly monthKey = computed(() => this.grid().monthKey);
  readonly weeks = computed<(DayCellView | null)[][]>(() => {
    const { month } = this.selection();
    const formats = this.formats();
    this.language();
    return this.grid().weeks.map((week) =>
      week.map((cell) => {
        if (cell === null) return null;
        const date = formats.longDate({ ...month, day: cell.day });
        const kind = cell.markerType && this.transloco.translate(celebrationTypeKey(cell.markerType));
        return { ...cell, label: kind ? `${date}, ${kind}` : date };
      }),
    );
  });

  private readonly tone = computed(() => resolveTone(this.selection().date));
  /** The tone card's headline: the tone, or what the period is when it has no tone of the week. */
  readonly toneLabel = computed(() => {
    const tone = this.tone();
    this.language();
    const name = tone.mode ? this.transloco.translate(modeNameKey(tone.mode)) : '';
    switch (tone.kind) {
      case 'WEEKLY':
        return name;
      case 'BRIGHT_WEEK_DAY':
        return this.transloco.translate('weekly_mode_calendar_tone_bright_week', { args: [name] });
      case 'HOLY_WEEK':
        return this.transloco.translate('weekly_mode_calendar_tone_none_holy_week');
      case 'PENTECOST_WEEK':
        return this.transloco.translate('weekly_mode_calendar_tone_none_pentecost_week');
    }
  });
  readonly weekStart = computed(() => this.formats().shortDate(this.tone().weekStart));
  readonly weekEnd = computed(() => this.formats().shortDate(this.tone().weekEnd));
  /** The mode «Αναστάσιμα του ήχου» opens; null in a week with no tone, and then there is no button. */
  readonly anastasimatarionModeKey = computed(() => modeKeyOf(this.tone()));

  readonly selectedDateLabel = computed(() => this.formats().fullDate(this.selection().date));
  private readonly celebrations = computed<CelebrationView[]>(() => {
    const palette = PALETTES[paletteName(this.theme.mode())];
    return (this.repository()?.celebrations(this.selection().date) ?? []).map((celebration) =>
      celebrationView(celebration, celebrationColors(celebration.type, palette)),
    );
  });
  readonly primaryCelebration = computed(() => this.celebrations()[0]);
  readonly extraCelebrations = computed(() => this.celebrations().slice(1));
  /** Closed again for every other day, as the native `remember(selectedDateLabel)`. */
  readonly extrasOpen = linkedSignal({ source: this.selectedDateLabel, computation: () => false });
  readonly coverageNotice = computed(() => {
    const repository = this.repository();
    return repository && coverageNoticeKey(repository, this.selection().month);
  });

  private readonly readings = computed(() => this.repository()?.dayReadings(this.selection().date) ?? null);
  readonly apostleReadings = computed(() => this.readings()?.apostle ?? []);
  readonly gospelReadings = computed(() => this.readings()?.gospel ?? []);
  readonly readingsEmpty = computed(() => {
    const readings = this.readings();
    return readings !== null && readings.apostle.length === 0 && readings.gospel.length === 0;
  });

  private readonly resume = App.addListener('resume', () => this.followDay()).catch(() => null);
  private midnight: ReturnType<typeof setTimeout> | undefined;

  constructor() {
    registerMaterialIcons();
    void this.load();
  }

  /** Ionic's `onResume` of a page: shown, or shown again after back. */
  ionViewWillEnter(): void {
    this.followDay();
  }

  ngOnDestroy(): void {
    clearTimeout(this.midnight);
    void this.resume.then((handle) => handle?.remove());
  }

  previousMonth(): void {
    this.rebuild(moveMonth(this.selection(), -1));
  }

  nextMonth(): void {
    this.rebuild(moveMonth(this.selection(), 1));
  }

  jumpToToday(): void {
    this.rebuild(selectToday(today()));
  }

  selectDay(day: number): void {
    this.rebuild(selectDay(this.selection(), day));
  }

  openPicker(): void {
    this.picker.set(this.selection().month);
  }

  pickMonth(month: YearMonth): void {
    this.picker.set(null);
    this.rebuild(pickMonth(this.selection(), month.year, month.month));
  }

  /** The native `openReadingTextPage`: the reading, on the selected day. */
  openReading(readingId: string): void {
    void this.nav.navigateForward(READING_TEXT_ROUTE, {
      queryParams: { id: readingId, date: formatLocalDate(this.selection().date) },
    });
  }

  /** The native `openAnastasimatarion`: the page on the selected week's mode. */
  openAnastasimatarion(modeKey: string): void {
    void this.nav.navigateForward(ANASTASIMATARION_ROUTE, { queryParams: { mode: modeKey } });
  }

  /** Today's date as it is now, and again at the next midnight. */
  private followDay(): void {
    // One reading of the clock for both: with two, a midnight in between would leave the old day marked for a day.
    const now = new Date();
    this.today.set(today(now));
    clearTimeout(this.midnight);
    this.midnight = setTimeout(() => this.followDay(), millisUntilNextDay(now));
  }

  /** The native `rebuildState`: the new selection, and today's date as it is now. */
  private rebuild(selection: CalendarSelection): void {
    this.today.set(today());
    this.selection.set(selection);
  }

  private async load(): Promise<void> {
    try {
      const repository = await this.dataset.load();
      this.today.set(today());
      this.repository.set(repository);
    } catch (error) {
      console.error('The calendar dataset could not be read.', error);
    }
  }
}

/** `LocalDate.now()`. */
function today(now = new Date()): LocalDate {
  return localDate(now.getFullYear(), now.getMonth() + 1, now.getDate());
}

function celebrationView(
  celebration: CalendarCelebration,
  colours: ReturnType<typeof celebrationColors>,
): CelebrationView {
  return {
    typeKey: celebrationTypeKey(celebration.type),
    title: celebration.title,
    description: celebration.description,
    colours: {
      '--celebration-background': colours.background,
      '--celebration-border': colours.border,
      '--celebration-accent': colours.accent,
      '--celebration-badge': toHex(colours.badgeFill),
    },
  };
}
