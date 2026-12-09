import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { IonIcon, IonToggle } from '@ionic/angular';
import { TranslocoPipe } from '@jsverse/transloco';

/** The three ways to practise with the voice, as the native Modes 2 and 3: the φθόγγος, the time, or both. */
export type PracticeMode = 'voice' | 'rhythm' | 'combo';

/** A sentence still to translate: its key and what fills it. */
export interface PracticeText {
  readonly key: string;
  readonly args: readonly (string | number)[];
}

/** One mode's card, as the native `PracticeModeUi`. */
export interface PracticeCard {
  readonly mode: PracticeMode;
  readonly checked: boolean;
  /** Nothing else sounds or listens: its switch works. */
  readonly enabled: boolean;
  /** Its hint, the countdown, what to sing now, or how it went. */
  readonly text: PracticeText;
  /** The «Σωστά: n/m» chip while it runs; null otherwise. */
  readonly progress: readonly number[] | null;
}

/** Each mode's icon and title, as the native `PracticeSection`. */
export const PRACTICE_LOOKS: Readonly<Record<PracticeMode, { readonly icon: string; readonly title: string }>> = {
  voice: { icon: 'md-record-voice-over', title: 'melody_trainer_voice_check' },
  rhythm: { icon: 'md-timer', title: 'melody_trainer_rhythm_check' },
  combo: { icon: 'md-spellcheck', title: 'melody_trainer_combo_check' },
};

/**
 * «Εξάσκηση με τη φωνή», ported from the native `PracticeSection` and its `ModeCard`s (ClickUp 1amndjntq9c): a card
 * per mode, with its switch, its sentence and, while it runs, how many notes were right. It only draws [cards] and
 * says which switch was pressed; the page listens and judges.
 */
@Component({
  selector: 'app-trainer-practice-section',
  standalone: true,
  imports: [IonIcon, IonToggle, TranslocoPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './trainer-practice-section.component.html',
  styleUrl: './trainer-practice-section.component.scss',
})
export class TrainerPracticeSectionComponent {
  readonly cards = input.required<readonly PracticeCard[]>();
  /** A switch pressed: on asks the mode to start, off to stop. */
  readonly toggled = output<{ readonly mode: PracticeMode; readonly on: boolean }>();

  readonly looks = PRACTICE_LOOKS;
}
