import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

import type { ChroaDiagramRow } from '../../logic/modes/chroa-diagram';
import { signedMoria } from '../../logic/modes/chroai';

/** px per μόριο: one octave is 216 px. */
const PX = 3;
/** Over the octave: the captions. Under it: room for a Νη 8 μόρια lower and its name. */
const TOP = 28;
const BOTTOM = 36;

/**
 * One octave of a scale without and with a χρόα (ClickUp 1amndjnu38p, 04.3) or a φθορά (1amndjnwyan, 09.2), side by side:
 * drawn live from the same numbers the ladder uses, ours and not an image from a book. It grows where a φθορά moves Νη
 * further than its own room.
 */
@Component({
  selector: 'app-scale-diagram',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './scale-diagram.component.html',
  styleUrl: './scale-diagram.component.scss',
})
export class ScaleDiagramComponent {
  readonly rows = input.required<readonly ChroaDiagramRow[]>();
  /** The captions of the two sides, and what a screen reader reads, all already translated. */
  readonly before = input.required<string>();
  readonly after = input.required<string>();
  readonly description = input.required<string>();

  private readonly top = computed(() => TOP + Math.max(0, ...this.rows().map((row) => row.after - 72)) * PX);
  readonly height = computed(
    () => this.top() + 72 * PX + Math.max(BOTTOM, 12 - Math.min(...this.rows().map((row) => row.after)) * PX),
  );
  readonly drawn = computed(() =>
    this.rows().map((row) => ({
      ...row,
      yBefore: this.y(row.before),
      yAfter: this.y(row.after),
      delta: row.after - row.before,
    })),
  );

  readonly signed = signedMoria;

  private y(moria: number): number {
    return this.top() + (72 - moria) * PX;
  }
}
