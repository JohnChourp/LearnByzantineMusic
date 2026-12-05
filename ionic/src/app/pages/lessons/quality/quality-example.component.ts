import { ChangeDetectionStrategy, Component, computed, input, signal } from '@angular/core';
import { IonIcon, IonRippleEffect } from '@ionic/angular';
import { TranslocoPipe } from '@jsverse/transloco';
import { addIcons } from 'ionicons';
import { checkmarkCircle, warningOutline } from 'ionicons/icons';

import { NeumeStackComponent } from '../../../lessons/neume-stack.component';
import { revealSchedule } from '../../../logic/motion/fast-out-slow-in';
import type { Neume } from '../../../logic/theory/neume';
import type { NeumeForm } from '../../../logic/theory/neume-form';
import { type QualityExample, neumeTileSize } from '../../../logic/theory/quality-signs';

interface Tile {
  readonly form: NeumeForm;
  readonly width: number;
  readonly height: number;
}

function tiles(forms: readonly NeumeForm[]): Tile[] {
  return forms.map((form) => ({ form, ...neumeTileSize(form) }));
}

/**
 * One worked example of «Ποιότητος», as the native `ExampleRow` (ClickUp 1amndjntq9b): a «do» or «watch out» pill, the
 * written character(s), an animated «=» and the simpler neumes it is read as, then the reading. The reveal runs when it
 * appears, when it is tapped, and on its card's «replay». The diagram is hidden from screen readers: the reading says
 * it all.
 */
@Component({
  selector: 'app-quality-example',
  standalone: true,
  imports: [IonIcon, IonRippleEffect, TranslocoPipe, NeumeStackComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @let ex = example();
    <div
      class="example"
      [class.example--replayable]="hasParts()"
      [class.ion-activatable]="hasParts()"
      [attr.role]="hasParts() ? 'button' : null"
      [attr.tabindex]="hasParts() ? 0 : null"
      [attr.aria-label]="hasParts() ? ('quality_replay' | transloco) + '. ' + (ex.reading | transloco) : null"
      (click)="replay()"
      (keydown.enter)="replay()"
      (keydown.space)="$event.preventDefault(); replay()"
    >
      @if (hasParts()) {
        <ion-ripple-effect />
      }
      @if (ex.tone !== 'NEUTRAL') {
        <span class="lbm-label-medium tone" [class.tone--do]="ex.tone === 'DO'" data-testid="quality-tone">
          <ion-icon [name]="ex.tone === 'DO' ? 'checkmark-circle' : 'warning-outline'" aria-hidden="true"></ion-icon>
          {{ (ex.tone === 'DO' ? 'quality_do_label' : 'quality_dont_label') | transloco }}
        </span>
      }
      @for (run of [runs()]; track run) {
        <div
          class="lesson-scroll-row example__diagram"
          aria-hidden="true"
          [style.--equals-ms]="schedule().equalsMs + 'ms'"
        >
          @for (tile of combined(); track $index) {
            @if (!$first) {
              <span class="lbm-headline-small example__dot">·</span>
            }
            <span class="example__tile" [style.width.px]="tile.width" [style.height.px]="tile.height">
              <app-neume-stack [form]="tile.form" [highlight]="highlight()" />
            </span>
          }
          @if (hasParts()) {
            <span class="lbm-headline-medium example__equals" data-testid="quality-equals">{{
              'equal' | transloco
            }}</span>
            @for (tile of parts(); track $index) {
              @if (!$first) {
                <span class="lbm-headline-small example__dot">·</span>
              }
              <span
                class="example__tile example__part"
                [style.--part-delay.ms]="schedule().parts[$index].delayMs"
                [style.--part-ms.ms]="schedule().parts[$index].durationMs"
                [style.width.px]="tile.width"
                [style.height.px]="tile.height"
              >
                <app-neume-stack [form]="tile.form" [highlight]="highlight()" />
              </span>
            }
          }
        </div>
      }
      <p class="lbm-body-medium lesson-text example__reading" [attr.aria-hidden]="hasParts() ? 'true' : null">
        {{ ex.reading | transloco }}
      </p>
    </div>
  `,
  styleUrl: './quality-example.component.scss',
})
export class QualityExampleComponent {
  readonly example = input.required<QualityExample>();
  readonly highlight = input.required<ReadonlySet<Neume>>();
  /** The card's «replay» count: each change runs the reveal again. */
  readonly sectionReplay = input(0);

  private readonly localReplay = signal(0);

  readonly combined = computed(() => tiles(this.example().combined));
  readonly parts = computed(() => tiles(this.example().parts));
  readonly hasParts = computed(() => this.example().parts.length > 0);
  /** The whole reveal, as the native tween: 240 ms and 170 more for each part, eased as one. */
  readonly schedule = computed(() => {
    const parts = this.example().parts.length;
    return revealSchedule(240 + parts * 170, parts);
  });
  readonly runs = computed(() => `${this.sectionReplay()}-${this.localReplay()}`);

  constructor() {
    addIcons({ checkmarkCircle, warningOutline });
  }

  replay(): void {
    if (this.hasParts()) this.localReplay.update((n) => n + 1);
  }
}
