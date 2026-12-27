import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';

import { ACCIDENTALS, LASTING_DIESIS, LASTING_YFESIS } from '../../logic/modes/accidentals';

/**
 * The signs under the text of «Υφέσεις και διέσεις» (ClickUp 1amndjnwyba): the five sizes in a table, then the two that
 * hold until they are resolved, each beside its line. The font's accidentals fill only a small part of their em, so each
 * is drawn large from the box that holds its ink, as the φθορές are.
 */
@Component({
  selector: 'app-accidentals',
  standalone: true,
  imports: [NgTemplateOutlet, TranslocoPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <h2 class="accidentals__title">{{ 'yfeseis_dieseis_signs_title' | transloco }}</h2>
    <table
      class="accidentals__table"
      [attr.aria-label]="'yfeseis_dieseis_signs_title' | transloco"
      data-testid="accidentals-table"
    >
      <thead>
        <tr>
          <th scope="col">{{ 'yfeseis_dieseis_size' | transloco }}</th>
          <th scope="col">{{ 'yfeseis_dieseis_yfesis' | transloco }}</th>
          <th scope="col">{{ 'yfeseis_dieseis_diesis' | transloco }}</th>
        </tr>
      </thead>
      <tbody>
        @for (size of sizes; track size.moria) {
          <tr>
            <th scope="row">{{ 'yfeseis_dieseis_moria' | transloco: { args: [size.moria] } }}</th>
            <td>
              <ng-container
                *ngTemplateOutlet="
                  sign;
                  context: {
                    $implicit: size.yfesis,
                    label: 'yfeseis_dieseis_yfesis_sign' | transloco: { args: [size.moria] },
                  }
                "
              />
            </td>
            <td>
              <ng-container
                *ngTemplateOutlet="
                  sign;
                  context: {
                    $implicit: size.diesis,
                    label: 'yfeseis_dieseis_diesis_sign' | transloco: { args: [size.moria] },
                  }
                "
              />
            </td>
          </tr>
        }
      </tbody>
    </table>

    <h2 class="accidentals__title">{{ 'yfeseis_dieseis_lasting_title' | transloco }}</h2>
    @for (lasting of lastingSigns; track lasting.text) {
      <div class="accidentals__lasting" data-testid="accidentals-lasting">
        <ng-container *ngTemplateOutlet="sign; context: { $implicit: lasting.sign, label: null }" />
        <span>{{ lasting.text | transloco }}</span>
      </div>
    }

    <!-- With no label the sign is unread: the line beside it says what it does. -->
    <ng-template #sign let-drawn let-label="label">
      <svg
        class="accidentals__sign"
        [attr.viewBox]="drawn.box"
        [attr.role]="label ? 'img' : null"
        [attr.aria-label]="label"
        [attr.aria-hidden]="label ? null : 'true'"
      >
        <text font-size="1000">{{ drawn.char }}</text>
        @if (drawn.extra) {
          <path [attr.d]="drawn.extra" />
        }
      </svg>
    </ng-template>
  `,
  styles: `
    :host {
      display: block;
      color: var(--lbm-text-primary);
      font-size: var(--lbm-sp-16, 1rem);
    }

    .accidentals__title {
      margin: 0 0 8px;
      font-size: var(--lbm-sp-18, 1.125rem);
      font-weight: 700;
    }

    .accidentals__table {
      width: 100%;
      margin-bottom: 20px;
      border-collapse: collapse;
      text-align: center;
    }

    .accidentals__table th {
      padding: 6px 4px;
    }

    .accidentals__table th[scope='row'] {
      font-weight: 400;
    }

    .accidentals__table td {
      padding: 4px;
    }

    .accidentals__table tbody tr {
      border-top: 1px solid color-mix(in srgb, var(--lbm-text-secondary) 40%, transparent);
    }

    .accidentals__sign {
      display: inline-block;
      flex: none;
      width: 3.2em;
      height: calc(3.2em * 215 / 260);
      vertical-align: middle;
      fill: var(--lbm-brown);
      font-family: 'Noto Sans Byzantine Music', sans-serif;
    }

    .accidentals__lasting {
      display: flex;
      align-items: center;
      gap: 12px;
      margin-top: 4px;
    }
  `,
})
export class AccidentalsComponent {
  readonly sizes = ACCIDENTALS;
  readonly lastingSigns = [
    { sign: LASTING_YFESIS, text: 'yfeseis_dieseis_lasting_yfesis' },
    { sign: LASTING_DIESIS, text: 'yfeseis_dieseis_lasting_diesis' },
  ];
}
