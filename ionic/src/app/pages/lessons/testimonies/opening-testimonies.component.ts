import { ChangeDetectionStrategy, Component } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';

import { modeNameKey } from '../../../logic/music/mode-resources';
import { OPENING_TESTIMONIES } from '../../../logic/theory/opening-testimonies';
import drawables from '../../../theme/drawables.json';

/** CSS pixels for a thousandth of the em: the widest sign, 890, fits twice in the card of a phone of 360. */
const SCALE = 0.14;

/**
 * «Στην αρχή του ύμνου» of the «Μαρτυρίες» page (ClickUp 1amndjnwyc3): the eight ήχοι, and under each its opening
 * testimonies, all at one scale. The four that are testimonies of the Μέση are the page's own pictures.
 */
@Component({
  selector: 'app-opening-testimonies',
  standalone: true,
  imports: [TranslocoPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @for (row of rows; track row.mode.key) {
      @let mode = row.name | transloco;
      <h3 class="lbm-title-small openings__mode">{{ mode }}</h3>
      <div class="openings__row" [attr.data-testid]="'openings-' + row.mode.key">
        @for (opening of row.openings; track $index) {
          <figure class="openings__item" data-testid="opening">
            <span class="openings__tile">
              @if (opening.drawing; as drawing) {
                <svg
                  role="img"
                  [attr.aria-label]="'cd_opening_testimony' | transloco: { args: [mode] }"
                  [attr.viewBox]="drawing.box.join(' ')"
                  [attr.width]="drawing.box[2] * scale"
                  [attr.height]="drawing.box[3] * scale"
                >
                  @for (piece of drawing.pieces; track $index) {
                    @if (piece.path) {
                      <path
                        fill-rule="evenodd"
                        [attr.d]="piece.path"
                        [attr.transform]="'translate(' + piece.x + ' ' + piece.y + ') scale(' + piece.size + ')'"
                      />
                    } @else {
                      <text
                        [class.openings__music]="piece.music"
                        [attr.x]="piece.x"
                        [attr.y]="piece.y"
                        [attr.font-size]="piece.size"
                      >
                        {{ piece.music ?? piece.letters }}
                      </text>
                    }
                  }
                </svg>
              } @else {
                <img [src]="src(opening.picture!)" [alt]="'cd_opening_testimony' | transloco: { args: [mode] }" />
              }
            </span>
            @if (opening.caption; as caption) {
              <figcaption class="lbm-body-medium openings__caption">
                {{ caption.text | transloco: { args: [caption.name ? (caption.name | transloco) : ''] } }}
              </figcaption>
            }
          </figure>
        }
      </div>
    }
  `,
  styles: `
    .openings__mode {
      margin: 16px 0 0;
      color: var(--lbm-text-primary);
      font-weight: 700;
    }

    .openings__row {
      display: flex;
      flex-wrap: wrap;
      align-items: flex-start;
      gap: 10px;
      margin-top: 8px;
    }

    .openings__item {
      display: flex;
      flex-direction: column;
      gap: 4px;
      margin: 0;
    }

    /* As the testimonies above: dark red on white, in both themes. */
    .openings__tile {
      box-sizing: border-box;
      display: grid;
      place-items: center;
      align-self: flex-start;
      min-width: 60px;
      height: 74px;
      padding: 8px;
      border: 1px solid var(--lbm-outline);
      border-radius: 12px;
      background: #fff;
      fill: #800000;

      img {
        display: block;
        height: 56px;
      }

      /* The letters are the phone's own on Android: wider ones go on into the tile's padding, uncut. */
      svg {
        overflow: visible;
      }
    }

    .openings__music {
      font-family: 'Noto Sans Byzantine Music', sans-serif;
    }

    text {
      font-weight: 500;
    }

    .openings__caption {
      color: var(--lbm-text-secondary);
    }
  `,
})
export class OpeningTestimoniesComponent {
  readonly rows = OPENING_TESTIMONIES.map((row) => ({ ...row, name: modeNameKey(row.mode) }));
  readonly scale = SCALE;

  src(picture: string): string {
    return (drawables as Record<string, { file: string }>)[picture].file;
  }
}
