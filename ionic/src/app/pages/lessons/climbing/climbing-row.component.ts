import { ChangeDetectionStrategy, Component, computed, input, signal } from '@angular/core';
import { IonRippleEffect } from '@ionic/angular';
import { TranslocoPipe } from '@jsverse/transloco';

import { NeumeStackComponent } from '../../../lessons/neume-stack.component';
import { revealSchedule } from '../../../logic/motion/fast-out-slow-in';
import { type Composition, climbingTileWidth } from '../../../logic/theory/climbing-compositions';

/**
 * One composition of «Συνθέσεις ανάβασης», and one fall of «Συνεχείς καταβάσεις» on «Κατιόντες», as the native
 * `DecompositionRow` (ClickUp 1amndjntq9b): the written character(s), an animated «=», then the simpler neumes it is read
 * as, sliding in one by one, and the reading below. The reveal runs when it appears, when it is tapped and on its
 * section's «replay». The diagram is hidden from screen readers: the reading says it all.
 */
@Component({
  selector: 'app-climbing-row',
  standalone: true,
  imports: [IonRippleEffect, TranslocoPipe, NeumeStackComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @let c = composition();
    <div
      class="row ion-activatable"
      role="button"
      tabindex="0"
      data-testid="climbing-row"
      [attr.aria-label]="('climbing_replay' | transloco) + '. ' + (c.reading | transloco)"
      (click)="replay()"
      (keydown.enter)="replay()"
      (keydown.space)="$event.preventDefault(); replay()"
    >
      <ion-ripple-effect />
      @for (run of [runs()]; track run) {
        <div class="lesson-scroll-row row__diagram" aria-hidden="true" [style.--equals-ms]="schedule().equalsMs + 'ms'">
          @for (f of c.combined; track $index) {
            @if (!$first) {
              <span class="lbm-headline-small row__dot">·</span>
            }
            <span class="row__tile" [style.width.px]="width(f)"><app-neume-stack [form]="f" /></span>
          }
          <span class="lbm-headline-medium row__equals" data-testid="climbing-equals">{{ 'equal' | transloco }}</span>
          @for (f of c.parts; track $index) {
            @if (!$first) {
              <span class="lbm-headline-small row__dot">·</span>
            }
            <span
              class="row__tile row__part"
              [style.--part-delay.ms]="schedule().parts[$index].delayMs"
              [style.--part-ms.ms]="schedule().parts[$index].durationMs"
              [style.width.px]="width(f)"
            >
              <app-neume-stack [form]="f" />
            </span>
          }
        </div>
      }
      <p class="lbm-body-medium lesson-text" aria-hidden="true">{{ c.reading | transloco }}</p>
    </div>
  `,
  styleUrl: './climbing-row.component.scss',
})
export class ClimbingRowComponent {
  readonly composition = input.required<Composition>();
  /** The section's «replay» count: each change runs the reveal again. */
  readonly sectionReplay = input(0);

  private readonly localReplay = signal(0);

  /** The whole reveal, as the native tween: 260 ms and 170 more for each part, eased as one. */
  readonly schedule = computed(() => {
    const parts = this.composition().parts.length;
    return revealSchedule(260 + parts * 170, parts);
  });
  readonly runs = computed(() => `${this.sectionReplay()}-${this.localReplay()}`);

  readonly width = climbingTileWidth;

  replay(): void {
    this.localReplay.update((n) => n + 1);
  }
}
