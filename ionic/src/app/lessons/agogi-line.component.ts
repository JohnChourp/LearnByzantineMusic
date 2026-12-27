import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';

import { agogesAt } from '../logic/music/agogi';

/**
 * «Αγωγή: μέση» under a tempo (ClickUp 1amndjnwycd): the name that the 1881 Committee gives to it (§ 10, p. 34). At a
 * number that two αγωγές share both are named, and under the slowest one the line says so. Native has none.
 */
@Component({
  selector: 'app-agogi-line',
  standalone: true,
  imports: [TranslocoPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @let at = agoges();
    @let name =
      at.length === 0
        ? ('agogi_below' | transloco)
        : at.length === 1
          ? (at[0].name | transloco)
          : ('agogi_either' | transloco: { args: [at[0].name | transloco, at[1].name | transloco] });
    <p class="lbm-body-small line" data-testid="agogi-line">{{ 'agogi_label' | transloco: { args: [name] } }}</p>
  `,
  styles: `
    :host {
      display: block;
    }

    .line {
      margin: 0;
      color: var(--lbm-text-secondary);
    }
  `,
})
export class AgogiLineComponent {
  /** The tempo, in χρόνοι a minute. */
  readonly bpm = input.required<number>();

  readonly agoges = computed(() => agogesAt(this.bpm()));
}
