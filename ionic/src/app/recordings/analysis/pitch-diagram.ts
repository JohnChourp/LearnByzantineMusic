import { Component, DestroyRef, type ElementRef, effect, inject, input, untracked, viewChild } from '@angular/core';

import { MORIA_PER_OCTAVE } from '../../audio/tuning';
import { phthongAt, smoothedMoria, type SungNote } from '../../logic/recordings/analysis/phthong-segmenter';
import type { PitchTrack } from '../../logic/recordings/analysis/pitch-track';

/** As the native `PitchDiagram.kt`: 240 dp high, a 44 dp column of names, 56 dp per second. */
export const DIAGRAM_HEIGHT = 240;
export const LABEL_WIDTH = 44;
export const PX_PER_SECOND = 56;
/** A note's bar: how tall it is, and the least it is long. */
const BAR = 7;
/** From a note's bar to the middle of the line around it, when it is the chosen one. */
const OUTLINE_GAP = 5;

/** The degrees the diagram shows: one below the lowest note sung and one above the highest. */
export function diagramDegrees(notes: readonly SungNote[]): { low: number; high: number } {
  const degrees = notes.map((note) => note.degree);
  return {
    low: (degrees.length ? Math.min(...degrees) : 0) - 1,
    high: (degrees.length ? Math.max(...degrees) : 7) + 1,
  };
}

/** Where [degree] sits in μόρια above the octave-0 Νη. */
export function degreeMoria(degree: number, positions: readonly number[]): number {
  return Math.floor(degree / 7) * MORIA_PER_OCTAVE + positions[((degree % 7) + 7) % 7];
}

/** The first index of [frames] at or after [timeMs]; frames are in time order. */
export function firstFrameAt(frames: readonly { timeMs: number }[], timeMs: number): number {
  let low = 0;
  let high = frames.length;
  while (low < high) {
    const middle = (low + high) >> 1;
    if (frames[middle].timeMs < timeMs) low = middle + 1;
    else high = middle;
  }
  return low;
}

/** What one drawing needs, worked out once per input change: scrolling only redraws. */
interface DiagramScene {
  track: PitchTrack;
  notes: readonly SungNote[];
  positions: readonly number[];
  moria: number[];
  low: number;
  high: number;
  bottom: number;
  top: number;
}

/** The widest the plot's canvas gets before the scroller has a width of its own (it is not laid out yet). */
const UNLAID_WIDTH = 1_024;

/**
 * Pitch over time on the lines of the mode's scale, ported from the native `PitchDiagram.kt` (ClickUp 1amndjntq9a,
 * PR 4b): the φθόγγοι names in a fixed column, then a horizontally scrolling plot of the voiced frames (dots) and
 * the notes recognised (bars, green when in tune by the Trainer's own rule, orange otherwise). Drawn on canvases in
 * the theme's colours, read when it draws, so a theme change shows on the next draw.
 *
 * The plot's canvas is only as wide as what is visible: it stays in place (`sticky`) over a spacer as wide as the
 * whole recording, and draws the window scrolled to. A canvas the recording's full width would pass the browsers'
 * canvas limits after a few minutes and stay blank (review of PR 4b).
 */
@Component({
  selector: 'app-pitch-diagram',
  template: `
    <div #diagram class="diagram" role="img" tabindex="-1" [attr.aria-label]="description()">
      <canvas #labels class="diagram__labels"></canvas>
      <div #scroller class="diagram__scroll" (scroll)="scrolled()">
        <div #spacer class="diagram__spacer"><canvas #plot class="diagram__plot"></canvas></div>
      </div>
    </div>
  `,
  styles: `
    .diagram {
      display: flex;
    }
    .diagram__labels {
      flex: none;
    }
    .diagram__scroll {
      flex: 1;
      min-width: 0;
      overflow-x: auto;
    }
    .diagram__plot {
      position: sticky;
      left: 0;
      display: block;
    }
  `,
})
export class PitchDiagramComponent {
  readonly track = input.required<PitchTrack>();
  readonly notes = input.required<readonly SungNote[]>();
  readonly niHz = input.required<number>();
  readonly positions = input.required<readonly number[]>();
  readonly description = input.required<string>();
  /** The one of [notes] to outline: what the comparison's chosen step was sung as (ClickUp 1amndjnrnee). */
  readonly chosen = input<SungNote | null>(null);

  private readonly diagram = viewChild.required<ElementRef<HTMLElement>>('diagram');
  private readonly labels = viewChild.required<ElementRef<HTMLCanvasElement>>('labels');
  private readonly scroller = viewChild.required<ElementRef<HTMLElement>>('scroller');
  private readonly spacer = viewChild.required<ElementRef<HTMLElement>>('spacer');
  private readonly plot = viewChild.required<ElementRef<HTMLCanvasElement>>('plot');

  private scene: DiagramScene | null = null;
  private frame = 0;

  constructor() {
    effect(() => this.build());
    // Another note chosen is only another line: the scene stays as it was worked out.
    effect(() => {
      this.chosen();
      untracked(() => this.drawPlot());
    });
    const resized = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(() => this.scrolled());
    effect(() => resized?.observe(this.scroller().nativeElement));
    inject(DestroyRef).onDestroy(() => {
      resized?.disconnect();
      cancelAnimationFrame(this.frame);
    });
  }

  /** Redraws the visible window, once per animation frame. */
  scrolled(): void {
    cancelAnimationFrame(this.frame);
    this.frame = requestAnimationFrame(() => this.drawPlot());
  }

  /**
   * Brings [note] with its outline to the middle of the plot, unless the whole of it shows already, or to the left edge
   * when it is longer than the plot: the comparison gives the moment it starts. Then moves the focus here, so that a
   * screen reader says what is outlined. The page itself is the caller's to scroll.
   */
  reveal(note: SungNote): void {
    const scene = this.scene;
    if (scene === null) return;
    const scroller = this.scroller().nativeElement;
    const pxPerMs = this.widthOf(scene) / Math.max(1, scene.track.durationMs);
    // The outline's line is 2 px wide, one of them outside its middle.
    const start = note.startMs * pxPerMs - OUTLINE_GAP - 1;
    const end = Math.max(note.startMs * pxPerMs + BAR, note.endMs * pxPerMs) + OUTLINE_GAP + 1;
    if (start < scroller.scrollLeft || end > scroller.scrollLeft + scroller.clientWidth) {
      scroller.scrollLeft = Math.min((start + end - scroller.clientWidth) / 2, start);
    }
    this.diagram().nativeElement.focus({ preventScroll: true });
  }

  private build(): void {
    const track = this.track();
    const notes = this.notes();
    const positions = this.positions();
    const { low, high } = diagramDegrees(notes);
    const bottom = degreeMoria(low, positions) - 3;
    const top = degreeMoria(high, positions) + 3;
    this.scene = { track, notes, positions, moria: smoothedMoria(track.frames, this.niHz()), low, high, bottom, top };
    this.drawLabels(this.scene);
    untracked(() => this.drawPlot());
  }

  private yOf(scene: DiagramScene, value: number): number {
    return DIAGRAM_HEIGHT * (1 - (value - scene.bottom) / (scene.top - scene.bottom));
  }

  private color(token: string, fallback: string): string {
    return getComputedStyle(this.plot().nativeElement).getPropertyValue(token).trim() || fallback;
  }

  private drawLabels(scene: DiagramScene): void {
    const labels = this.prepare(this.labels().nativeElement, LABEL_WIDTH);
    if (!labels) return;
    labels.font = '11px sans-serif';
    labels.fillStyle = this.color('--lbm-brown', '#6d4c41');
    labels.textBaseline = 'middle';
    for (let degree = scene.low; degree <= scene.high; degree += 1) {
      labels.fillText(phthongAt(degree).label, 0, this.yOf(scene, degreeMoria(degree, scene.positions)));
    }
  }

  /** How wide the whole recording is drawn. */
  private widthOf(scene: DiagramScene): number {
    return Math.max(this.scroller().nativeElement.clientWidth, (scene.track.durationMs / 1000) * PX_PER_SECOND);
  }

  /** The window of the plot from the scroll position, as wide as the scroller; the spacer is the whole width. */
  private drawPlot(): void {
    const scene = this.scene;
    if (scene === null) return;
    const scroller = this.scroller().nativeElement;
    const width = this.widthOf(scene);
    this.spacer().nativeElement.style.width = `${width}px`;
    const visible = Math.max(1, Math.min(scroller.clientWidth || UNLAID_WIDTH, width));
    const left = Math.max(0, Math.min(scroller.scrollLeft, width - visible));
    const plot = this.prepare(this.plot().nativeElement, visible);
    if (!plot) return;
    const { track, notes, positions } = scene;
    const pxPerMs = width / Math.max(1, track.durationMs);
    const fromMs = left / pxPerMs;
    const toMs = (left + visible) / pxPerMs;
    plot.translate(-left, 0);
    // Scale lines; Νη lines a little stronger to mark the octaves.
    plot.strokeStyle = this.color('--lbm-outline', '#c8b8a8');
    for (let degree = scene.low; degree <= scene.high; degree += 1) {
      const y = this.yOf(scene, degreeMoria(degree, positions));
      plot.lineWidth = ((degree % 7) + 7) % 7 === 0 ? 2 : 1;
      plot.beginPath();
      plot.moveTo(left, y);
      plot.lineTo(left + visible, y);
      plot.stroke();
    }
    // One tick per second along the bottom, every 5 past a minute.
    plot.font = '10px sans-serif';
    plot.fillStyle = this.color('--lbm-text-secondary', '#6b5d52');
    plot.textBaseline = 'bottom';
    const step = track.durationMs > 60_000 ? 5 : 1;
    const firstSecond = Math.max(0, Math.floor(fromMs / 1000 / step) * step - step);
    for (let second = firstSecond; second * 1000 <= Math.min(track.durationMs, toMs); second += step) {
      plot.fillText(`${second}s`, second * 1000 * pxPerMs + 2, DIAGRAM_HEIGHT);
    }
    // Voiced frames.
    plot.globalAlpha = 0.45;
    const margin = 2 / pxPerMs;
    for (let index = firstFrameAt(track.frames, fromMs - margin); index < track.frames.length; index += 1) {
      const frame = track.frames[index];
      if (frame.timeMs > toMs + margin) break;
      const value = scene.moria[index];
      if (Number.isNaN(value) || value < scene.bottom || value > scene.top) continue;
      plot.beginPath();
      plot.arc(frame.timeMs * pxPerMs, this.yOf(scene, value), 1.5, 0, 2 * Math.PI);
      plot.fill();
    }
    plot.globalAlpha = 1;
    // Notes.
    const green = this.color('--lbm-accent-green-content', '#2e7d32');
    const orange = this.color('--lbm-accent-orange-content', '#d0301c');
    for (const note of notes) {
      const x = note.startMs * pxPerMs;
      const length = Math.max(BAR, (note.endMs - note.startMs) * pxPerMs);
      if (x > left + visible || x + length < left) continue;
      plot.fillStyle = note.isInTune ? green : orange;
      plot.beginPath();
      plot.roundRect(x, this.yOf(scene, note.moria) - BAR / 2, length, BAR, BAR / 2);
      plot.fill();
    }
    // The chosen note's outline, over every bar and whole at the recording's two ends too.
    const chosen = this.chosen();
    if (chosen === null) return;
    const from = Math.max(1, chosen.startMs * pxPerMs - OUTLINE_GAP);
    const to = Math.min(width - 1, Math.max(chosen.startMs * pxPerMs + BAR, chosen.endMs * pxPerMs) + OUTLINE_GAP);
    const tall = BAR + 2 * OUTLINE_GAP;
    plot.strokeStyle = this.color('--lbm-text-primary', '#2b2118');
    plot.lineWidth = 2;
    plot.beginPath();
    plot.roundRect(from, this.yOf(scene, chosen.moria) - tall / 2, to - from, tall, tall / 2);
    plot.stroke();
  }

  /** Sizes [canvas] to [width] × the diagram's height in CSS pixels, sharp on the device's pixels. */
  private prepare(canvas: HTMLCanvasElement, width: number): CanvasRenderingContext2D | null {
    const scale = window.devicePixelRatio || 1;
    canvas.style.width = `${width}px`;
    canvas.style.height = `${DIAGRAM_HEIGHT}px`;
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(DIAGRAM_HEIGHT * scale);
    const context = canvas.getContext('2d');
    context?.setTransform(scale, 0, 0, scale, 0, 0);
    return context;
  }
}
