import { ChangeDetectionStrategy, Component, computed, input, model, output } from '@angular/core';
import { IonRippleEffect } from '@ionic/angular';
import { TranslocoPipe } from '@jsverse/transloco';

import { signedMoria } from '../../logic/modes/chroai';
import { type GenusAccent, indexForY, moriaFromNearestBaseBelow } from '../../logic/modes/eight-modes';
import {
  KEY_GAP_COLUMN_PX,
  defaultOctave,
  gapLabelTops,
  keyBands,
  keyCentres,
  keyboardHeight,
  keyboardOctaves,
  onKeys,
} from '../../logic/modes/mode-keyboard';

import { PhthoraSignComponent } from './phthora-sign.component';
import type { LadderChroaMarks } from './scale-ladder.component';

/** The octave buttons, top → bottom like the ladder's three octaves. */
const OCTAVE_LABELS = [
  'eight_modes_keyboard_octave_high',
  'eight_modes_keyboard_octave_middle',
  'eight_modes_keyboard_octave_low',
];

/**
 * «Πληκτρολόγιο» (ClickUp 869f4tqcn): the «8 Ήχοι» ladder played as an instrument. It takes the ladder's own inputs
 * and shows one of its octaves as full-width keys spaced by the μόρια of each interval. Pressing, holding or dragging
 * reports the φθόγγος under the finger through [active] as an index of the whole ladder, so the page plays it with the
 * ladder's frequencies, timbre and «Μεταφορά βάσης»; lifting, leaving the keys or changing octave reports -1. One
 * tone at a time, as on the ladder. A screen reader's activation reports through [pulse], for a short tone.
 */
@Component({
  selector: 'app-mode-keyboard',
  standalone: true,
  imports: [IonRippleEffect, PhthoraSignComponent, TranslocoPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './mode-keyboard.component.html',
  styleUrls: ['./mode-keyboard.component.scss', './mode-keyboard-chroa.scss'],
  host: { '[class]': "'accent-' + accent()" },
})
export class ModeKeyboardComponent {
  readonly labels = input.required<readonly string[]>();
  readonly intervals = input.required<readonly number[]>();
  /** The rungs marked as the mode's base, as on the ladder. */
  readonly tonics = input.required<ReadonlySet<number>>();
  /** The rungs where an octave of keys starts and ends ([keyboardOctaves]). */
  readonly octaveEnds = input.required<ReadonlySet<number>>();
  readonly accent = input.required<GenusAccent>();
  readonly activeIndex = input(-1);
  /** The marks of a χρόα (ClickUp 1amndjnu38p) or a φθορά (1amndjnwyan), as on the ladder; none without one. */
  readonly chroa = input<LadderChroaMarks | null>(null);

  readonly active = output<number>();
  readonly pulse = output<number>();

  readonly octaves = computed(() => keyboardOctaves(this.octaveEnds()));
  /**
   * The octave chosen, kept by the page ([(octave)]) so it outlives a switch to the ladder and back; null until one is
   * chosen, which shows the middle one. Never saved.
   */
  readonly chosen = model<number | null>(null, { alias: 'octave' });
  readonly octave = computed(() => {
    const count = this.octaves().length;
    const chosen = this.chosen();
    return chosen !== null && chosen < count ? chosen : defaultOctave(count);
  });
  readonly octaveButtons = computed(() =>
    this.octaves()
      .map((_, i) => OCTAVE_LABELS[i] ?? null)
      .filter((label): label is string => label !== null),
  );
  readonly window = computed(() => this.octaves()[this.octave()] ?? null);
  /** The indices of the whole ladder the keys stand for, top → bottom. */
  readonly indices = computed(() => {
    const window = this.window();
    return window === null ? [] : Array.from({ length: window.to - window.from + 1 }, (_, i) => window.from + i);
  });
  readonly centres = computed(() => {
    const window = this.window();
    return window === null ? [] : keyCentres(this.intervals().slice(window.from, window.to));
  });
  readonly bands = computed(() => keyBands(this.centres()));
  readonly height = computed(() => keyboardHeight(this.centres()));
  /** «+8», «−6» by the ladder's index; empty for a φθόγγος the χρόα left. */
  readonly deltas = computed(() => (this.chroa()?.moved ?? []).map((m) => (m === 0 ? '' : signedMoria(m))));
  readonly gaps = computed(() => {
    const window = this.window();
    if (window === null) return [];
    const moria = this.intervals().slice(window.from, window.to);
    return gapLabelTops(this.centres()).map((top, i) => ({ top, moria: moria[i], index: window.from + i }));
  });
  readonly gapColumn = KEY_GAP_COLUMN_PX;
  readonly moriaFromBase = computed(() => moriaFromNearestBaseBelow(this.intervals(), this.tonics()));

  private pointer: number | null = null;
  private last = -1;

  chooseOctave(index: number): void {
    if (index === this.octave()) return;
    this.chosen.set(index);
    this.pointer = null;
    this.report(-1);
  }

  down(event: PointerEvent): void {
    if (this.pointer !== null) return;
    event.preventDefault();
    this.pointer = event.pointerId;
    (event.currentTarget as Element).setPointerCapture?.(event.pointerId);
    // A fresh press always reports: the page may have silenced the last one (a hidden page) without this knowing.
    this.last = -1;
    this.report(this.resolve(event));
  }

  move(event: PointerEvent): void {
    if (event.pointerId !== this.pointer) return;
    this.report(this.resolve(event));
  }

  up(event: PointerEvent): void {
    if (event.pointerId !== this.pointer) return;
    this.pointer = null;
    this.report(-1);
  }

  /** A click with no pointer behind it (detail 0): a screen reader or the keyboard activated the key. */
  activate(event: MouseEvent, index: number): void {
    if (event.detail === 0) this.pulse.emit(index);
  }

  private resolve(event: PointerEvent): number {
    const keys = (event.currentTarget as HTMLElement).getBoundingClientRect();
    if (!onKeys(event.clientX - keys.left, keys.width)) return -1;
    const local = indexForY(event.clientY - keys.top, this.centres(), keys.height);
    return local < 0 ? -1 : (this.indices()[local] ?? -1);
  }

  private report(index: number): void {
    if (index === this.last) return;
    this.last = index;
    this.active.emit(index);
  }
}
