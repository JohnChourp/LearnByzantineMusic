import type { ToneAnnouncement } from '../../logic/calendar/tone-announcement';
import {
  LEARNING_PATH_STEP_IDS,
  completedStepCount,
  learningStepPosition,
  nextLearningStepId,
} from '../../logic/learning/learning-path';
import { modeOfToneIndex } from '../../logic/music/mode';
import type { PracticeSummary } from '../../logic/practice/practice-summary';

import { type HomeSection, type HomeTile, homeTile } from './home-sections';

/** `LearningPathUi`: the next step, its position and how many are done (which differ after a jump ahead). */
export interface LearningPathCard {
  readonly stepNumber: number;
  readonly totalSteps: number;
  readonly completedCount: number;
  readonly next: HomeTile;
}

/** Null once every step is done, or when the next step has no tile: the card goes rather than show a dead state. */
export function learningPathCard(
  sections: readonly HomeSection[],
  completed: ReadonlySet<string>,
): LearningPathCard | null {
  const nextId = nextLearningStepId(completed);
  const next = nextId === null ? null : homeTile(sections, nextId);
  if (nextId === null || next === null) return null;
  return {
    stepNumber: learningStepPosition(nextId),
    totalSteps: LEARNING_PATH_STEP_IDS.length,
    completedCount: completedStepCount(completed),
    next,
  };
}

/** `WeeklyToneUi`: string keys and what the two buttons open. */
export interface WeeklyToneCard {
  readonly headline: string;
  /** The key of the tone's name, the headline's argument; null for a label that takes none. */
  readonly headlineTone: string | null;
  /** The key of the tone tonight's vespers begins, when it is another one; null hides the line. */
  readonly vespersTone: string | null;
  /** The mode «Άνοιξε στους 8 Ήχους» opens; null hides the button. */
  readonly openModeKey: string | null;
}

const HEADLINES: Readonly<Record<ToneAnnouncement['today']['kind'], string>> = {
  WEEKLY: 'home_weekly_tone_this_week',
  BRIGHT_WEEK_DAY: 'weekly_mode_calendar_tone_bright_week',
  HOLY_WEEK: 'weekly_mode_calendar_tone_none_holy_week',
  PENTECOST_WEEK: 'weekly_mode_calendar_tone_none_pentecost_week',
};

/** `ModeResources.nameRes`: `mode_first` … `mode_plagal_fourth`. */
function toneName(toneIndex: number | null): string | null {
  return toneIndex === null ? null : `mode_${modeOfToneIndex(toneIndex).key}`;
}

export function weeklyToneCard(announcement: ToneAnnouncement): WeeklyToneCard {
  return {
    headline: HEADLINES[announcement.today.kind],
    headlineTone: toneName(announcement.today.toneIndex),
    vespersTone: toneName(announcement.fromVespers?.toneIndex ?? null),
    openModeKey: announcement.currentToneIndex === null ? null : modeOfToneIndex(announcement.currentToneIndex).key,
  };
}

/** The streak line of «Πεντάλεπτο της ημέρας»: done today, or not yet with the streak standing, or none. */
export function practiceStatus(summary: PracticeSummary): { key: string; streak: number } | null {
  if (summary.practisedToday) return { key: 'home_practice_status_done', streak: summary.streak };
  if (summary.streak > 0) return { key: 'home_practice_status_pending', streak: summary.streak };
  return null;
}
