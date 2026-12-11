import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { IonIcon, IonModal, IonRange, IonRippleEffect } from '@ionic/angular';
import { TranslocoPipe } from '@jsverse/transloco';

import { LecternIson } from '../../lectern/lectern-ison';
import { EIGHT_MODES } from '../../logic/modes/eight-modes';
import { heldIson, isonChoices } from '../../logic/modes/ison-drone';
import { modeLadder } from '../../logic/modes/scales';
import { BASE_SHIFT_DEFAULT_MORIA, BASE_SHIFT_MAX_MORIA, BASE_SHIFT_MIN_MORIA } from '../../logic/music/base-shift';
import { MODES, type Mode } from '../../logic/music/mode';
import { registerMaterialIcons } from '../../theme/material-icons';
import { IsonSelectorComponent, type IsonState } from '../eight-modes/ison-selector.component';
import { RangeValueTextDirective } from '../eight-modes/range-value-text.directive';

/**
 * «Ήχος από τη σελίδα …», ported from the reader's `PageSettingDialog` (ClickUp 1amndjntq9e, PR 5): the ήχος, its
 * «Μεταφορά βάσης» and «Ίσον σε…», from the open page on. Every change sounds and is stored at once.
 */
@Component({
  selector: 'app-page-setting-dialog',
  standalone: true,
  imports: [
    IonIcon,
    IonModal,
    IonRange,
    IonRippleEffect,
    IsonSelectorComponent,
    RangeValueTextDirective,
    TranslocoPipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './page-setting-dialog.component.html',
  styleUrl: './page-setting-dialog.component.scss',
})
export class PageSettingDialogComponent {
  readonly open = input.required<boolean>();
  readonly pageIndex = input.required<number>();
  readonly dismissed = output<void>();

  readonly bar = inject(LecternIson);
  /** In the order of the cycle, as a chanter reads the ήχος off the book. */
  readonly modes = MODES.map((mode) => ({
    mode,
    name: EIGHT_MODES.find((row) => row.mode === mode)!.selectorName,
  }));
  readonly minShift = BASE_SHIFT_MIN_MORIA;
  readonly maxShift = BASE_SHIFT_MAX_MORIA;
  readonly defaultShift = BASE_SHIFT_DEFAULT_MORIA;

  readonly ison = computed((): IsonState | null => {
    const ison = this.bar.pageIson();
    const choices = ison && isonChoices(ison.mode, modeLadder(ison.mode, ison.baseShiftMoria));
    const held = ison && heldIson(ison);
    return choices && held ? { choices, held, onBase: held.phthong.equals(choices.base) } : null;
  });

  constructor() {
    registerMaterialIcons();
  }

  choose(mode: Mode): void {
    if (this.bar.holding()?.mode !== mode) this.bar.chooseMode(mode);
  }

  moveShift(value: number | { lower: number; upper: number }): void {
    if (typeof value === 'number' && value !== this.bar.holding()?.baseShiftMoria) this.bar.chooseShift(value);
  }
}
