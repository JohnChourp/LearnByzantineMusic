import { ChangeDetectionStrategy, Component, input } from '@angular/core';

import type { SignDrawing } from '../../../logic/theory/opening-testimonies';

/** CSS pixels for a thousandth of the em: the widest sign, 890, fits twice in the card of a phone of 360. */
const SCALE = 0.14;

/** A testimony put together from characters of the app's music font (ClickUp 1amndjnwyc3), at the one scale of the page. */
@Component({
  selector: 'app-testimony-sign',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @let box = drawing().box;
    <svg
      role="img"
      [attr.aria-label]="label()"
      [attr.viewBox]="box.join(' ')"
      [attr.width]="box[2] * scale"
      [attr.height]="box[3] * scale"
    >
      @for (piece of drawing().pieces; track $index) {
        @if (piece.path) {
          <path
            fill-rule="evenodd"
            [attr.d]="piece.path"
            [attr.transform]="'translate(' + piece.x + ' ' + piece.y + ') scale(' + piece.size + ')'"
          />
        } @else {
          <text [class.sign__music]="piece.music" [attr.x]="piece.x" [attr.y]="piece.y" [attr.font-size]="piece.size">
            {{ piece.music ?? piece.letters }}
          </text>
        }
      }
    </svg>
  `,
  styles: `
    :host {
      display: contents;
    }

    /* The letters are the phone's own on Android: wider ones go on into the tile's padding, uncut. */
    svg {
      overflow: visible;
      fill: #800000;
    }

    .sign__music {
      font-family: 'Noto Sans Byzantine Music', sans-serif;
    }

    text {
      font-weight: 500;
    }
  `,
})
export class TestimonySignComponent {
  readonly drawing = input.required<SignDrawing>();
  readonly label = input.required<string>();
  readonly scale = SCALE;
}
