/**
 * Each lesson's title and page, by its home-tile id (the ids of `LEARNING_PATH_STEP_IDS`), ported from the native
 * `LessonScreens` (ClickUp 1amndjntq9b): the home and the daily session read it here, so they never disagree about
 * which page a lesson is. A null route is a page that a later PR of subtask 07 brings: until then it says «σύντομα».
 */
export interface LessonScreen {
  /** The string key of its title. */
  readonly title: string;
  readonly route: string | null;
}

/** The «8 Ήχοι» page; the home's tone card opens it on a mode with `?mode=<key>`. */
export const EIGHT_MODES_ROUTE = '/lessons/eight-modes';

/** `?ison=` for an opening that sounds the ison on its base: the launcher shortcut «Ίσο» (ClickUp 1amndjntq9b, PR 7). */
export const ISON_AT_BASE = 'base';

export const LESSON_SCREENS: Readonly<Record<string, LessonScreen>> = {
  phthongs_names: { title: 'phthongs_names', route: '/lessons/phthongs-names' },
  duotrioquatro: { title: 'duotrioquatro', route: '/lessons/duotrioquatro' },
  ascents: { title: 'ascents', route: '/lessons/ascents' },
  descents: { title: 'descents', route: '/lessons/descents' },
  climbing_compositions: { title: 'climbing_compositions', route: '/lessons/climbing-compositions' },
  quality: { title: 'quality', route: '/lessons/quality' },
  time: { title: 'time', route: '/lessons/time' },
  testimonies: { title: 'testimonies', route: '/lessons/testimonies' },
  eight_modes: { title: 'eight_modes_open', route: EIGHT_MODES_ROUTE },
};

/** The lesson [id]; an unknown id is a bug, so it throws. */
export function lessonScreen(id: string): LessonScreen {
  const lesson = LESSON_SCREENS[id];
  if (!lesson) throw new Error(`No lesson "${id}"`);
  return lesson;
}
