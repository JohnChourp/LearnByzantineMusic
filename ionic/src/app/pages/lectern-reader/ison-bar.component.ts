import { ChangeDetectionStrategy, Component, computed, inject, output } from '@angular/core';
import { IonIcon, IonRippleEffect } from '@ionic/angular';
import { TranslocoPipe } from '@jsverse/transloco';

import { LecternIson } from '../../lectern/lectern-ison';
import { heldIson } from '../../logic/modes/ison-drone';
import { modeNameKey } from '../../logic/music/mode-resources';
import { registerMaterialIcons } from '../../theme/material-icons';

/**
 * The ison bar under the page, ported from the reader's `IsonBar` (ClickUp 1amndjntq9e, PR 5): the ison on and off,
 * the ήχος that holds with its φθόγγος, its shift and where it was set, and «Απήχημα». A tap on the ήχος opens the
 * page's setting.
 */
@Component({
  selector: 'app-ison-bar',
  standalone: true,
  imports: [IonIcon, IonRippleEffect, TranslocoPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './ison-bar.component.html',
  styleUrl: './ison-bar.component.scss',
})
export class IsonBarComponent {
  readonly edited = output<void>();

  readonly bar = inject(LecternIson);
  readonly modeName = modeNameKey;

  /** «Ίσον σε Κε · +2 μόρια · από τη σελ. 3»: the parts, as string keys with their values. */
  readonly detail = computed((): { key: string; args?: (string | number)[] }[] => {
    const sounding = this.bar.sounding();
    if (!sounding) return [{ key: 'lectern_set_mode_hint' }];
    const page = this.bar.moved() ? null : this.bar.holding();
    const held = heldIson(sounding)?.phthong.label;
    // The page's own shift, as the 8 Ήχοι slider shows a mode's own; an ison from outside, as it sounds.
    const shift = (page ?? sounding).baseShiftMoria;
    return [
      ...(held ? [{ key: 'lectern_bar_ison', args: [held] }] : []),
      ...(shift !== 0 ? [{ key: 'eight_modes_base_shift_value_template', args: [shift] }] : []),
      ...(page
        ? [
            this.bar.setOnPage()
              ? { key: 'lectern_bar_set_here' }
              : { key: 'lectern_bar_from_page', args: [page.pageIndex + 1] },
          ]
        : []),
    ];
  });

  constructor() {
    registerMaterialIcons();
  }
}
