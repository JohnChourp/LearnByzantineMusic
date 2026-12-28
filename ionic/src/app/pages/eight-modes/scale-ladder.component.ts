import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';

import { signedMoria } from '../../logic/modes/chroai';
import {
  type GenusAccent,
  PILL_HEIGHT_PX,
  boundaries,
  indexForY,
  moriaFromNearestBaseBelow,
  segmentHeights,
} from '../../logic/modes/eight-modes';

import { PhthoraSignComponent } from './phthora-sign.component';

/** What the ladder marks of a χρόα or a φθορά: the intervals it changed, its centre's rungs and sign, and each rung's move. */
export interface LadderChroaMarks {
  readonly changed: ReadonlySet<number>;
  readonly centres: ReadonlySet<number>;
  readonly sign: string;
  /** The χρόα's name, which places its sign (`.lbm-chroa-sign`); null for a φθορά, whose sign has its own drawing. */
  readonly name: string | null;
  /** μόρια each rung moved, up positive; 0 for one it left. */
  readonly moved: readonly number[];
}

/**
 * The interactive ladder of «8 Ήχοι», ported from the native `ModeScaleDiagram` (ClickUp 1amndjntq9b): cells tinted by
 * the γένος whose heights are the μόρια of each interval, dashed lines on the base in every octave, and the φθόγγοι as
 * press-and-hold pills. Pressing, holding or dragging on the pill column reports the φθόγγος under the finger through
 * [active] (the page plays it); lifting, or leaving the column sideways or past an end, reports -1. A screen reader's
 * activation of a pill reports it through [pulse] instead, for a short tone. Everything is top → bottom.
 */
@Component({
  selector: 'app-scale-ladder',
  standalone: true,
  imports: [PhthoraSignComponent, TranslocoPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './scale-ladder.component.html',
  styleUrls: ['./scale-ladder.component.scss', './scale-ladder-chroa.scss'],
  host: { '[class]': "'accent-' + accent()" },
})
export class ScaleLadderComponent {
  readonly labels = input.required<readonly string[]>();
  readonly intervals = input.required<readonly number[]>();
  readonly tonics = input.required<ReadonlySet<number>>();
  readonly accent = input.required<GenusAccent>();
  readonly activeIndex = input(-1);
  /** The marks of a χρόα (ClickUp 1amndjnu38p, 04.2) or a φθορά (1amndjnwyan), all top → bottom: none without one. */
  readonly chroa = input<LadderChroaMarks | null>(null);

  readonly active = output<number>();
  readonly pulse = output<number>();

  readonly pillHeight = PILL_HEIGHT_PX;
  readonly valid = computed(() => this.intervals().length > 0 && this.labels().length === this.intervals().length + 1);
  readonly heights = computed(() => segmentHeights(this.intervals()));
  readonly centres = computed(() => boundaries(this.heights()));
  readonly totalHeight = computed(() => this.centres()[this.centres().length - 1] + PILL_HEIGHT_PX / 2);
  readonly moriaFromBase = computed(() => moriaFromNearestBaseBelow(this.intervals(), this.tonics()));
  readonly cells = computed(() =>
    this.heights().map((height, i) => ({
      top: this.centres()[i] + 1.6,
      height: height - 3.2,
      moria: this.intervals()[i],
    })),
  );
  /** «+8», «−6»: a rung's move; empty for none. */
  readonly deltas = computed(() => (this.chroa()?.moved ?? []).map((moria) => (moria === 0 ? '' : signedMoria(moria))));
  readonly tonicLines = computed(() => this.centres().filter((_, i) => this.tonics().has(i)));

  private pointer: number | null = null;
  private last = -1;

  down(event: PointerEvent): void {
    if (this.pointer !== null) return;
    event.preventDefault();
    this.pointer = event.pointerId;
    (event.currentTarget as Element).setPointerCapture?.(event.pointerId);
    // A fresh press always reports: the page may have silenced the last one (a hidden page) without this knowing.
    this.last = -1;
    this.report(this.resolve(event));
  }

  move(event: PointerEvent): void {
    if (event.pointerId !== this.pointer) return;
    this.report(this.resolve(event));
  }

  up(event: PointerEvent): void {
    if (event.pointerId !== this.pointer) return;
    this.pointer = null;
    this.report(-1);
  }

  /** A click with no pointer behind it (detail 0): a screen reader or the keyboard activated the pill. */
  activate(event: MouseEvent, index: number): void {
    if (event.detail === 0) this.pulse.emit(index);
  }

  private resolve(event: PointerEvent): number {
    const column = (event.currentTarget as HTMLElement).getBoundingClientRect();
    const x = event.clientX - column.left;
    if (x < 0 || x > column.width) return -1;
    return indexForY(event.clientY - column.top, this.centres(), column.height);
  }

  private report(index: number): void {
    if (index === this.last) return;
    this.last = index;
    this.active.emit(index);
  }
}
