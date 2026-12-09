import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { IonContent, IonRippleEffect, IonRouterOutlet, NavController } from '@ionic/angular';
import { TranslocoPipe } from '@jsverse/transloco';

import { LearningProgress } from '../../learning/learning-progress';
import { EIGHT_MODES_ROUTE, ISON_AT_BASE, lessonScreen } from '../../learning/lesson-screens';
import { LessonHeroComponent } from '../../lessons/lesson-hero.component';
import { toneAnnouncementNow } from '../../logic/calendar/tone-announcement';
import { nextLearningStepId } from '../../logic/learning/learning-path';
import { modeNameKey } from '../../logic/music/mode-resources';
import {
  type PracticeStep,
  type SessionMove,
  dailySessionPlan,
  onEndSession,
  onNextStep,
} from '../../logic/practice/daily-session';
import type { PracticeSummary } from '../../logic/practice/practice-summary';
import { PracticeLogStore } from '../../practice/practice-log-store';
import { PracticeReminders } from '../../practice/practice-reminders';

/** What a step's card says, as string keys: its title, its text and the argument of that text, and its button. */
export interface StepCardText {
  readonly title: string;
  readonly body: string;
  /** A string key, translated into the body's `%1$s`; null when the body has none. */
  readonly bodyArg: string | null;
  readonly action: string;
  readonly noToneNote: boolean;
}

/** The step shown: its card's texts, its minutes, and whether it is the last. */
export interface ShownStep extends StepCardText {
  readonly minutes: number;
  readonly last: boolean;
}

/** The native `StepCard`'s texts for [step]. */
export function stepCardText(step: PracticeStep): StepCardText {
  switch (step.kind) {
    case 'Apichima':
      return {
        title: 'practice_step_apichima_title',
        body: 'practice_step_apichima_body',
        bodyArg: modeNameKey(step.mode),
        action: 'home_weekly_tone_open_eight_modes',
        noToneNote: step.noToneThisWeek,
      };
    case 'Voice':
      return {
        title: 'practice_step_voice_title',
        body: 'practice_step_voice_body',
        bodyArg: modeNameKey(step.mode),
        action: 'practice_step_voice_action',
        noToneNote: step.noToneThisWeek,
      };
    case 'Rhythm':
      return {
        title: 'practice_step_rhythm_title',
        body: 'practice_step_rhythm_body',
        bodyArg: null,
        action: 'practice_step_rhythm_action',
        noToneNote: false,
      };
    case 'NextLesson':
      return {
        title: 'practice_step_lesson_title',
        body: 'practice_step_lesson_body',
        bodyArg: lessonScreen(step.lessonId).title,
        action: 'practice_step_lesson_action',
        noToneNote: false,
      };
  }
}

/**
 * «Πεντάλεπτο της ημέρας», ported from the native `DailyPracticeActivity` and `DailyPracticeScreen` (ClickUp
 * 1amndjntq9c): a guided chain through pages the app already has. It names the step, opens its page, and carries
 * «Επόμενο» and «Τέλος»; the plan and its rules are `daily-session.ts`.
 *
 * Nothing advances by itself, so the session never leaves a step the user is still on. The day counts when the user
 * leaves the last step, by «Επόμενο» or «Τέλος»: the session is recorded once, and the page shows the streak.
 * «Τέλος» earlier stops without counting.
 *
 * The plan is fixed when the page opens (the tone of the week, the next lesson) and kept while it lives, so coming
 * back from a step neither restarts nor re-plans it: opening the lesson marks it done, and a new plan would skip it.
 */
@Component({
  selector: 'app-daily-practice',
  standalone: true,
  imports: [IonContent, IonRippleEffect, TranslocoPipe, LessonHeroComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './daily-practice.page.html',
  styleUrl: './daily-practice.page.scss',
})
export class DailyPracticePage {
  private readonly store = inject(PracticeLogStore);
  private readonly reminders = inject(PracticeReminders);
  private readonly progress = inject(LearningProgress);
  private readonly nav = inject(NavController);
  private readonly outlet = inject(IonRouterOutlet, { optional: true });

  /** When the session started: the minutes it counts run from here. */
  private readonly startedAt = Date.now();
  /** Set once the last step is left, so a second press records nothing more. */
  private completing = false;

  /** The session's plan, fixed at its start; empty until the learning path is read. */
  readonly steps = signal<readonly PracticeStep[]>([]);
  readonly stepIndex = signal(0);
  /** Non-null once the session is completed; the page then shows the result. */
  readonly result = signal<PracticeSummary | null>(null);

  /** The step shown; null until the plan is read, and once the session is completed. */
  readonly card = computed<ShownStep | null>(() => {
    const steps = this.steps();
    const index = this.stepIndex();
    if (this.result() !== null || steps.length === 0) return null;
    return { ...stepCardText(steps[index]), minutes: steps[index].minutes, last: index === steps.length - 1 };
  });

  constructor() {
    void this.plan();
  }

  /** The native `onOpenStep`: the page of the step shown. */
  async openStep(): Promise<void> {
    const step = this.steps()[this.stepIndex()];
    switch (step.kind) {
      case 'Apichima':
        await this.nav.navigateForward(EIGHT_MODES_ROUTE, { queryParams: { mode: step.mode.key, ison: ISON_AT_BASE } });
        break;
      case 'Voice':
        // «Πού είμαι» over the ison. The native J1 hook would open «Παραλλαγή με αναμονή» here one day; it does not yet.
        await this.nav.navigateForward(EIGHT_MODES_ROUTE, {
          queryParams: { mode: step.mode.key, ison: ISON_AT_BASE, listen: '1' },
        });
        break;
      case 'Rhythm':
        await this.nav.navigateForward(lessonScreen('duotrioquatro').route!);
        break;
      case 'NextLesson':
        // Opening a lesson counts as having opened it, exactly as its home tile does.
        await this.progress.markCompleted(step.lessonId).catch((error: unknown) => {
          console.error('The learning path could not be saved.', error);
        });
        await this.nav.navigateForward(lessonScreen(step.lessonId).route!);
        break;
    }
  }

  next(): void {
    void this.move(onNextStep(this.stepIndex(), this.steps().length));
  }

  end(): void {
    void this.move(onEndSession(this.stepIndex(), this.steps().length));
  }

  openHistory(): void {
    void this.nav.navigateForward('/practice-history');
  }

  /** The native `finish()`: back to the page below, or to the home when this one opened first. */
  close(): void {
    if (this.outlet?.canGoBack()) void this.nav.back();
    else void this.nav.navigateRoot('/', { animationDirection: 'back' });
  }

  private async move(move: SessionMove): Promise<void> {
    switch (move.kind) {
      case 'GoTo':
        this.stepIndex.set(move.index);
        break;
      case 'Complete':
        if (this.completing) return;
        this.completing = true;
        try {
          this.result.set(await this.store.recordCompletedSession(this.startedAt));
          // Today is practised: its reminder goes, and tomorrow's names the new streak.
          void this.reminders.plan();
        } catch (error) {
          // Not recorded: the step stays, and the next press tries again.
          console.error('The practice session could not be recorded.', error);
          this.completing = false;
        }
        break;
      case 'Quit':
        this.close();
        break;
    }
  }

  private async plan(): Promise<void> {
    let toneIndex: number | null = null;
    try {
      toneIndex = toneAnnouncementNow().currentToneIndex;
    } catch (error) {
      // As the native `runCatching`: a tone that cannot be resolved is a week with no tone.
      console.error('The tone of the week could not be resolved.', error);
    }
    const completed = await this.progress.completedSteps().catch(() => new Set<string>());
    this.steps.set(dailySessionPlan(toneIndex, nextLearningStepId(completed)));
  }
}
