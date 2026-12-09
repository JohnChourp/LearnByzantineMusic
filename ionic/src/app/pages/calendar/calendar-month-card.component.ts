import { ChangeDetectionStrategy, Component, input, linkedSignal, output } from '@angular/core';
import { IonIcon, IonRippleEffect } from '@ionic/angular';
import { TranslocoPipe } from '@jsverse/transloco';

import type { DayCell } from '../../calendar/calendar-screen';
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

  constructor() {
    registerMaterialIcons();
  }
}
