import { ChangeDetectionStrategy, Component } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';

import { modeNameKey } from '../../../logic/music/mode-resources';
import { OPENING_TESTIMONIES } from '../../../logic/theory/opening-testimonies';
import drawables from '../../../theme/drawables.json';

import { TestimonySignComponent } from './testimony-sign.component';

/**
 * «Στην αρχή του ύμνου» of the «Μαρτυρίες» page (ClickUp 1amndjnwyc3): the eight ήχοι, and under each its opening
 * testimonies, all at one scale. The four that are testimonies of the Μέση are the page's own pictures.
 */
@Component({
  selector: 'app-opening-testimonies',
  standalone: true,
  imports: [TranslocoPipe, TestimonySignComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @for (row of rows; track row.mode.key) {
      @let mode = row.name | transloco;
      <h3 class="lbm-title-small signs__mode">{{ mode }}</h3>
      <div class="signs__row" [attr.data-testid]="'openings-' + row.mode.key">
        @for (opening of row.openings; track $index) {
          <figure class="signs__item" data-testid="opening">
            <span class="signs__tile">
              @if (opening.drawing; as drawing) {
                <app-testimony-sign
                  [drawing]="drawing"
                  [label]="'cd_opening_testimony' | transloco: { args: [mode] }"
                />
              } @else {
                <img [src]="src(opening.picture!)" [alt]="'cd_opening_testimony' | transloco: { args: [mode] }" />
              }
            </span>
            @if (opening.caption; as caption) {
              <figcaption class="lbm-body-medium signs__caption">
                {{ caption.text | transloco: { args: [caption.name ? (caption.name | transloco) : ''] } }}
              </figcaption>
            }
          </figure>
        }
      </div>
    }
  `,
  styleUrl: './testimony-rows.scss',
})
export class OpeningTestimoniesComponent {
  readonly rows = OPENING_TESTIMONIES.map((row) => ({ ...row, name: modeNameKey(row.mode) }));

  src(picture: string): string {
    return (drawables as Record<string, { file: string }>)[picture].file;
  }
}
