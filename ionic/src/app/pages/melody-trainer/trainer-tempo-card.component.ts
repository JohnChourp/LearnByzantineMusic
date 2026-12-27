import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { IonRange } from '@ionic/angular';
import { TranslocoPipe } from '@jsverse/transloco';

import { AgogiLineComponent } from '../../lessons/agogi-line.component';
import { MAX_BPM, MIN_BPM, clampBpm } from '../../logic/trainer/melody-sequence';
import { RangeValueTextDirective } from '../eight-modes/range-value-text.directive';

/**
 * «Ταχύτητα», ported from the native `TempoCard` (ClickUp 1amndjntq9c): the tempo in χρόνοι a minute and its slider,
 * from 30 to 240. It only draws [bpm] and says where the slider was moved; the page keeps it with the melody.
 */
@Component({
  selector: 'app-trainer-tempo-card',
  standalone: true,
  imports: [AgogiLineComponent, IonRange, TranslocoPipe, RangeValueTextDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './trainer-tempo-card.component.html',
  styleUrl: './trainer-tempo-card.component.scss',
})
export class TrainerTempoCardComponent {
  readonly bpm = input.required<number>();
  /** False while something sounds: the slider is off then. */
  readonly enabled = input(true);
  /** The tempo moved to, in whole χρόνοι a minute. */
  readonly changed = output<number>();

  readonly minBpm = MIN_BPM;
  readonly maxBpm = MAX_BPM;

  move(value: unknown): void {
    const bpm = clampBpm(Math.round(Number(value)));
    if (Number.isFinite(bpm) && bpm !== this.bpm()) this.changed.emit(bpm);
  }
}
