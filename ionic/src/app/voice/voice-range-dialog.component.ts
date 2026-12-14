import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  linkedSignal,
  output,
  signal,
  untracked,
} from '@angular/core';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';

import {
  VOICE_RANGE_INTRO,
  type VoiceRangeTest,
  canFinishVoiceRangeStep,
  finishVoiceRangeStep,
  hearVoiceRange,
  isVoiceRangeListening,
  startVoiceRange,
} from '../logic/voice/voice-range-steps';

/** How often the dialog takes the latest pitch the host heard. */
export const VOICE_SAMPLE_EVERY_MS = 50;

/** What the dialog shows of the host's state. */
interface HostView {
  readonly open: boolean;
  readonly heardHz: number | null;
  readonly micDenied: boolean;
  readonly currentShift: number;
}

/**
 * «Βρες τη φωνή σου», ported from the native `VoiceRangeDialog` (ClickUp 1amndjntq9c): the lowest comfortable note,
 * the highest, and a suggested global shift that is applied only when the singer accepts it.
 *
 * The «8 Ήχοι» page offers it once, the first time it opens; the «Φωνή» card in Settings comes with subtask 11. The
 * microphone stays the host's: this asks for it through [listen] only from «Ξεκίνα» on, reads back [heardHz], and
 * the host releases it when the dialog closes. The steps and the arithmetic are `logic/voice`.
 */
@Component({
  selector: 'app-voice-range-dialog',
  standalone: true,
  imports: [TranslocoPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { 'data-testid': 'voice-dialog' },
  template: `
    <h2 class="lbm-headline-small voice__title" id="voice-dialog-title">{{ 'voice_test_title' | transloco }}</h2>
    @switch (test().step) {
      @case ('INTRO') {
        <p class="lbm-body-medium voice__body">{{ 'voice_test_intro' | transloco }}</p>
        @if (isonWillStop()) {
          <p class="lbm-body-small voice__hint voice__gap" data-testid="voice-ison-will-stop">
            {{ 'voice_test_ison_will_stop' | transloco }}
          </p>
        }
      }
      @case ('RETRY') {
        <p class="lbm-body-medium voice__body">{{ 'voice_test_retry_text' | transloco }}</p>
      }
      @case ('RESULT') {
        @let advice = test().advice!;
        <p class="lbm-body-medium voice__body">
          {{
            'voice_test_result_range'
              | transloco: { args: [round(advice.lowestHz), round(advice.highestHz), oneDecimal(advice.octaves)] }
          }}
        </p>
        <p class="lbm-body-medium voice__body voice__gap">
          {{
            (unchanged() ? 'voice_test_result_same' : 'voice_test_result_shift')
              | transloco: { args: [advice.globalShiftMoria] }
          }}
        </p>
      }
      @default {
        <p class="lbm-body-medium voice__body">
          {{ (test().step === 'LOWEST' ? 'voice_test_lowest' : 'voice_test_highest') | transloco }}
        </p>
        <p class="lbm-body-small voice__hint voice__gap" data-testid="voice-hint">
          @if (shown().micDenied) {
            {{ 'voice_test_mic_denied' | transloco }}
          } @else if (shown().heardHz !== null) {
            {{ 'voice_test_hearing' | transloco: { args: [round(shown().heardHz!)] } }}
          } @else {
            {{ 'voice_test_waiting' | transloco }}
          }
        </p>
      }
    }
    <div class="voice__actions">
      @if (dismissLabel(); as label) {
        <button type="button" class="lbm-label-large voice__action" data-testid="voice-dismiss" (click)="closed.emit()">
          {{ label | transloco }}
        </button>
      }
      <button
        type="button"
        class="lbm-label-large voice__action voice__action--primary"
        data-testid="voice-next"
        [disabled]="!nextEnabled()"
        (click)="next()"
      >
        {{ nextLabel() | transloco }}
      </button>
    </div>
  `,
  styleUrl: './voice-range-dialog.component.scss',
})
export class VoiceRangeDialogComponent {
  private readonly transloco = inject(TranslocoService);

  /** The pitch the host last heard, in Hz, or null when nothing usable is coming in. */
  readonly heardHz = input<number | null>(null);
  /** The host has been refused the microphone. */
  readonly micDenied = input(false);
  /** The global shift in force now, so an unchanged suggestion can say so. */
  readonly currentShift = input.required<number>();
  /**
   * The host still shows the dialog. Once the offer ends (a button, a tap outside, back), the host applies the shift
   * and releases the microphone at once, while the dialog fades out: it stays as it last was, as the native window
   * leaves with its last frame, and stops reading.
   */
  readonly open = input(true);
  /** A background ison plays, and listening will stop it (the native `isonWillStop`, from Settings only). */
  readonly isonWillStop = input(false);
  /** Whether the test wants the microphone: from «Ξεκίνα» until a step stops listening. */
  readonly listen = output<boolean>();
  /** «Εφαρμογή»: the suggested global shift; [closed] follows. */
  readonly apply = output<number>();
  /** Any button that ends the dialog. */
  readonly closed = output<void>();

  readonly test = signal<VoiceRangeTest>(VOICE_RANGE_INTRO);
  /** The host's state as shown: held as it was once [open] turns false. */
  readonly shown = linkedSignal<HostView, HostView>({
    source: () => ({
      open: this.open(),
      heardHz: this.heardHz(),
      micDenied: this.micDenied(),
      currentShift: this.currentShift(),
    }),
    computation: (now, previous) => (now.open || !previous ? now : previous.value),
  });
  private readonly step = computed(() => this.test().step);
  private readonly listening = computed(() => isVoiceRangeListening(this.test()));
  /** The suggestion is the shift already in force: only «Κλείσιμο». */
  readonly unchanged = computed(() => this.test().advice?.globalShiftMoria === this.shown().currentShift);

  /** The dialog's main button, on the right: «Ξεκίνα», «Έτοιμο», «Εφαρμογή»… */
  readonly nextLabel = computed(() => {
    switch (this.step()) {
      case 'INTRO':
        return 'voice_test_start';
      case 'RETRY':
        return 'voice_test_retry';
      case 'RESULT':
        return this.unchanged() ? 'voice_test_close' : 'voice_test_apply';
      default:
        return 'voice_test_done_step';
    }
  });

  /** A step listening ends only once it has heard a held note. */
  readonly nextEnabled = computed(() => !this.listening() || canFinishVoiceRangeStep(this.test()));

  /** The button that closes the dialog, on the left; none beside «Κλείσιμο». */
  readonly dismissLabel = computed(() => {
    switch (this.step()) {
      case 'INTRO':
        return 'voice_test_not_now';
      case 'RESULT':
        return this.unchanged() ? null : 'voice_test_decline';
      default:
        return 'voice_test_cancel';
    }
  });

  constructor() {
    // Untracked: what the host reads while it answers must not run this again.
    effect(() => {
      const listening = this.listening();
      untracked(() => this.listen.emit(listening));
    });
    // Takes whatever the host last heard at a steady rate while a step listens: a held note comes in as the same few
    // values over and over, which a change-driven reader would miss. Each step starts its own run, as natively.
    effect((onCleanup) => {
      this.step();
      if (!this.listening() || !this.open()) return;
      const sample = (): void => this.test.update((test) => hearVoiceRange(test, this.heardHz()));
      untracked(sample);
      const timer = setInterval(sample, VOICE_SAMPLE_EVERY_MS);
      onCleanup(() => clearInterval(timer));
    });
  }

  /** The main button: start or try again, end the step, or take the suggestion and close. Inert while it fades out. */
  next(): void {
    if (!this.open()) return;
    const test = this.test();
    switch (test.step) {
      case 'INTRO':
      case 'RETRY':
        this.test.set(startVoiceRange());
        return;
      case 'RESULT':
        if (test.advice && !this.unchanged()) this.apply.emit(test.advice.globalShiftMoria);
        this.closed.emit();
        return;
      default:
        this.test.set(finishVoiceRangeStep(test));
    }
  }

  /** Kotlin's `roundToInt`, for Hz. */
  round(value: number): number {
    return Math.round(value);
  }

  /** `String.format(Locale.getDefault(), "%.1f", value)`: the app's language sets the decimal mark. */
  oneDecimal(value: number): string {
    return new Intl.NumberFormat(this.transloco.getActiveLang(), {
      minimumFractionDigits: 1,
      maximumFractionDigits: 1,
      useGrouping: false,
    }).format(value);
  }
}
