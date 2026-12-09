import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { NavController } from '@ionic/angular';
import { TranslocoService } from '@jsverse/transloco';
import { firstValueFrom } from 'rxjs';

import { provideAppTransloco } from '../../i18n/transloco';
import { LEARNING_COMPLETED_STEP_IDS_KEY, LearningProgress } from '../../learning/learning-progress';
import { EIGHT_MODES_ROUTE, ISON_AT_BASE } from '../../learning/lesson-screens';
import { toneAnnouncementNow } from '../../logic/calendar/tone-announcement';
import { LEARNING_PATH_STEP_IDS } from '../../logic/learning/learning-path';
import { modeOfToneIndex } from '../../logic/music/mode';
import { PRACTICE_LOG_KEY, PracticeLogStore } from '../../practice/practice-log-store';
import { PracticeReminders } from '../../practice/practice-reminders';
import type { KeyValueStore } from '../../settings/app-language';

import { DailyPracticePage } from './daily-practice.page';

/** Wednesday 9 December 2026, at noon on the test's clock. */
const TODAY = new Date(2026, 11, 9, 12, 0).getTime();
/** Tuesday of Holy Week 2027, a week with no tone of the Octoechos. */
const HOLY_TUESDAY = new Date(2027, 3, 27, 12, 0).getTime();
const MINUTE = 60_000;

/** The native `DailyPracticeActivity` and `DailyPracticeScreen`, on the page's own state and its template. */
describe('DailyPracticePage (native DailyPracticeActivity, DailyPracticeScreen)', () => {
  let fixture: ComponentFixture<DailyPracticePage>;
  let page: DailyPracticePage;
  let data: Record<string, string>;
  /** The keys written, in order. */
  let writes: string[];
  let plan: ReturnType<typeof vi.spyOn>;
  let nav: {
    navigateForward: ReturnType<typeof vi.fn>;
    back: ReturnType<typeof vi.fn>;
    navigateRoot: ReturnType<typeof vi.fn>;
  };

  async function open(stored: Record<string, string> = {}, own: Partial<KeyValueStore> = {}): Promise<void> {
    data = { ...stored };
    writes = [];
    nav = { navigateForward: vi.fn(() => Promise.resolve(true)), back: vi.fn(), navigateRoot: vi.fn() };
    TestBed.configureTestingModule({
      imports: [DailyPracticePage],
      providers: [provideAppTransloco(), { provide: NavController, useValue: nav }],
    });
    const transloco = TestBed.inject(TranslocoService);
    await firstValueFrom(transloco.load('el'));
    transloco.setActiveLang('el');
    const store: KeyValueStore = {
      get: own.get ?? (({ key }) => Promise.resolve({ value: key in data ? data[key] : null })),
      set: (option) => {
        writes.push(option.key);
        if (own.set) return own.set(option);
        data[option.key] = option.value;
        return Promise.resolve();
      },
    };
    TestBed.inject(PracticeLogStore).useStore(store);
    TestBed.inject(LearningProgress).useStore(store);
    plan = vi.spyOn(TestBed.inject(PracticeReminders), 'plan').mockResolvedValue();
    fixture = TestBed.createComponent(DailyPracticePage);
    page = fixture.componentInstance;
    await settle();
  }

  /** The reads and writes are not tasks Angular waits for: a macrotask lets them finish. */
  async function settle(): Promise<void> {
    await new Promise((resolve) => setTimeout(resolve));
    fixture.detectChanges();
  }

  function element(testId: string): HTMLElement | null {
    return (fixture.nativeElement as HTMLElement).querySelector(`[data-testid="${testId}"]`);
  }

  function text(testId: string): string {
    return element(testId)?.textContent?.trim().replace(/\s+/g, ' ') ?? '';
  }

  async function press(testId: string): Promise<void> {
    element(testId)!.click();
    await settle();
  }

  beforeEach(() => vi.useFakeTimers({ toFake: ['Date'] }));

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('plans the tone of the week and the next lesson, and opens on the first step', async () => {
    vi.setSystemTime(TODAY);
    await open({ [LEARNING_COMPLETED_STEP_IDS_KEY]: '["phthongs_names"]' });
    const mode = modeOfToneIndex(toneAnnouncementNow(new Date(TODAY)).currentToneIndex!);

    expect(page.steps().map((step) => step.kind)).toEqual(['Apichima', 'Voice', 'Rhythm', 'NextLesson']);
    expect(page.steps()[0]).toEqual({ kind: 'Apichima', minutes: 1, mode, noToneThisWeek: false });
    expect(page.steps()[3]).toEqual({ kind: 'NextLesson', minutes: 1, lessonId: 'duotrioquatro' });
    const hero = (fixture.nativeElement as HTMLElement).querySelector('app-lesson-hero')!;
    expect(hero.textContent).toContain('Πεντάλεπτο της ημέρας');
    expect(hero.querySelector('.lesson-hero__subtitle')!.textContent!.trim()).toBe(
      'Απήχημα, φωνή, ρυθμός και το επόμενο μάθημα — πέντε λεπτά.',
    );
    expect((hero.querySelector('.lesson-hero__badge ion-icon') as unknown as { name: string }).name).toBe(
      'md-self-improvement',
    );
    expect(text('daily-counter')).toBe('Βήμα 1 από 4 · 1′');
    expect(element('daily-progress')!.getAttribute('role')).toBe('progressbar');
    expect(element('daily-progress')!.getAttribute('aria-label')).toBe('Πεντάλεπτο της ημέρας');
    expect(element('daily-progress')!.getAttribute('aria-valuemin')).toBe('0');
    expect(element('daily-progress')!.getAttribute('aria-valuenow')).toBe('1');
    expect(element('daily-progress')!.getAttribute('aria-valuemax')).toBe('4');
    expect(element('daily-progress')!.style.getPropertyValue('--progress')).toBe('25%');
    expect(text('daily-step')).toContain('Απήχημα και ίσον');
    expect(text('daily-step-body')).toBe(
      `Ήχος: ${TestBed.inject(TranslocoService).translate(`mode_${mode.key}`)}. Άκου το απήχημα και κράτα έναν φθόγγο πάνω στο ίσο.`,
    );
    expect(text('daily-open-step')).toBe('Άνοιξε στους 8 Ήχους');
    expect(element('daily-no-tone')).toBeNull();
    expect(text('daily-hint')).toBe('Η ημέρα μετρά όταν φτάσεις στο τελευταίο βήμα.');
    expect(text('daily-history')).toBe('Ιστορικό εξάσκησης');
    expect(element('daily-result')).toBeNull();
  });

  it('opens each step’s page: 8 Ήχοι with the ison, then listening, the metronome, the lesson marked opened', async () => {
    vi.setSystemTime(TODAY);
    await open();
    const mode = modeOfToneIndex(toneAnnouncementNow(new Date(TODAY)).currentToneIndex!);

    await press('daily-open-step');
    expect(nav.navigateForward).toHaveBeenLastCalledWith(EIGHT_MODES_ROUTE, {
      queryParams: { mode: mode.key, ison: ISON_AT_BASE },
    });

    await press('daily-next');
    expect(text('daily-step')).toContain('Φωνή');
    expect(text('daily-step-body')).toBe(
      `Ήχος: ${TestBed.inject(TranslocoService).translate(`mode_${mode.key}`)}. Με το ίσο να ηχεί, ψάλε και δες ` +
        'στο «Πού είμαι» σε ποιον φθόγγο βρίσκεσαι.',
    );
    expect(text('daily-open-step')).toBe('Άνοιξε το «Πού είμαι»');
    await press('daily-open-step');
    expect(nav.navigateForward).toHaveBeenLastCalledWith(EIGHT_MODES_ROUTE, {
      queryParams: { mode: mode.key, ison: ISON_AT_BASE, listen: '1' },
    });

    await press('daily-next');
    expect(text('daily-counter')).toBe('Βήμα 3 από 4 · 1′');
    expect(text('daily-step')).toContain('Ρυθμός');
    expect(text('daily-step-body')).toBe('Βάλε τον μετρονόμο και κράτα τον χρόνο με το χέρι για ένα λεπτό.');
    expect(text('daily-open-step')).toBe('Άνοιξε τον μετρονόμο');
    await press('daily-open-step');
    expect(nav.navigateForward).toHaveBeenLastCalledWith('/lessons/duotrioquatro');

    await press('daily-next');
    expect(text('daily-step')).toContain('Το επόμενο μάθημα');
    expect(text('daily-step-body')).toBe('Από το μηδέν: Ονόματα Φθόγγων');
    expect(text('daily-open-step')).toBe('Άνοιξε το μάθημα');
    expect(text('daily-hint')).toBe('Τελευταίο βήμα: με «Επόμενο» ή «Τέλος» η σημερινή εξάσκηση μετρά.');
    expect(data[LEARNING_COMPLETED_STEP_IDS_KEY]).toBeUndefined();
    await press('daily-open-step');
    expect(data[LEARNING_COMPLETED_STEP_IDS_KEY]).toBe('["phthongs_names"]');
    expect(nav.navigateForward).toHaveBeenLastCalledWith('/lessons/phthongs-names');
    // The plan stays: back from the lesson, the step is the same.
    expect(text('daily-step-body')).toBe('Από το μηδέν: Ονόματα Φθόγγων');
  });

  it('counts the day once, from the last step’s «Επόμενο», and shows the streak', async () => {
    vi.setSystemTime(TODAY - 3 * MINUTE);
    // An older run of three days, the best, then yesterday: the streak shown is today's, 2, not the best.
    const before =
      '{"schemaVersion":1,"days":[{"date":"2026-12-01","sessions":1,"minutes":2},' +
      '{"date":"2026-12-02","sessions":1,"minutes":2},{"date":"2026-12-03","sessions":1,"minutes":2},' +
      '{"date":"2026-12-08","sessions":1,"minutes":4}]}';
    await open({ [PRACTICE_LOG_KEY]: before });
    for (let step = 0; step < 3; step++) await press('daily-next');
    expect(data[PRACTICE_LOG_KEY]).toBe(before);
    expect(writes).toEqual([]);

    vi.setSystemTime(TODAY);
    element('daily-next')!.click();
    element('daily-next')!.click();
    await settle();

    expect(data[PRACTICE_LOG_KEY]).toBe(before.replace(']}', ',{"date":"2026-12-09","sessions":1,"minutes":3}]}'));
    // The second press, while the first is still writing, records nothing more.
    expect(writes).toEqual([PRACTICE_LOG_KEY]);
    // Today is practised: the reminders are set again, without today's.
    expect(plan).toHaveBeenCalledOnce();
    expect(text('daily-result')).toContain('Μπράβο — η σημερινή εξάσκηση μετρά.');
    expect(text('daily-streak')).toBe('Συνέχεια ημερών: 2');
    expect(element('daily-step')).toBeNull();
    expect(element('daily-next')).toBeNull();
    expect(page.card()).toBeNull();

    await press('daily-result-history');
    expect(nav.navigateForward).toHaveBeenLastCalledWith('/practice-history');
    await press('daily-close');
    expect(nav.navigateRoot).toHaveBeenCalledWith('/', { animationDirection: 'back' });
  });

  it('«Τέλος» on the last step counts too; earlier it leaves without counting', async () => {
    vi.setSystemTime(TODAY);
    await open();
    await press('daily-next');
    await press('daily-end');
    expect(nav.navigateRoot).toHaveBeenCalledTimes(1);
    expect(data[PRACTICE_LOG_KEY]).toBeUndefined();
    expect(plan).not.toHaveBeenCalled();

    await press('daily-next');
    await press('daily-next');
    await press('daily-end');
    expect(nav.navigateRoot).toHaveBeenCalledTimes(1);
    expect(text('daily-streak')).toBe('Συνέχεια ημερών: 1');
    expect(data[PRACTICE_LOG_KEY]).toContain('"2026-12-09","sessions":1');
  });

  it('a write that fails keeps the last step, and the next press records it', async () => {
    vi.setSystemTime(TODAY);
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    let fail = true;
    await open(
      {},
      {
        set: ({ key, value }) => {
          if (fail) return Promise.reject(new Error('full'));
          data[key] = value;
          return Promise.resolve();
        },
      },
    );
    for (let step = 0; step < 4; step++) await press('daily-next');
    expect(error).toHaveBeenCalledWith('The practice session could not be recorded.', expect.any(Error));
    expect(element('daily-result')).toBeNull();
    expect(text('daily-counter')).toBe('Βήμα 4 από 4 · 1′');
    expect(plan).not.toHaveBeenCalled();

    fail = false;
    await press('daily-next');
    expect(text('daily-streak')).toBe('Συνέχεια ημερών: 1');
  });

  it('a lesson that cannot be marked opened still opens', async () => {
    vi.setSystemTime(TODAY);
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    await open({}, { set: ({ key }) => Promise.reject(new Error(`cannot write ${key}`)) });
    for (let step = 0; step < 3; step++) await press('daily-next');

    await press('daily-open-step');

    expect(error).toHaveBeenCalledWith('The learning path could not be saved.', expect.any(Error));
    expect(nav.navigateForward).toHaveBeenLastCalledWith('/lessons/phthongs-names');
  });

  it('a learning path that cannot be read plans from its first lesson', async () => {
    vi.setSystemTime(TODAY);
    await open(
      {},
      {
        get: ({ key }) =>
          key === LEARNING_COMPLETED_STEP_IDS_KEY
            ? Promise.reject(new Error('unreadable'))
            : Promise.resolve({ value: null }),
      },
    );

    expect(page.steps().map((step) => step.kind)).toEqual(['Apichima', 'Voice', 'Rhythm', 'NextLesson']);
    expect(page.steps()[3]).toEqual({ kind: 'NextLesson', minutes: 1, lessonId: 'phthongs_names' });
  });

  it('the last lesson of the path names 8 Ήχοι by its title and opens it', async () => {
    vi.setSystemTime(TODAY);
    await open({
      [LEARNING_COMPLETED_STEP_IDS_KEY]: JSON.stringify(LEARNING_PATH_STEP_IDS.filter((id) => id !== 'eight_modes')),
    });
    for (let step = 0; step < 3; step++) await press('daily-next');

    expect(text('daily-step-body')).toBe('Από το μηδέν: 8 Ήχοι');
    await press('daily-open-step');
    expect(nav.navigateForward).toHaveBeenLastCalledWith(EIGHT_MODES_ROUTE);
  });

  it('with the whole path done, three steps; the last one counts', async () => {
    vi.setSystemTime(TODAY);
    await open({
      [LEARNING_COMPLETED_STEP_IDS_KEY]: JSON.stringify(LEARNING_PATH_STEP_IDS),
    });
    expect(page.steps().map((step) => step.kind)).toEqual(['Apichima', 'Voice', 'Rhythm']);
    await press('daily-next');
    await press('daily-next');
    expect(text('daily-counter')).toBe('Βήμα 3 από 3 · 1′');
    expect(text('daily-hint')).toBe('Τελευταίο βήμα: με «Επόμενο» ή «Τέλος» η σημερινή εξάσκηση μετρά.');
    expect(element('daily-progress')!.style.getPropertyValue('--progress')).toBe('100%');
  });

  it('in a week with no tone, practises the first tone and says why', async () => {
    vi.setSystemTime(HOLY_TUESDAY);
    await open();
    expect(page.steps()[0]).toMatchObject({ kind: 'Apichima', noToneThisWeek: true });
    expect(text('daily-step-body')).toBe('Ήχος: Α’ Ήχος. Άκου το απήχημα και κράτα έναν φθόγγο πάνω στο ίσο.');
    expect(text('daily-no-tone')).toBe(
      'Αυτή την εβδομάδα δεν ψάλλεται ήχος της Οκτωήχου· εξασκούμαστε στον Α’ Ήχο, όπου αρχίζει ο κύκλος.',
    );
    await press('daily-next');
    expect(text('daily-no-tone')).not.toBe('');
    await press('daily-next');
    expect(element('daily-no-tone')).toBeNull();
  });

  it('«Ιστορικό εξάσκησης» under the steps opens the history', async () => {
    vi.setSystemTime(TODAY);
    await open();
    await press('daily-history');
    expect(nav.navigateForward).toHaveBeenLastCalledWith('/practice-history');
  });
});
