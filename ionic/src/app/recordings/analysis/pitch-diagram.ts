import { Component, type ElementRef, effect, input, viewChild } from '@angular/core';

import { MORIA_PER_OCTAVE } from '../../audio/tuning';
import { phthongAt, smoothedMoria, type SungNote } from '../../logic/recordings/analysis/phthong-segmenter';
import type { PitchTrack } from '../../logic/recordings/analysis/pitch-track';

/** As the native `PitchDiagram.kt`: 240 dp high, a 44 dp column of names, 56 dp per second. */
export const DIAGRAM_HEIGHT = 240;
export const LABEL_WIDTH = 44;
export const PX_PER_SECOND = 56;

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

/**
 * Pitch over time on the lines of the mode's scale, ported from the native `PitchDiagram.kt` (ClickUp 1amndjntq9a,
 * PR 4b): the φθόγγοι names in a fixed column, then a horizontally scrolling plot of the voiced frames (dots) and
 * the notes recognised (bars, green when in tune by the Trainer's own rule, orange otherwise). Drawn on canvases in
 * the theme's colours, read when it draws, so a theme change shows on the next draw.
 */
@Component({
  selector: 'app-pitch-diagram',
  template: `
    <div class="diagram" role="img" [attr.aria-label]="description()">
      <canvas #labels class="diagram__labels"></canvas>
      <div class="diagram__scroll"><canvas #plot></canvas></div>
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
  `,
})
export class PitchDiagramComponent {
  readonly track = input.required<PitchTrack>();
  readonly notes = input.required<readonly SungNote[]>();
  readonly niHz = input.required<number>();
  readonly positions = input.required<readonly number[]>();
  readonly description = input.required<string>();

  private readonly labels = viewChild.required<ElementRef<HTMLCanvasElement>>('labels');
  private readonly plot = viewChild.required<ElementRef<HTMLCanvasElement>>('plot');

  constructor() {
    effect(() => this.draw());
  }

  private draw(): void {
    const track = this.track();
    const notes = this.notes();
    const positions = this.positions();
    const moria = smoothedMoria(track.frames, this.niHz());
    const { low, high } = diagramDegrees(notes);
    const bottom = degreeMoria(low, positions) - 3;
    const top = degreeMoria(high, positions) + 3;
    const yOf = (value: number) => DIAGRAM_HEIGHT * (1 - (value - bottom) / (top - bottom));
    const css = getComputedStyle(this.plot().nativeElement);
    const color = (token: string, fallback: string) => css.getPropertyValue(token).trim() || fallback;
    const brown = color('--lbm-brown', '#6d4c41');
    const outline = color('--lbm-outline', '#c8b8a8');
    const secondary = color('--lbm-text-secondary', '#6b5d52');
    const green = color('--lbm-accent-green-content', '#2e7d32');
    const orange = color('--lbm-accent-orange-content', '#d0301c');

    const labels = this.prepare(this.labels().nativeElement, LABEL_WIDTH);
    if (labels) {
      labels.font = '11px sans-serif';
      labels.fillStyle = brown;
      labels.textBaseline = 'middle';
      for (let degree = low; degree <= high; degree += 1) {
        labels.fillText(phthongAt(degree).label, 0, yOf(degreeMoria(degree, positions)));
      }
    }

    const scroller = this.plot().nativeElement.parentElement;
    const seconds = track.durationMs / 1000;
    const width = Math.max(scroller?.clientWidth ?? 0, seconds * PX_PER_SECOND);
    const plot = this.prepare(this.plot().nativeElement, width);
    if (!plot) return;
    const pxPerMs = width / Math.max(1, track.durationMs);
    // Scale lines; Νη lines a little stronger to mark the octaves.
    plot.strokeStyle = outline;
    for (let degree = low; degree <= high; degree += 1) {
      const y = yOf(degreeMoria(degree, positions));
      plot.lineWidth = ((degree % 7) + 7) % 7 === 0 ? 2 : 1;
      plot.beginPath();
      plot.moveTo(0, y);
      plot.lineTo(width, y);
      plot.stroke();
    }
    // One tick per second along the bottom, every 5 past a minute.
    plot.font = '10px sans-serif';
    plot.fillStyle = secondary;
    plot.textBaseline = 'bottom';
    const step = seconds > 60 ? 5 : 1;
    for (let second = 0; second * 1000 <= track.durationMs; second += step) {
      plot.fillText(`${second}s`, second * 1000 * pxPerMs + 2, DIAGRAM_HEIGHT);
    }
    // Voiced frames.
    plot.globalAlpha = 0.45;
    track.frames.forEach((frame, index) => {
      const value = moria[index];
      if (Number.isNaN(value) || value < bottom || value > top) return;
      plot.beginPath();
      plot.arc(frame.timeMs * pxPerMs, yOf(value), 1.5, 0, 2 * Math.PI);
      plot.fill();
    });
    plot.globalAlpha = 1;
    // Notes.
    const bar = 7;
    for (const note of notes) {
      plot.fillStyle = note.isInTune ? green : orange;
      plot.beginPath();
      plot.roundRect(
        note.startMs * pxPerMs,
        yOf(note.moria) - bar / 2,
        Math.max(bar, (note.endMs - note.startMs) * pxPerMs),
        bar,
        bar / 2,
      );
      plot.fill();
    }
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
