import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

import { LinkedTheoryTextComponent } from '../../modes/linked-theory-text.component';

import { PhthoraSignComponent } from './phthora-sign.component';

/**
 * The φθορές of an ήχος, a line of [text] for each after its sign, ported from the native `PhthoresSection` (ClickUp
 * 1amndjnwyb3, point 14); and all of them, on the page «Φθορές» and the sheet of its card (1amndjnwyan). [text] is already
 * translated.
 */
@Component({
  selector: 'app-phthores',
  standalone: true,
  imports: [LinkedTheoryTextComponent, PhthoraSignComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @for (line of lines(); track $index) {
      <div class="phthora" data-testid="modes-phthora">
        <app-phthora-sign class="phthora__sign" [sign]="line.sign" />
        @if (linked()) {
          <app-linked-theory-text class="phthora__text" [text]="line.text" />
        } @else {
          <span class="phthora__text">{{ line.text }}</span>
        }
      </div>
    }
  `,
  styles: `
    .phthora {
      display: flex;
      gap: 8px;
      margin-top: 4px;
    }

    .phthora__sign {
      width: 2.8em;
      height: calc(2.8em * 310 / 440);
      color: var(--lbm-brown);
    }

    /* Down to the middle of the sign, which is taller than a line of text. */
    .phthora__text {
      flex: 1;
      min-width: 0;
      padding-top: 0.33em;
    }
  `,
})
export class PhthoresComponent {
  readonly text = input.required<string>();
  /** The sign of each line. */
  readonly signs = input.required<readonly string[]>();
  /** Its words open the other pages of theory; not over a sheet, which would stay open on the next page. */
  readonly linked = input(true);

  readonly lines = computed(() => {
    const lines = this.text().split('\n');
    return this.signs().map((sign, i) => ({ sign, text: lines[i] ?? '' }));
  });
}
