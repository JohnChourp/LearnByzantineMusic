import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import { IonIcon, IonPopover, IonRange, IonRippleEffect } from '@ionic/angular';
import { TranslocoPipe } from '@jsverse/transloco';

import { CHROAI, type ChroaName, chroaFits } from '../../logic/modes/chroai';
import { EIGHT_MODES, eightModeName } from '../../logic/modes/eight-modes';
import { scaleOf } from '../../logic/modes/scales';
import { BASE_SHIFT_MAX_MORIA, BASE_SHIFT_MIN_MORIA, clampBaseShift } from '../../logic/music/base-shift';
import type { Mode } from '../../logic/music/mode';
import type { TrainerScale } from '../../logic/trainer/trainer-scale';
import { placeDropdownMenu } from '../../theme/dropdown-menu';
import { RangeValueTextDirective } from '../eight-modes/range-value-text.directive';

/** An option of the picker: «Διατονικός» (no mode), then the eight ήχοι, as the native `ScalePicker`. */
interface ScaleOption {
  readonly mode: Mode | null;
  readonly name: string;
  readonly detail: string;
}

const SCALE_OPTIONS: readonly ScaleOption[] = [
  { mode: null, name: 'melody_trainer_scale_default', detail: 'melody_trainer_scale_default_detail' },
  ...EIGHT_MODES.map((row) => ({ mode: row.mode, name: eightModeName(row), detail: row.selectorGenus })),
];

/**
 * «Ήχος και βάση», ported from the native `TrainerScaleCard` (ClickUp 1amndjntq9c): the scale the Trainer plays and
 * listens on. «Διατονικός», the default, has no shift; a ήχος shows its «Μεταφορά βάσης», which is the one the
 * «8 Ήχοι» page keeps for it, and the χρόα of the whole melody (ClickUp 1amndjnu39n). It only draws [scale] and says
 * what was picked or moved: the page keeps them.
 */
@Component({
  selector: 'app-trainer-scale-card',
  standalone: true,
  imports: [IonIcon, IonPopover, IonRange, IonRippleEffect, TranslocoPipe, RangeValueTextDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './trainer-scale-card.component.html',
  styleUrl: './trainer-scale-card.component.scss',
})
export class TrainerScaleCardComponent {
  readonly scale = input.required<TrainerScale>();
  /** False while something sounds: nothing in the card changes then, and it keeps its look, as natively. */
  readonly enabled = input(true);
  /** A ήχος, or null for «Διατονικός». */
  readonly picked = output<Mode | null>();
  /** The «Μεταφορά βάσης» moved to, in μόρια. */
  readonly shifted = output<number>();
  /** A χρόα for the whole melody, or null for «Καμία». */
  readonly chroaPicked = output<ChroaName | null>();

  readonly options = SCALE_OPTIONS;
  readonly minShift = BASE_SHIFT_MIN_MORIA;
  readonly maxShift = BASE_SHIFT_MAX_MORIA;
  readonly pickerOpen = signal(false);
  pickerEvent?: Event;

  readonly option = computed(() =>
    SCALE_OPTIONS.find((option) => (option.mode?.key ?? null) === (this.scale().mode?.key ?? null))!,
  );

  /** The three χρόες, each with whether it fits the ήχος: Σπάθη does not fit Πλ. Β΄, and is shown disabled. */
  readonly chroaOptions = computed(() => {
    const mode = this.scale().mode;
    return mode === null ? [] : CHROAI.map((chroa) => ({ chroa, fits: chroaFits(scaleOf(mode), chroa) }));
  });

  openPicker(event: Event): void {
    this.pickerEvent = event;
    this.pickerOpen.set(true);
  }

  /** The menu, under its [field] (`placeDropdownMenu`). */
  placeMenu(event: Event, field: HTMLElement): void {
    placeDropdownMenu(event.target as HTMLElement, field);
  }

  pick(mode: Mode | null): void {
    this.pickerOpen.set(false);
    this.picked.emit(mode);
  }

  pickChroa(chroa: ChroaName | null): void {
    if (chroa !== this.scale().chroa) this.chroaPicked.emit(chroa);
  }

  move(value: unknown): void {
    const moria = clampBaseShift(Math.round(Number(value)));
    if (Number.isFinite(moria) && moria !== this.scale().baseShiftMoria) this.shifted.emit(moria);
  }
}
