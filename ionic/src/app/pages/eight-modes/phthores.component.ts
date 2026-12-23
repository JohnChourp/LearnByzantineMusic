import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

import { LinkedTheoryTextComponent } from '../../modes/linked-theory-text.component';

/**
 * The φθορές of an ήχος, a line of [text] for each after its sign, ported from the native `PhthoresSection` (ClickUp
 * 1amndjnwyb3, point 14). [text] is already translated.
 *
 * The font's φθορές fill only a small part of their em, so as text they would be specks: each is drawn large, all at one
 * scale, in the box of the em that holds the ink of every one (the native `PHTHORA_BOX`, in thousandths). A screen
 * reader reads the line beside it.
 */
@Component({
  selector: 'app-phthores',
  standalone: true,
  imports: [LinkedTheoryTextComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @for (line of lines(); track $index) {
      <div class="phthora" data-testid="modes-phthora">
        <svg class="phthora__sign" viewBox="90 -740 440 310" aria-hidden="true">
          <text font-size="1000">{{ line.sign }}</text>
        </svg>
        <app-linked-theory-text class="phthora__text" [text]="line.text" />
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
      flex: none;
      width: 2.8em;
      height: calc(2.8em * 310 / 440);
      fill: var(--lbm-brown);
      font-family: 'Noto Sans Byzantine Music', sans-serif;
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

  readonly lines = computed(() => {
    const lines = this.text().split('\n');
    return this.signs().map((sign, i) => ({ sign, text: lines[i] ?? '' }));
  });
}
