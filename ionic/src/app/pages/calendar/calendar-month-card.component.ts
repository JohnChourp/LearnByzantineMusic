import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  DestroyRef,
  ElementRef,
  afterNextRender,
  afterRenderEffect,
  computed,
  inject,
  input,
  linkedSignal,
  output,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { IonIcon, IonRippleEffect } from '@ionic/angular';
import { TranslocoPipe } from '@jsverse/transloco';

import {
  type DayCell,
  fitMonthTitle,
  monthButtonName,
  monthTitleSlot,
  todayTextRoom,
} from '../../calendar/calendar-screen';
import { registerMaterialIcons } from '../../theme/material-icons';

/** A day of the grid with what a screen reader says for it: «28 Ιούνιος 2026, Θρησκευτική εορτή». */
export interface DayCellView extends DayCell {
  readonly label: string;
}

/**
 * The calendar's first card, ported from the native `CalendarCard` of `WeeklyModeCalendarScreen` (ClickUp
 * 1amndjntq9d): the month row (‹, the month that opens the picker, ›, «Σήμερα»), the days of the week and the month's
 * grid. It only draws what the page gives it.
 *
 * A change of month slides the new grid in from the side it lies on, as the native `AnimatedContent`; the dots that
 * arrive with the dataset change the same grid in place.
 */
@Component({
  selector: 'app-calendar-month-card',
  standalone: true,
  imports: [IonIcon, IonRippleEffect, TranslocoPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './calendar-month-card.component.html',
  styleUrl: './calendar-month-card.component.scss',
})
export class CalendarMonthCardComponent {
  readonly monthLabel = input.required<string>();
  /** `LLL yyyy`: «Δεκ 2026», the title when [monthLabel] does not fit (ClickUp 1amndjnte66). */
  readonly monthShortLabel = input.required<string>();
  /** `year × 12 + (month − 1)`. */
  readonly monthKey = input.required<number>();
  readonly weeks = input.required<readonly (readonly (DayCellView | null)[])[]>();
  readonly selectedDay = input.required<number>();

  readonly previous = output<void>();
  readonly next = output<void>();
  readonly today = output<void>();
  readonly daySelected = output<number>();
  readonly pickerOpened = output<void>();

  /** Sunday first, as the native header. */
  readonly weekdays = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'].map(
    (day) => `weekly_mode_calendar_weekday_${day}`,
  );

  /** The side the month's grid slides in from; null for the first one, which is just there. */
  readonly slide = linkedSignal<number, 'forward' | 'back' | null>({
    source: this.monthKey,
    computation: (key, previous) => (previous === undefined ? null : key >= previous.source ? 'forward' : 'back'),
  });

  /**
   * The title the month row has room for, as the native `MonthNavRow` measures it (ClickUp 1amndjnte66): the full
   * month, else the short one, else the short one with an icon-only «Σήμερα», so the year is never cut off at large
   * letters. Kept as a choice, so a new month never shows the last one's title; null until measured, and then the
   * full month shows. The month button is named as shown, then in full (`monthName`).
   */
  private readonly fit = signal<{ readonly short: boolean; readonly compactToday: boolean } | null>(null);
  readonly title = computed(() => (this.fit()?.short ? this.monthShortLabel() : this.monthLabel()));
  readonly compactToday = computed(() => this.fit()?.compactToday ?? false);

  private readonly nav = viewChild.required<ElementRef<HTMLElement>>('nav');
  private readonly month = viewChild.required<ElementRef<HTMLElement>>('month');
  private readonly arrow = viewChild.required<string, ElementRef<HTMLElement>>('arrow', { read: ElementRef });
  private readonly todayButton = viewChild.required<ElementRef<HTMLElement>>('todayButton');
  private readonly todayIcon = viewChild.required<string, ElementRef<HTMLElement>>('todayIcon', { read: ElementRef });
  private readonly fullTitle = viewChild.required<ElementRef<HTMLElement>>('fullTitle');
  private readonly shortTitle = viewChild.required<ElementRef<HTMLElement>>('shortTitle');
  private readonly todayText = viewChild.required<ElementRef<HTMLElement>>('todayText');

  constructor() {
    registerMaterialIcons();
    // A new month is measured before it is drawn.
    afterRenderEffect(() => {
      this.monthLabel();
      this.monthShortLabel();
      untracked(() => this.measure());
    });
    // The room changes with the screen; the texts' widths with the letters' size, the language and the font once it
    // has loaded. A new choice is drawn at once, before this frame is painted, so a resize never shows the title cut
    // for a frame (ClickUp 1amndjnte66). The row, not the month button, is watched: «Σήμερα» turning icon-only
    // resizes the button, which would only call the observer again in the same frame.
    const changes = inject(ChangeDetectorRef);
    const resized =
      typeof ResizeObserver === 'undefined'
        ? null
        : new ResizeObserver(() => {
            if (this.measure()) changes.detectChanges();
          });
    afterNextRender(() => {
      for (const element of [this.nav(), this.fullTitle(), this.shortTitle(), this.todayText()]) {
        resized?.observe(element.nativeElement);
      }
    });
    inject(DestroyRef).onDestroy(() => resized?.disconnect());
  }

  /**
   * What the month button is called: the description, with the short month first when that is what shows (WCAG 2.5.3,
   * ClickUp 1amndjnte66).
   */
  monthName(description: string): string {
    return monthButtonName(description, this.title(), this.monthLabel());
  }

  /** Measures the row and keeps what fits; true when that changed. */
  private measure(): boolean {
    const width = (element: ElementRef<HTMLElement>) => element.nativeElement.getBoundingClientRect().width;
    const px = (value: string) => parseFloat(value) || 0;
    // Not laid out (a page covered by another, or no layout at all in the unit tests): keep what it shows.
    if (width(this.month()) === 0) return false;
    // The month button's own room, less its border, its padding and the arrow.
    const box = getComputedStyle(this.month().nativeElement);
    const slot =
      width(this.month()) -
      px(box.borderLeftWidth) -
      px(box.borderRightWidth) -
      px(box.paddingLeft) -
      px(box.paddingRight) -
      width(this.arrow());
    // The icon-only pill keeps its 48 px, so «Σήμερα»'s text takes back only what it adds beyond them.
    const today = getComputedStyle(this.todayButton().nativeElement);
    const textRoom = todayTextRoom(
      width(this.todayText()),
      px(today.paddingLeft) + px(today.paddingRight) + width(this.todayIcon()),
      px(today.columnGap),
      px(today.minWidth),
    );
    const fit = fitMonthTitle(
      this.monthLabel(),
      this.monthShortLabel(),
      width(this.fullTitle()),
      width(this.shortTitle()),
      monthTitleSlot(slot, this.compactToday(), textRoom),
    );
    const short = fit.title !== this.monthLabel();
    const current = this.fit();
    if (current?.short === short && current.compactToday === fit.compactToday) return false;
    this.fit.set({ short, compactToday: fit.compactToday });
    return true;
  }
}
