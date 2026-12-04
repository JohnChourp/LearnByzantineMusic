/**
 * The ordered «Από το μηδέν» lesson path, ported from the native `LearningPath` (ClickUp 1amndjntq97).
 * The ids are home tile ids, not a second catalog. Only teaching pages belong here; the practice tools and
 * settings are things you use, not steps you finish.
 */
export const LEARNING_PATH_STEP_IDS: readonly string[] = [
  'phthongs_names',
  'duotrioquatro',
  'ascents',
  'descents',
  'climbing_compositions',
  'quality',
  'time',
  'testimonies',
  'eight_modes',
];

/** True when [id] is part of the path, so opening it counts as progress. */
export function isLearningPathStep(id: string): boolean {
  return LEARNING_PATH_STEP_IDS.includes(id);
}

/** How many path steps are done; ids not in the path are ignored, so the count never passes the size. */
export function completedStepCount(completed: ReadonlySet<string>): number {
  return LEARNING_PATH_STEP_IDS.filter((id) => completed.has(id)).length;
}

/** The first step not yet done, or null once the whole path is finished. */
export function nextLearningStepId(completed: ReadonlySet<string>): string | null {
  return LEARNING_PATH_STEP_IDS.find((id) => !completed.has(id)) ?? null;
}

/** 1-based position of [id] in the path, or 0 when it is not a step. */
export function learningStepPosition(id: string): number {
  return LEARNING_PATH_STEP_IDS.indexOf(id) + 1;
}
