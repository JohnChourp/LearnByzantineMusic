import { ChangeDetectionStrategy, Component, input, linkedSignal, output } from '@angular/core';
import { IonIcon, IonModal, IonRippleEffect } from '@ionic/angular';
import { TranslocoPipe } from '@jsverse/transloco';

import { MAX_PICKER_YEAR, MIN_PICKER_YEAR } from '../../calendar/calendar-screen';
import type { YearMonth } from '../../logic/calendar/local-date';
import { registerMaterialIcons } from '../../theme/material-icons';

/**
 * «Επιλογή μήνα και έτους», ported from the native `MonthYearPickerDialog` (ClickUp 1amndjntq9d): the year between
 * − and +, from 1900 to 2100, and the twelve months as chips with their short names; a screen reader hears the
 * full name. It opens on the visible month, and nothing changes before «Επιλογή».
 */
@Component({
  selector: 'app-month-year-picker',
  standalone: true,
  imports: [IonIcon, IonModal, IonRippleEffect, TranslocoPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './month-year-picker.component.html',
  styleUrl: './month-year-picker.component.scss',
})
export class MonthYearPickerComponent {
  /** The month the dialog opens on; null, closed. */
  readonly opening = input<YearMonth | null>(null);
  readonly monthNames = input.required<readonly string[]>();
  readonly monthShortNames = input.required<readonly string[]>();
  /** «Επιλογή». */
  readonly picked = output<YearMonth>();
  /** «Ακύρωση», or the dialog closed by a press outside it or Back. */
  readonly dismissed = output<void>();

  readonly minYear = MIN_PICKER_YEAR;
  readonly maxYear = MAX_PICKER_YEAR;

  /**
   * The opening still drawn while the dialog closes, so it does not empty first. A copy, new at every opening: the
   * dialog starts again from the visible month even when that month is the one it opened on before.
   */
  private readonly shown = linkedSignal<YearMonth | null, YearMonth | null>({
    source: this.opening,
    computation: (opening, previous) => (opening ? { ...opening } : (previous?.value ?? null)),
  });

  /** What is picked: the visible month each time the dialog opens, as the native `remember`. */
  readonly year = linkedSignal(() =>
    Math.min(Math.max(this.shown()?.year ?? MIN_PICKER_YEAR, MIN_PICKER_YEAR), MAX_PICKER_YEAR),
  );
  readonly month = linkedSignal(() => this.shown()?.month ?? 1);

  constructor() {
    registerMaterialIcons();
  }
}
