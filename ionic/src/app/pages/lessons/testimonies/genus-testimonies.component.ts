import { ChangeDetectionStrategy, Component } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';

import { phthongNameKey } from '../../../logic/lessons/phthong-scale';
import { GENUS_TESTIMONIES } from '../../../logic/theory/genus-testimonies';
import drawables from '../../../theme/drawables.json';

import { TestimonySignComponent } from './testimony-sign.component';

/**
 * «Στα άλλα γένη» of the «Μαρτυρίες» page (ClickUp 1amndjnwyc3): the testimonies that the 1881 Committee prints for the
 * chromatic and the enharmonic genus, each over the name of its φθόγγος. The high ones have the name with an accent; what
 * a screen reader says has their position instead, as the fifteen.
 */
@Component({
  selector: 'app-genus-testimonies',
  standalone: true,
  imports: [TranslocoPipe, TestimonySignComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @for (group of groups; track group.key) {
      @let genus = group.name | transloco;
      <h3 class="lbm-title-small signs__mode">{{ genus }}</h3>
      <div class="signs__row" [attr.data-testid]="'genus-' + group.key">
        @for (item of group.row; track $index) {
          @let phthong = nameKey(item.phthong) | transloco;
          @let position = (item.high ? 'testimonies_niti' : 'testimonies_mesi') | transloco;
          <figure class="signs__item" data-testid="genus-testimony">
            <span class="signs__tile">
              @let label = ('cd_testimonial' | transloco: { args: [phthong, position] }) + ' ' + genus + '.';
              @if (item.drawing; as drawing) {
                <app-testimony-sign [drawing]="drawing" [label]="label" />
              } @else {
                <img [src]="src(item.picture!)" [alt]="label" />
              }
            </span>
            <figcaption class="lbm-body-medium signs__caption">{{ phthong }}{{ item.high ? '΄' : '' }}</figcaption>
          </figure>
        }
      </div>
    }
  `,
  styleUrl: './testimony-rows.scss',
})
export class GenusTestimoniesComponent {
  readonly groups = GENUS_TESTIMONIES;
  readonly nameKey = phthongNameKey;

  src(picture: string): string {
    return (drawables as Record<string, { file: string }>)[picture].file;
  }
}
