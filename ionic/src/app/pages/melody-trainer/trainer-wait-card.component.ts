import { ChangeDetectionStrategy, Component, type ElementRef, effect, input, output, viewChild } from '@angular/core';
import { IonIcon, IonRippleEffect, IonToggle } from '@ionic/angular';
import { TranslocoPipe } from '@jsverse/transloco';

import type { TracePoint } from '../../logic/trainer/trainer-helpers';

import type { PracticeText } from './trainer-practice-section.component';

/** The end of a run: its stars, and two sentences that explain them and the next tolerance. */
export interface WaitResult {
  readonly stars: number;
  readonly summary: PracticeText;
  readonly nextLevel: PracticeText;
}

/** «Παραλλαγή με αναμονή» as the card draws it, as the native `WaitModeUi`. */
export interface WaitState {
  readonly running: boolean;
  /** There is a line, and nothing else sounds or listens. */
  readonly startEnabled: boolean;
  /** The φθόγγος the line waits on, as the line shows it; null when not running. */
  readonly targetLabel: string | null;
  /** Where the voice is, in words: how many μόρια higher or lower, «Κράτα…», or silence. */
  readonly guidance: PracticeText | null;
  /** The voice is on the φθόγγος now, within the tolerance. */
  readonly onTarget: boolean;
  /** How much of the hold is done, 0 … 1. */
  readonly holdProgress: number;
  /** The last seconds of the voice, as offsets from the target in μόρια, oldest first. */
  readonly trace: readonly TracePoint[];
  /** The rungs around the target, as offsets from it in μόρια; 0 is the target itself. */
  readonly rungOffsets: readonly number[];
  /** The ± μόρια of this run. */
  readonly toleranceMoria: number;
  /** The same, as the card prints it: «3», «2,5». */
  readonly toleranceLabel: string;
  /** The ison sounds during the exercise; off unless the learner turns it on. */
  readonly isonOn: boolean;
  /** The last run's stars, or null before the first run ends. */
  readonly result: WaitResult | null;
  /** Why it could not start or stopped, when it did; null otherwise. */
  readonly status: string | null;
}

/** How far above and below the target the trace reaches: past a diatonic neighbour, 12 μόρια at most away. */
export const TRACE_RANGE_MORIA = 14;
/** The trace's height, as the native 120 dp. */
const TRACE_HEIGHT = 120;
const STAR_COUNT = 3;

/**
 * «Παραλλαγή με αναμονή», ported from the native `WaitModeCard` (ClickUp 1amndjntq9c): the line waits on each φθόγγος
 * until it is sung and held; meanwhile the card says how many μόρια away the voice is and which way to go, over a
 * scrolling trace of the voice on the ήχος's ladder, and fills a bar while the note is held. It only draws [state] and
 * says what was pressed; the page listens and judges. It never moves on by itself: «Παράλειψη» is the only other way.
 */
@Component({
  selector: 'app-trainer-wait-card',
  standalone: true,
  imports: [IonIcon, IonRippleEffect, IonToggle, TranslocoPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './trainer-wait-card.component.html',
  styleUrl: './trainer-wait-card.component.scss',
})
export class TrainerWaitCardComponent {
  readonly state = input.required<WaitState>();

  readonly start = output<void>();
  readonly stop = output<void>();
  readonly skip = output<void>();
  /** The ison's switch pressed: on or off. */
  readonly ison = output<boolean>();

  private readonly trace = viewChild<ElementRef<HTMLCanvasElement>>('trace');

  constructor() {
    effect(() => {
      const canvas = this.trace()?.nativeElement;
      const state = this.state();
      if (canvas) drawTrace(canvas, state.trace, state.rungOffsets, state.toleranceMoria);
    });
  }

  stars(count: number): string {
    return '★'.repeat(count) + '☆'.repeat(STAR_COUNT - count);
  }

  /** The hold as the whole percentage a screen reader says. */
  percent(progress: number): number {
    return Math.round(progress * 100);
  }
}

/**
 * The native `VoiceTraceView`: the target as a green line inside its tolerance band, the neighbouring rungs as thin
 * lines, the voice as a line that breaks in silence, with a dot at its newest point. Offsets beyond
 * [TRACE_RANGE_MORIA] are drawn at the edge. Drawn on the device's own pixels, as Compose draws, so its strokes are
 * the native ones.
 */
function drawTrace(
  canvas: HTMLCanvasElement,
  points: readonly TracePoint[],
  rungOffsets: readonly number[],
  toleranceMoria: number,
): void {
  const scale = window.devicePixelRatio || 1;
  const width = Math.round(canvas.clientWidth * scale);
  const height = Math.round(TRACE_HEIGHT * scale);
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  if (!context) return;
  const style = getComputedStyle(canvas);
  const color = (token: string): string => style.getPropertyValue(token).trim();
  const middle = height / 2;
  const y = (offset: number): number =>
    middle - (Math.min(TRACE_RANGE_MORIA, Math.max(-TRACE_RANGE_MORIA, offset)) / TRACE_RANGE_MORIA) * middle;
  context.fillStyle = color('--lbm-accent-green-container');
  context.fillRect(0, y(toleranceMoria), width, y(-toleranceMoria) - y(toleranceMoria));
  for (const offset of rungOffsets) {
    const target = offset === 0;
    context.strokeStyle = color(target ? '--lbm-accent-green-content' : '--lbm-outline');
    context.lineWidth = target ? 4 : 2;
    context.beginPath();
    context.moveTo(0, y(offset));
    context.lineTo(width, y(offset));
    context.stroke();
  }
  const voice = color('--lbm-brown');
  context.strokeStyle = voice;
  context.lineWidth = 6;
  context.lineCap = 'round';
  for (let i = 1; i < points.length; i++) {
    const from = points[i - 1].offsetMoria;
    const to = points[i].offsetMoria;
    if (from === null || to === null) continue;
    context.beginPath();
    context.moveTo(points[i - 1].x * width, y(from));
    context.lineTo(points[i].x * width, y(to));
    context.stroke();
  }
  const last = points[points.length - 1]?.offsetMoria;
  if (last !== undefined && last !== null) {
    context.fillStyle = voice;
    context.beginPath();
    context.arc(width - 9, y(last), 9, 0, 2 * Math.PI);
    context.fill();
  }
}
