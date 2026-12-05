import { localDate } from '../../logic/calendar/local-date';
import { toneAnnouncementAt } from '../../logic/calendar/tone-announcement';

import { learningPathCard, practiceStatus, weeklyToneCard } from './home-cards';
import { HOME_SECTIONS } from './home-sections';

/** The native `MainActivity.learningPathUi`, `WeeklyToneUi.from` and `DailyPracticeCard` (ClickUp 1amndjntq9b). */
describe('the home cards', () => {
  it('has the six native sections, every path step a tile', () => {
    expect(HOME_SECTIONS.map((s) => s.title)).toEqual([
      'home_section_phthongs',
      'quantity_characters',
      'characters',
      'home_section_testimonies_modes',
      'home_section_practice',
      'settings_button',
    ]);
    expect(HOME_SECTIONS.flatMap((s) => s.tiles.map((t) => t.id))).toEqual([
      'phthongs_names',
      'duotrioquatro',
      'ascents',
      'descents',
      'climbing_compositions',
      'quality',
      'time',
      'testimonies',
      'eight_modes',
      'melody_trainer',
      'ear_trainer',
      'calendar',
      'recordings',
      'anastasimatarion',
      'lectern',
      'notes',
      'settings',
    ]);
  });

  it('points at the first step not done, counting every step done, and goes once all are', () => {
    const fresh = learningPathCard(HOME_SECTIONS, new Set());
    expect(fresh).toMatchObject({ stepNumber: 1, totalSteps: 9, completedCount: 0 });
    expect(fresh?.next.title).toBe('phthongs_names');

    // Jumped ahead to «Χρόνος», then came back: the step is the second, two are done.
    const jumped = learningPathCard(HOME_SECTIONS, new Set(['phthongs_names', 'time', 'recordings']));
    expect(jumped).toMatchObject({ stepNumber: 2, completedCount: 2 });
    expect(jumped?.next.id).toBe('duotrioquatro');

    const all = HOME_SECTIONS.flatMap((s) => s.tiles.map((t) => t.id));
    expect(learningPathCard(HOME_SECTIONS, new Set(all))).toBeNull();
  });

  it('names the tone of the week, and tonight’s from the vespers hour', () => {
    // Sunday 2026-12-06 and the evening before it.
    const sunday = weeklyToneCard(toneAnnouncementAt(localDate(2026, 12, 6), 9 * 3600));
    expect(sunday.headline).toBe('home_weekly_tone_this_week');
    expect(sunday.headlineTone).toMatch(/^mode_/);
    expect(sunday.vespersTone).toBeNull();
    expect(sunday.openModeKey).toBe(sunday.headlineTone?.slice('mode_'.length));

    const saturdayEvening = weeklyToneCard(toneAnnouncementAt(localDate(2026, 12, 5), 18 * 3600));
    expect(saturdayEvening.vespersTone).toBe(sunday.headlineTone);
    expect(saturdayEvening.openModeKey).toBe(sunday.openModeKey);
  });

  it('has no tone to open in Holy Week', () => {
    // Holy Monday 2027 (Pascha is on 2 May).
    const holy = weeklyToneCard(toneAnnouncementAt(localDate(2027, 4, 26), 9 * 3600));
    expect(holy).toEqual({
      headline: 'weekly_mode_calendar_tone_none_holy_week',
      headlineTone: null,
      vespersTone: null,
      openModeKey: null,
    });
  });

  it('says where the streak stands', () => {
    const summary = { bestStreak: 3, week: [] };
    expect(practiceStatus({ ...summary, streak: 3, practisedToday: true })).toEqual({
      key: 'home_practice_status_done',
      streak: 3,
    });
    expect(practiceStatus({ ...summary, streak: 2, practisedToday: false })?.key).toBe('home_practice_status_pending');
    expect(practiceStatus({ ...summary, streak: 0, practisedToday: false })).toBeNull();
  });
});
