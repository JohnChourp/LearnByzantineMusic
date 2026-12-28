import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

/** Where the ink of every φθορά starts in the font, in thousandths of the em, and where that of each ends. */
const INK_LEFT = 103;
const INK_RIGHT: Readonly<Record<string, number>> = {
  '\u{1d0b6}': 314,
  '\u{1d0ba}': 222,
  '\u{1d0bb}': 222,
  '\u{1d0bd}': 283,
  '\u{1d0bf}': 222,
  '\u{1d0c0}': 314,
  '\u{1d0c1}': 282,
  '\u{1d0c2}': 282,
  '\u{1d0c3}': 426,
  '\u{1d0c4}': 302,
  '\u{1d0c5}': 516,
  '\u{1d0c7}': 268,
  '\u{1d0cb}': 276,
};
/** The box around the ink: a little air on each side, and from top to bottom room for the ink of them all. */
const AIR = 10;
const TOP = -740;
const HEIGHT = 310;

/**
 * A φθορά's sign, one line high and as wide as its ink, in the colour of the text beside it, which says what it is: a
 * screen reader skips it.
 *
 * The font's φθορές fill only a small part of their em, so as text they would be specks: each is drawn large, all at one
 * scale (the native `PHTHORA_BOX`). In a box wider than its ink a sign stands at the left.
 */
@Component({
  selector: 'app-phthora-sign',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<svg [attr.viewBox]="box()" preserveAspectRatio="xMinYMid" aria-hidden="true">
    <text font-size="1000">{{ sign() }}</text>
  </svg>`,
  styles: `
    :host {
      display: inline-block;
      flex: none;
      width: calc(1em * var(--sign-width));
      height: 1em;
    }

    svg {
      display: block;
      width: 100%;
      height: 100%;
      fill: currentcolor;
      font-family: 'Noto Sans Byzantine Music', sans-serif;
      font-weight: 400;
    }
  `,
  host: { '[style.--sign-width]': 'width() / HEIGHT' },
})
export class PhthoraSignComponent {
  /** A character of the app's own font. */
  readonly sign = input.required<string>();

  readonly HEIGHT = HEIGHT;
  readonly width = computed(() => INK_RIGHT[this.sign()] - INK_LEFT + 2 * AIR);
  readonly box = computed(() => `${INK_LEFT - AIR} ${TOP} ${this.width()} ${HEIGHT}`);
}
