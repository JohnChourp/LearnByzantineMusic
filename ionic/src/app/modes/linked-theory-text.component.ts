import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';

import { theoryTextPieces } from '../logic/modes/theory-text-segments';
import { findTopicLinks } from '../logic/modes/theory-topic-links';
import { pathForLinkedTopic } from '../logic/modes/theory-topics';

import { TheoryNavigation } from './theory-navigation';

/**
 * Teaching text with its links to the theory pages («πεντάχορδο ή τροχός», «διαπασών»), ported from the native
 * `LinkedTheoryText`, which renders through `TheoryTopicLinks.setLinkedText` (ClickUp 1amndjntq9b). [text] is already
 * translated; a link opens its page with no trail before it, as from the «8 Ήχοι» page.
 */
@Component({
  selector: 'app-linked-theory-text',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <!-- textContent, not interpolation: the template's own whitespace must not reach a pre-line text. -->
    @for (piece of pieces(); track $index) {
      @if (piece.topicKey; as linked) {
        <button
          type="button"
          class="link"
          [attr.data-topic]="linked"
          [textContent]="joined(piece)"
          (click)="open(linked)"
        ></button>
      } @else {
        <span [textContent]="joined(piece)"></span>
      }
    }
  `,
  styles: `
    :host {
      display: block;
      white-space: pre-line;
    }

    /* As the theory pages' links (theory-topic__link): the native ClickableSpan's look. */
    .link {
      display: inline;
      margin: 0;
      padding: 0;
      border: 0;
      background: var(--lbm-primary-container);
      color: var(--lbm-brown);
      font: inherit;
      font-weight: 700;
      line-height: inherit;
      text-align: inherit;
    }
  `,
})
export class LinkedTheoryTextComponent {
  readonly text = input.required<string>();

  private readonly navigation = inject(TheoryNavigation);

  readonly pieces = computed(() => theoryTextPieces(this.text(), findTopicLinks(this.text()), []));

  joined(piece: { runs: readonly { text: string }[] }): string {
    return piece.runs.map((run) => run.text).join('');
  }

  open(topicKey: string): void {
    void this.navigation.openTopic(topicKey, pathForLinkedTopic([], topicKey));
  }
}
