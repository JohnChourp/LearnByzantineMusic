import { ChangeDetectionStrategy, Component, type OnDestroy, inject, signal } from '@angular/core';
import { IonIcon, IonRippleEffect } from '@ionic/angular';
import { TranslocoPipe } from '@jsverse/transloco';
import { addIcons } from 'ionicons';
import { play, stop } from 'ionicons/icons';

import { TimeExamplePlayer } from '../../audio/time-example-player';
import { phthongNameKey } from '../../logic/lessons/phthong-scale';
import { signedMoria } from '../../logic/modes/chroai';
import { type System, SYSTEM_SPANS, SYSTEMS_ROWS, systemCues } from '../../logic/modes/systems';
import { PHTHONG_DISPLAY } from '../../logic/music/phthong';

/** px per μόριο of the drawing. */
const PX = 2.5;
const TOP = 28;
const BOTTOM = 12;
const HIGHEST = SYSTEMS_ROWS[SYSTEMS_ROWS.length - 1];
const y = (moria: number): number => TOP + (Math.max(HIGHEST.diapason, HIGHEST.trochos) - moria) * PX;

/**
 * The drawing under the text of «Πεντάχορδο ή τροχός» (ClickUp 1amndjnwybb): the διαπασών and the τροχός side by side,
 * from the low Δι up to Βου΄, a φθόγγος that stands elsewhere in the τροχός joined to its place by a coloured line. Each
 * φθόγγος of the τροχός says as which one it is taken. «Άκου» plays one of the two from the lowest φθόγγος up and marks
 * the one that sounds; one at a time, and nothing plays once the page leaves the screen.
 */
@Component({
  selector: 'app-systems',
  standalone: true,
  imports: [IonIcon, IonRippleEffect, TranslocoPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <h2 class="systems__title">{{ 'systems_title' | transloco }}</h2>
    <p class="systems__text">{{ 'systems_repeated' | transloco }}</p>
    <svg
      class="systems__drawing"
      role="img"
      data-testid="systems-drawing"
      [attr.viewBox]="'0 0 270 ' + height"
      [attr.aria-label]="'systems_description' | transloco"
    >
      @for (column of columns; track column.system) {
        <text class="systems__caption" y="14" text-anchor="middle" [attr.x]="column.x + 22">
          {{ 'systems_' + column.system | transloco }}
        </text>
        <rect
          class="systems__span"
          width="44"
          [attr.x]="column.x"
          [attr.y]="column.top"
          [attr.height]="column.height"
        />
      }
      @for (row of rows; track row.id) {
        <line
          class="systems__link"
          [class.systems__link--moved]="row.moved !== 0"
          x1="86"
          x2="126"
          [attr.y1]="row.diapason"
          [attr.y2]="row.trochos"
        />
        @for (column of columns; track column.system) {
          <line
            class="systems__rung"
            [attr.x1]="column.x"
            [attr.x2]="column.x + 44"
            [attr.y1]="row[column.system]"
            [attr.y2]="row[column.system]"
          />
          @if (sounding(column.system, row.index)) {
            <circle
              class="systems__sounding"
              data-testid="systems-sounding"
              r="6"
              [attr.cx]="column.x + 22"
              [attr.cy]="row[column.system]"
            />
          }
        }
        <text class="systems__label" x="36" text-anchor="end" [attr.y]="row.diapason + 4">
          {{ row.name | transloco }}{{ row.mark }}
        </text>
        <text
          class="systems__label"
          data-testid="systems-trochos-label"
          x="176"
          [class.systems__label--moved]="row.moved !== 0"
          [attr.y]="row.trochos + 4"
        >
          @if (row.takenAs) {
            {{ 'systems_taken_as' | transloco: { args: [(row.name | transloco) + row.mark, row.takenAs | transloco] } }}
          } @else {
            {{ row.name | transloco }}{{ row.mark }}
          }
          @if (row.moved !== 0) {
            {{ signed(row.moved) }}
          }
        </text>
      }
    </svg>
    <p class="systems__text">{{ 'systems_moved' | transloco }}</p>
    <div class="systems__listen">
      @for (column of columns; track column.system) {
        <button
          type="button"
          class="systems__button ion-activatable"
          [attr.data-testid]="'systems-listen-' + column.system"
          [attr.aria-pressed]="now()?.system === column.system"
          (click)="toggle(column.system)"
        >
          <ion-ripple-effect></ion-ripple-effect>
          <ion-icon [name]="now()?.system === column.system ? 'stop' : 'play'" aria-hidden="true"></ion-icon>
          {{ (now()?.system === column.system ? 'time_listen_stop' : 'systems_listen_' + column.system) | transloco }}
        </button>
      }
    </div>
  `,
  styles: `
    :host {
      display: block;
      color: var(--lbm-text-primary);
      font-size: var(--lbm-sp-16, 1rem);
    }

    .systems__title {
      margin: 0 0 8px;
      font-size: var(--lbm-sp-18, 1.125rem);
      font-weight: 700;
    }

    .systems__text {
      margin: 0;
      line-height: calc(1.2em + 3px);
    }

    .systems__drawing {
      display: block;
      width: 100%;
      max-width: 340px;
      margin: 12px auto;
      font-size: 12px;
    }

    .systems__caption {
      fill: var(--lbm-text-secondary);
      font-weight: 700;
    }

    .systems__span {
      fill: var(--lbm-primary-container);
    }

    .systems__rung {
      stroke: var(--lbm-text-secondary);
      stroke-width: 2;
    }

    .systems__link {
      stroke: var(--lbm-outline);
      stroke-dasharray: 3 3;
    }

    .systems__link--moved {
      stroke: var(--lbm-accent-crimson-content);
      stroke-width: 2;
    }

    .systems__label {
      fill: var(--lbm-text-primary);
    }

    .systems__label--moved {
      fill: var(--lbm-accent-crimson-content);
      font-weight: 700;
    }

    .systems__sounding {
      fill: var(--lbm-brown);
    }

    // A grid, so «Σταμάτα», shorter than «Άκου τον τροχό», leaves the pressed button where it is.
    .systems__listen {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(min(100%, 220px), 1fr));
      gap: 8px;
      margin-top: 14px;
    }

    .systems__button {
      display: flex;
      position: relative;
      align-items: center;
      justify-content: center;
      gap: 6px;
      min-height: 48px;
      padding: 10px 16px;
      overflow: hidden;
      border: 0;
      border-radius: 24px;
      background: var(--lbm-primary-container);
      color: var(--lbm-brown);
      font: inherit;
      font-weight: 600;
      text-align: start;
    }

    .systems__button ion-icon {
      flex: none;
      font-size: 22px;
    }
  `,
})
export class SystemsComponent implements OnDestroy {
  private readonly player = inject(TimeExamplePlayer);

  readonly height = y(Math.min(SYSTEMS_ROWS[0].diapason, SYSTEMS_ROWS[0].trochos)) + BOTTOM;
  readonly columns = (['diapason', 'trochos'] as const).map((system, index) => {
    const [low, high] = SYSTEM_SPANS[system].map((row) => y(SYSTEMS_ROWS[row][system]));
    return { system, x: index === 0 ? 42 : 126, top: high, height: low - high };
  });
  readonly rows = SYSTEMS_ROWS.map((row, index) => ({
    index,
    id: row.phthong.label,
    name: phthongNameKey(row.phthong.name),
    /** «΄» or «,», the octave's mark. */
    mark: row.phthong.label.slice(PHTHONG_DISPLAY[row.phthong.name].displayName.length),
    takenAs: row.takenAs && phthongNameKey(row.takenAs),
    moved: row.trochos - row.diapason,
    diapason: y(row.diapason),
    trochos: y(row.trochos),
  }));
  readonly signed = signedMoria;

  /** Which of the two sounds and which of its rows (−1 before the first). */
  readonly now = signal<{ readonly system: System; readonly row: number } | null>(null);

  private readonly visibilityChanged = (): void => {
    if (document.visibilityState === 'hidden') this.stop();
  };

  constructor() {
    addIcons({ play, stop });
    document.addEventListener('visibilitychange', this.visibilityChanged);
  }

  ngOnDestroy(): void {
    document.removeEventListener('visibilitychange', this.visibilityChanged);
    this.stop();
  }

  sounding(system: System, row: number): boolean {
    const now = this.now();
    return now?.system === system && now.row === row;
  }

  toggle(system: System): void {
    if (this.now()?.system === system) {
      this.stop();
      return;
    }
    this.now.set({ system, row: -1 });
    void this.player.play(systemCues(system), {
      onNote: (row) => this.now.set({ system, row }),
      onBeat: () => undefined,
      onFinished: () => this.now.set(null),
    });
  }

  /** The page also calls it when it leaves the screen: it may stay alive under the next one. */
  stop(): void {
    if (this.now() === null) return;
    this.player.stop();
    this.now.set(null);
  }
}
