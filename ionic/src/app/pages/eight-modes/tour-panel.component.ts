import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';

/**
 * The first-run tour's panel, ported from the native `TourPanel` (ClickUp 1amndjntq9b): where it is, what that is,
 * and «Επόμενο» (on the last stop «Τέλος») or «Παράλειψη»; one tap on either ends it there.
 */
@Component({
  selector: 'app-tour-panel',
  standalone: true,
  imports: [TranslocoPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { 'data-testid': 'modes-tour', 'aria-live': 'polite', role: 'region' },
  template: `
    <p class="lbm-label-medium tour__counter">
      {{ 'eight_modes_tour_counter' | transloco: { args: [step() + 1, total()] } }}
    </p>
    <h2 class="lbm-title-medium tour__title">{{ title() | transloco }}</h2>
    <p class="lbm-body-medium tour__text">{{ text() | transloco }}</p>
    <div class="tour__actions">
      <button type="button" class="lbm-label-large tour__skip" data-testid="modes-tour-skip" (click)="skip.emit()">
        {{ 'eight_modes_tour_skip' | transloco }}
      </button>
      <button type="button" class="lbm-label-large tour__next" data-testid="modes-tour-next" (click)="next.emit()">
        {{ (step() === total() - 1 ? 'eight_modes_tour_finish' : 'eight_modes_tour_next') | transloco }}
      </button>
    </div>
  `,
  styleUrl: './tour-panel.component.scss',
})
export class TourPanelComponent {
  readonly step = input.required<number>();
  readonly total = input.required<number>();
  readonly title = input.required<string>();
  readonly text = input.required<string>();
  readonly next = output<void>();
  readonly skip = output<void>();
}
