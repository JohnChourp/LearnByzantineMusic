import { type Mode, MODES, modeOfToneIndex } from '../music/mode';

/**
 * «Πεντάλεπτο της ημέρας», ported from the native `DailySession` (ClickUp 1amndjntq97): the plan of a
 * session and how it moves. 1′ the απήχημα of the current tone · 2′ «Πού είμαι» over the ison · 1′ rhythm
 * · 1′ the next lesson of «Από το μηδέν», left out once the path is finished. A week with no tone (Holy
 * Week, the week of Pentecost) uses Α΄ for the two ison steps and says why. Only «Επόμενο» moves on;
 * leaving the last step completes the session, «Τέλος» on an earlier one stops without counting.
 */
export type PracticeStep =
  | { readonly kind: 'Apichima'; readonly minutes: 1; readonly mode: Mode; readonly noToneThisWeek: boolean }
  | { readonly kind: 'Voice'; readonly minutes: 2; readonly mode: Mode; readonly noToneThisWeek: boolean }
  | { readonly kind: 'Rhythm'; readonly minutes: 1 }
  | { readonly kind: 'NextLesson'; readonly minutes: 1; readonly lessonId: string };

export type SessionMove =
  | { readonly kind: 'GoTo'; readonly index: number }
  | { readonly kind: 'Complete' }
  | { readonly kind: 'Quit' };

/** The mode of the two ison steps in a week that has no tone of its own. */
export const NO_TONE_FALLBACK: Mode = MODES.find((m) => m.name === 'FIRST') as Mode;

/** The plan for [currentToneIndex] (null: a week with no tone) and [nextLessonId] (null: path done). */
export function dailySessionPlan(currentToneIndex: number | null, nextLessonId: string | null): PracticeStep[] {
  return dailySessionSteps(
    currentToneIndex == null ? NO_TONE_FALLBACK : modeOfToneIndex(currentToneIndex),
    currentToneIndex == null,
    nextLessonId,
  );
}

/** The same plan from its stored parts, so a recreated session shows the steps it started with. */
export function dailySessionSteps(mode: Mode, noToneThisWeek: boolean, nextLessonId: string | null): PracticeStep[] {
  const steps: PracticeStep[] = [
    { kind: 'Apichima', minutes: 1, mode, noToneThisWeek },
    { kind: 'Voice', minutes: 2, mode, noToneThisWeek },
    { kind: 'Rhythm', minutes: 1 },
  ];
  return nextLessonId == null ? steps : [...steps, { kind: 'NextLesson', minutes: 1, lessonId: nextLessonId }];
}

export function onNextStep(index: number, stepCount: number): SessionMove {
  return index >= stepCount - 1 ? { kind: 'Complete' } : { kind: 'GoTo', index: index + 1 };
}

export function onEndSession(index: number, stepCount: number): SessionMove {
  return index >= stepCount - 1 ? { kind: 'Complete' } : { kind: 'Quit' };
}
