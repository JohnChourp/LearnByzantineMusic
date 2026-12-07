import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

import type { Neume } from '../logic/theory/neume';
import { NEUMES } from '../logic/theory/neume';
import type { NeumeAlign, NeumeForm, NeumeGlyph } from '../logic/theory/neume-form';
import drawables from '../theme/drawables.json';

interface PlacedGlyph {
  readonly key: number;
  readonly src: string;
  readonly style: Record<string, string>;
  readonly highlighted: boolean;
}

const PLACEMENT: Readonly<Record<NeumeAlign, { box: Record<string, string>; shift: string }>> = {
  CENTER: { box: { left: '50%', top: '50%' }, shift: 'translate(-50%, -50%)' },
  TOP_CENTER: { box: { left: '50%', top: '0' }, shift: 'translateX(-50%)' },
  TOP_START: { box: { left: '0', top: '0' }, shift: '' },
  TOP_END: { box: { right: '0', top: '0' }, shift: '' },
  BOTTOM_CENTER: { box: { left: '50%', bottom: '0' }, shift: 'translateX(-50%)' },
};

function place(glyph: NeumeGlyph, index: number, highlight: ReadonlySet<Neume>): PlacedGlyph {
  const { box, shift } = PLACEMENT[glyph.align];
  const src = (drawables as Record<string, { file: string }>)[NEUMES[glyph.neume].drawable].file;
  const highlighted = highlight.has(glyph.neume);
  return {
    key: index,
    src,
    highlighted,
    style: {
      ...box,
      width: `${glyph.w}px`,
      height: `${glyph.h}px`,
      transform: `${shift} translate(${glyph.dx}px, ${glyph.dy}px)`.trim(),
      ...(highlighted ? { '-webkit-mask-image': `url(${src})`, 'mask-image': `url(${src})` } : {}),
    },
  };
}

/**
 * A [NeumeForm] drawn as the native `NeumeStack` does (ClickUp 1amndjntq9b): its glyphs layered in a box of the form's
 * height, each at its size, anchor and offset. A glyph whose neume is in [highlight] is tinted crimson
 * (`measureBar`), so a teaching diagram separates the quality sign from the black neumes it changes. [label] describes
 * the whole stack for a screen reader; empty, the stack is decorative.
 */
@Component({
  selector: 'app-neume-stack',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @for (g of glyphs(); track g.key) {
      @if (g.highlighted) {
        <span class="neume-stack__glyph neume-stack__glyph--highlight" [style]="g.style"></span>
      } @else {
        <img class="neume-stack__glyph" alt="" [src]="g.src" [style]="g.style" />
      }
    }
  `,
  host: {
    class: 'neume-stack',
    '[style.height.px]': 'form().frameHeight',
    '[attr.role]': 'label() ? "img" : null',
    '[attr.aria-label]': 'label() || null',
    '[attr.aria-hidden]': 'label() ? null : "true"',
  },
})
export class NeumeStackComponent {
  readonly form = input.required<NeumeForm>();
  readonly label = input('');
  readonly highlight = input<ReadonlySet<Neume>>(new Set());

  readonly glyphs = computed(() => this.form().glyphs.map((g, i) => place(g, i, this.highlight())));
}
