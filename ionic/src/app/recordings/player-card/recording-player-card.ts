import { Component, ElementRef, effect, inject, input, output, signal } from '@angular/core';
import { IonIcon, IonRange, IonRippleEffect, IonSpinner, ToastController } from '@ionic/angular';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';

import { BASE_SHIFT_MAX_MORIA, BASE_SHIFT_MIN_MORIA } from '../../logic/music/base-shift';
import type { LoopMarkResult } from '../../logic/recordings/loop-region';
import { MAX_SPEED, MIN_SPEED } from '../../logic/recordings/playback-tuning';
import { controlsEnabled, loopOf } from '../../logic/recordings/player-controller';
import { RangeValueTextDirective } from '../../pages/eight-modes/range-value-text.directive';
import { registerMaterialIcons } from '../../theme/material-icons';
import type { RecordingPlayerSession } from '../player-session';

/** m:ss, or h:mm:ss past an hour (the native card's `clock`). */
export function playerClock(ms: number): string {
  const total = Math.floor(Math.max(0, ms) / 1000);
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = String(total % 60).padStart(2, '0');
  return hours > 0 ? `${hours}:${String(minutes).padStart(2, '0')}:${seconds}` : `${minutes}:${seconds}`;
}

/** What a refused loop mark says (`InAppPlayerViewModel.cardActions`); a set mark says nothing. */
export const LOOP_MARK_TOASTS: Partial<Record<LoopMarkResult, string>> = {
  NEEDS_START: 'recordings_player_loop_need_a',
  BEFORE_START: 'recordings_player_loop_b_before_a',
  TOO_SHORT: 'recordings_player_loop_too_short',
};

/**
 * The in-app player's card, ported from the native `RecordingPlayerCard.kt` (ClickUp 1amndjntq9a, PR 4a): play and
 * pause, the position, an A-B loop, speed ½×–1× that keeps the pitch, a shift in μόρια, and «Άνοιγμα σε άλλη
 * εφαρμογή», the only way out when the device cannot play the file. It only shows the page's
 * [RecordingPlayerSession] and forwards taps.
 *
 * The sliders apply when released (`ionChange`), so the player is not retuned at every step of a drag. Each time a
 * recording is opened the card scrolls into view, so a long list cannot hide it.
 */
@Component({
  selector: 'app-recording-player-card',
  templateUrl: 'recording-player-card.html',
  styleUrl: 'recording-player-card.scss',
  imports: [IonIcon, IonRange, IonRippleEffect, IonSpinner, RangeValueTextDirective, TranslocoPipe],
})
export class RecordingPlayerCardComponent {
  readonly session = input.required<RecordingPlayerSession>();
  /** What «Άνοιγμα σε άλλη εφαρμογή» could not do, for a page that has a status line (Recordings, as natively). */
  readonly told = output<string>();

  private readonly transloco = inject(TranslocoService);
  private readonly toasts = inject(ToastController);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  readonly minSpeed = MIN_SPEED;
  readonly maxSpeed = MAX_SPEED;
  readonly speedSteps = SPEED_STEPS;
  readonly minShift = BASE_SHIFT_MIN_MORIA;
  readonly maxShift = BASE_SHIFT_MAX_MORIA;
  readonly clock = playerClock;
  readonly controlsEnabled = controlsEnabled;
  /** Where the user is dragging the position to; the player's own position otherwise. */
  readonly dragPosition = signal<number | null>(null);
  readonly dragSpeed = signal<number | null>(null);
  readonly dragShift = signal<number | null>(null);

  /** The page draws the card for the first recording it opens, so the card's first look is an opening too. */
  private seenOpenCount = 0;

  constructor() {
    registerMaterialIcons();
    effect(() => {
      const count = this.session().state().openCount;
      if (count !== this.seenOpenCount) {
        this.scrollIntoView();
      }
      this.seenOpenCount = count;
    });
  }

  /**
   * Two frames later: Ionic draws the card's buttons and sliders after the card itself, and until they have their
   * height the page may be too short to scroll this far.
   */
  private scrollIntoView(): void {
    requestAnimationFrame(() =>
      requestAnimationFrame(() => this.host.nativeElement.scrollIntoView?.({ behavior: 'smooth', block: 'start' })),
    );
  }

  loopText(): string {
    const state = this.session().state();
    const loop = loopOf(state);
    if (loop !== null)
      return this.text('recordings_player_loop_template', playerClock(loop.startMs), playerClock(loop.endMs));
    if (state.loopStartMs !== null)
      return this.text('recordings_player_loop_start_template', playerClock(state.loopStartMs));
    return this.text('recordings_player_loop_hint');
  }

  speedLabel(speed: number): string {
    return `${new Intl.NumberFormat(this.transloco.getActiveLang(), { maximumFractionDigits: 2 }).format(speed)}×`;
  }

  shiftLabel(shift: number): string {
    return shift > 0 ? `+${shift}` : `${shift}`;
  }

  /**
   * A knob the user holds: `ion-range` sends `ionInput` for every change of its value, the player's own ticks
   * included, so only the input between `ionKnobMoveStart` and the release is a drag.
   */
  private readonly held = new Set<RangeName>();

  onKnobStart(range: RangeName): void {
    this.held.add(range);
  }

  onInput(range: RangeName, event: Event): void {
    if (!this.held.has(range)) return;
    const value = valueOf(event);
    if (range === 'position') this.dragPosition.set(value);
    else if (range === 'speed') this.dragSpeed.set(snapSpeed(value / SPEED_STEPS));
    else this.dragShift.set(Math.round(value));
  }

  /** The release (or a tap or a key): only then does the player change. */
  onChange(range: RangeName, event: Event): void {
    this.held.delete(range);
    const value = valueOf(event);
    if (range === 'position') {
      this.session().seekTo(value);
      this.dragPosition.set(null);
    } else if (range === 'speed') {
      this.session().setSpeed(snapSpeed(value / SPEED_STEPS));
      this.dragSpeed.set(null);
    } else {
      this.session().setShift(Math.round(value));
      this.dragShift.set(null);
    }
  }

  /** A knob let go where it was taken: no `ionChange` follows, and the drag ends here. */
  onKnobEnd(range: RangeName): void {
    this.held.delete(range);
    if (range === 'position') this.dragPosition.set(null);
    else if (range === 'speed') this.dragSpeed.set(null);
    else this.dragShift.set(null);
  }

  async markLoopStart(): Promise<void> {
    await this.sayLoop(await this.session().markLoopStart());
  }

  async markLoopEnd(): Promise<void> {
    await this.sayLoop(await this.session().markLoopEnd());
  }

  async openExternally(): Promise<void> {
    const session = this.session();
    const source = session.openSource;
    if (source === null) return;
    // Nothing plays behind the other app.
    await session.pause();
    if (!(await session.openExternally(source, this.text('recordings_open_recording_with')))) {
      this.told.emit('recordings_open_recording_no_app');
      await this.toast('recordings_open_recording_no_app');
    }
  }

  private async sayLoop(result: LoopMarkResult): Promise<void> {
    const key = LOOP_MARK_TOASTS[result];
    if (key !== undefined) await this.toast(key);
  }

  private text(key: string, ...args: unknown[]): string {
    return this.transloco.translate(key, { args });
  }

  private async toast(key: string): Promise<void> {
    const toast = await this.toasts.create({ message: this.text(key), duration: 2000, position: 'bottom' });
    await toast.present();
  }
}

export type RangeName = 'position' | 'speed' | 'shift';

function valueOf(event: Event): number {
  return Number((event as CustomEvent<{ value: number }>).detail.value);
}

/** The speed's steps in 1×, 0.05× each: its range counts these, so that it steps by whole numbers. */
const SPEED_STEPS = 20;

/** 0.05× steps between ½× and 1×. */
function snapSpeed(value: number): number {
  return Math.min(MAX_SPEED, Math.max(MIN_SPEED, Math.round(value * SPEED_STEPS) / SPEED_STEPS));
}
