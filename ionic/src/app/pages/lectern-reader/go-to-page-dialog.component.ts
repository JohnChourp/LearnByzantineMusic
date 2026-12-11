import { ChangeDetectionStrategy, Component, input, linkedSignal, output } from '@angular/core';
import { IonModal, IonRange, IonRippleEffect } from '@ionic/angular';
import { TranslocoPipe } from '@jsverse/transloco';

import { RangeValueTextDirective } from '../eight-modes/range-value-text.directive';

/**
 * «Μετάβαση σε σελίδα», ported from the reader's `GoToPageDialog` (ClickUp 1amndjntq9e, PR 4): a slider over the PDF's
 * pages, from the one that is open. Nothing turns before «Μετάβαση».
 */
@Component({
  selector: 'app-go-to-page-dialog',
  standalone: true,
  imports: [IonModal, IonRange, IonRippleEffect, TranslocoPipe, RangeValueTextDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './go-to-page-dialog.component.html',
  styleUrl: './go-to-page-dialog.component.scss',
})
export class GoToPageDialogComponent {
  readonly open = input.required<boolean>();
  readonly pageIndex = input.required<number>();
  readonly pageCount = input.required<number>();
  readonly picked = output<number>();
  /** «Άκυρο», or the dialog closed by a press outside it or Back. */
  readonly dismissed = output<void>();

  /** The slider's page, from 1: the page that is open, each time the dialog opens. */
  readonly page = linkedSignal<{ open: boolean; page: number }, number>({
    source: () => ({ open: this.open(), page: this.pageIndex() + 1 }),
    computation: ({ open, page }, previous) => (open || !previous ? page : previous.value),
  });

  move(value: number | { lower: number; upper: number }): void {
    if (typeof value === 'number') this.page.set(value);
  }
}
