import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { NavController } from '@ionic/angular';
import { TranslocoService } from '@jsverse/transloco';
import { firstValueFrom } from 'rxjs';

import { CalendarDataset, type CalendarDatasetReader } from '../../calendar/calendar-dataset';
import { provideAppTransloco } from '../../i18n/transloco';
import type {
  CalendarCelebration,
  CalendarCelebrationType,
  CalendarDayReadings,
  ParsedCalendarDataset,
} from '../../logic/calendar/celebrations';
import { MATERIAL_ICONS } from '../../theme/material-icons';

import { CalendarPage } from './calendar.page';

function celebration(title: string, type: CalendarCelebrationType, priority: number): CalendarCelebration {
  return {
    title,
    type,
    isOfficialNonWorking: type === 'public_holiday',
    isHalfDay: type === 'half_holiday',
    description: `Περιγραφή: ${title}`,
    priority,
  };
}

function readings(day: number): CalendarDayReadings {
  const reading = (kind: string) => ({
    id: `${kind}-${day}`,
    reference: `${kind} ${day}`,
    textAncient: 'αρχαίο',
    textModern: 'νέο',
  });
  return { apostle: [reading('ΠΡΟΣ ΓΑΛΑΤΑΣ')], gospel: [reading('ΚΑΤΑ ΛΟΥΚΑΝ')] };
}

const key = (year: number, month: number, day: number) =>
  `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;

/**
 * December 2026 whole, with its readings; January 2027 whole, but its readings only on the 1st; November 2026 with one
 * fixed feast; nothing before.
 */
function dataset(): ParsedCalendarDataset {
  const celebrations = new Map<string, CalendarCelebration[]>();
  const dayReadings = new Map<string, CalendarDayReadings>();
  for (let day = 1; day <= 31; day++) {
    celebrations.set(key(2026, 12, day), [celebration(`Μνήμη ${day}`, 'normal_day', 5)]);
    dayReadings.set(key(2026, 12, day), readings(day));
    celebrations.set(key(2027, 1, day), [celebration(`Μνήμη ${day}`, 'normal_day', 5)]);
  }
  celebrations.set(key(2026, 12, 6), [celebration('Άγιος Νικόλαος', 'religious_observance', 2)]);
  celebrations.set(key(2026, 12, 24), [celebration('Παραμονή Χριστουγέννων', 'half_holiday', 2)]);
  // Out of order: the page shows them by priority.
  celebrations.set(key(2026, 12, 25), [
    celebration('Μνήμη 25', 'normal_day', 5),
    celebration('Η Γέννηση του Χριστού', 'religious_observance', 2),
    celebration('Χριστούγεννα', 'public_holiday', 1),
  ]);
  dayReadings.set(key(2026, 12, 26), { apostle: [], gospel: readings(26).gospel });
  dayReadings.set(key(2026, 12, 27), { apostle: [], gospel: [] });
  dayReadings.set(key(2027, 1, 1), readings(1));
  celebrations.set(key(2026, 11, 21), [celebration('Εισόδια της Θεοτόκου', 'religious_observance', 2)]);
  return { celebrationsByDate: celebrations, readingsByDate: dayReadings };
}

/** The native `WeeklyModeCalendarActivity` and `WeeklyModeCalendarScreen`, on the page's own state and template. */
describe('CalendarPage (native WeeklyModeCalendarActivity, WeeklyModeCalendarScreen)', () => {
  let fixture: ComponentFixture<CalendarPage>;
  let page: CalendarPage;
  let nav: {
    back: ReturnType<typeof vi.fn>;
    navigateRoot: ReturnType<typeof vi.fn>;
    navigateForward: ReturnType<typeof vi.fn>;
  };
  let read: (parsed: ParsedCalendarDataset) => void;
  let fail: (error: Error) => void;

  /** Opens the page while the εορτολόγιο is still being read; `loaded` ends the read. */
  async function open(lang = 'el'): Promise<void> {
    nav = { back: vi.fn(), navigateRoot: vi.fn(), navigateForward: vi.fn(() => Promise.resolve(true)) };
    TestBed.configureTestingModule({
      imports: [CalendarPage],
      providers: [provideAppTransloco(), { provide: NavController, useValue: nav }],
    });
    const transloco = TestBed.inject(TranslocoService);
    await firstValueFrom(transloco.load(lang));
    transloco.setActiveLang(lang);
    const reader: CalendarDatasetReader = () =>
      new Promise((resolve, reject) => {
        read = resolve;
        fail = reject;
      });
    TestBed.inject(CalendarDataset).useReader(reader);
    fixture = TestBed.createComponent(CalendarPage);
    page = fixture.componentInstance;
    await settle();
  }

  /** The read is not a task Angular waits for: a macrotask lets it finish. */
  async function settle(): Promise<void> {
    await new Promise((resolve) => setTimeout(resolve));
    fixture.detectChanges();
  }

  async function loaded(): Promise<void> {
    read(dataset());
    await settle();
  }

  const root = () => fixture.nativeElement as HTMLElement;
  const find = (testId: string) => root().querySelector<HTMLElement>(`[data-testid="${testId}"]`);
  const all = (testId: string) => [...root().querySelectorAll<HTMLElement>(`[data-testid="${testId}"]`)];
  const text = (testId: string) => find(testId)?.textContent?.replace(/\s+/g, ' ').trim() ?? '';

  function press(testId: string): void {
    find(testId)!.click();
    fixture.detectChanges();
  }

  const day = (number: number) => find(`calendar-day-${number}`)!;
  const dot = (number: number) => day(number).querySelector('.day__dot')!.getAttribute('data-marker');
  const celebrations = () =>
    all('calendar-celebration').map((block) => [...block.querySelectorAll('p')].map((p) => p.textContent!.trim()));

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    // Wednesday 9 December 2026, at noon.
    vi.setSystemTime(new Date(2026, 11, 9, 12, 0));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('opens on today at once: the month, the tone of its week and the date, before the εορτολόγιο is read', async () => {
    await open();

    expect(text('calendar-month-label')).toBe('Δεκέμβριος 2026');
    expect(find('calendar-month-label')!.getAttribute('aria-label')).toBe(
      'Επιλογή μήνα και έτους. Τρέχον: Δεκέμβριος 2026',
    );
    expect([...root().querySelectorAll('.weekdays span')].map((weekday) => weekday.textContent)).toEqual([
      'Κυρ',
      'Δευ',
      'Τρι',
      'Τετ',
      'Πεμ',
      'Παρ',
      'Σαβ',
    ]);
    // 1 December 2026 is a Tuesday: two empty places, 31 days, two more to fill the last week.
    const grid = find('calendar-grid')!;
    expect(grid.querySelectorAll('.week').length).toBe(5);
    expect([...grid.querySelector('.week')!.children].map((cell) => cell.textContent!.trim())).toEqual([
      '',
      '',
      '1',
      '2',
      '3',
      '4',
      '5',
    ]);
    expect(day(9).classList.contains('day--today')).toBe(true);
    expect(day(9).classList.contains('day--selected')).toBe(true);
    expect(day(9).getAttribute('aria-pressed')).toBe('true');
    expect(root().querySelectorAll('.day--selected').length).toBe(1);
    expect(day(9).getAttribute('aria-label')).toBe('9 Δεκεμβρίου 2026');

    expect(text('calendar-tone-name')).toBe('Β’ Ήχος');
    expect(text('calendar-week-range')).toBe('Εβδομάδα: 6 Δεκ 2026 – 12 Δεκ 2026');
    expect(text('calendar-open-anastasimatarion')).toBe('Αναστάσιμα του ήχου');
    expect(text('calendar-selected-date')).toBe('Τετάρτη, 9 Δεκεμβρίου 2026');

    // The two cards that need the file wait for it, and no day has a dot yet.
    expect(all('calendar-loading').map((ring) => ring.getAttribute('aria-label'))).toEqual(['Φόρτωση…', 'Φόρτωση…']);
    expect(all('calendar-celebration')).toEqual([]);
    expect(all('calendar-reading')).toEqual([]);
    expect(root().querySelectorAll('.day__dot[data-marker]').length).toBe(0);
  });

  it('fills in the day and the dots when the εορτολόγιο comes, in the same month', async () => {
    await open();
    const grid = find('calendar-grid');
    await loaded();

    expect(all('calendar-loading')).toEqual([]);
    expect(celebrations()).toEqual([['Κανονική ημέρα', 'Μνήμη 9', 'Περιγραφή: Μνήμη 9']]);
    expect(find('calendar-coverage-notice')).toBeNull();
    expect(find('calendar-extras-toggle')).toBeNull();
    expect(all('calendar-reading').map((row) => [row.textContent!.trim(), row.getAttribute('aria-label')])).toEqual([
      ['ΠΡΟΣ ΓΑΛΑΤΑΣ 9', 'Άνοιγμα αναγνώσματος: ΠΡΟΣ ΓΑΛΑΤΑΣ 9'],
      ['ΚΑΤΑ ΛΟΥΚΑΝ 9', 'Άνοιγμα αναγνώσματος: ΚΑΤΑ ΛΟΥΚΑΝ 9'],
    ]);
    expect(find('calendar-readings-empty')).toBeNull();

    // A day's dot is its first entry that is not a normal day; a screen reader hears its kind after the date.
    expect([dot(6), dot(9), dot(24), dot(25)]).toEqual([
      'religious_observance',
      null,
      'half_holiday',
      'public_holiday',
    ]);
    expect(day(25).getAttribute('aria-label')).toBe('25 Δεκεμβρίου 2026, Επίσημη αργία');
    expect(day(9).getAttribute('aria-label')).toBe('9 Δεκεμβρίου 2026');
    // The same grid was changed in place: a new one would slide in as a change of month does.
    expect(find('calendar-grid')).toBe(grid);
    expect(grid!.className).toBe('grid');
  });

  it('selects the pressed day: its date, its entries by priority and its other entries behind a button', async () => {
    await open();
    await loaded();

    press('calendar-day-25');

    expect(day(25).classList.contains('day--selected')).toBe(true);
    expect(day(9).classList.contains('day--selected')).toBe(false);
    expect(day(9).classList.contains('day--today')).toBe(true);
    expect(text('calendar-selected-date')).toBe('Παρασκευή, 25 Δεκεμβρίου 2026');
    expect(celebrations()).toEqual([['Επίσημη αργία', 'Χριστούγεννα', 'Περιγραφή: Χριστούγεννα']]);
    expect(text('calendar-extras-toggle')).toBe('Εμφάνιση επιπλέον (2)');
    expect(find('calendar-extras-toggle')!.getAttribute('aria-expanded')).toBe('false');

    press('calendar-extras-toggle');
    expect(text('calendar-extras-toggle')).toBe('Απόκρυψη επιπλέον');
    expect(celebrations().map(([kind, title]) => [kind, title])).toEqual([
      ['Επίσημη αργία', 'Χριστούγεννα'],
      ['Θρησκευτική εορτή', 'Η Γέννηση του Χριστού'],
      ['Κανονική ημέρα', 'Μνήμη 25'],
    ]);

    // The other entries are closed again for every other day.
    press('calendar-day-24');
    press('calendar-day-25');
    expect(text('calendar-extras-toggle')).toBe('Εμφάνιση επιπλέον (2)');
    expect(celebrations().length).toBe(1);
  });

  it('paints each celebration in the colours of its kind', async () => {
    await open();
    await loaded();
    press('calendar-day-25');

    const colours = () =>
      ['background', 'border', 'accent', 'badge'].map((name) =>
        find('calendar-celebration')!.style.getPropertyValue(`--celebration-${name}`),
      );
    const holiday = colours();
    for (const colour of holiday) expect(colour).toMatch(/^#[0-9A-F]{6}$/i);

    press('calendar-day-9');
    expect(colours()).not.toEqual(holiday);
  });

  it('says which kind of reading a day lacks, and when it has none', async () => {
    await open();
    await loaded();

    press('calendar-day-26');
    expect(all('calendar-reading').map((row) => row.textContent!.trim())).toEqual(['ΚΑΤΑ ΛΟΥΚΑΝ 26']);
    expect([...find('calendar-readings')!.querySelectorAll('h3, p')].map((line) => line.textContent!.trim())).toEqual([
      'Απόστολος',
      'Δεν υπάρχει καταχώρηση.',
      'Ευαγγέλιο',
    ]);
    expect(find('calendar-readings-empty')).toBeNull();

    press('calendar-day-27');
    expect(all('calendar-reading')).toEqual([]);
    expect(text('calendar-readings-empty')).toBe('Δεν βρέθηκαν αναγνώσματα για την ημέρα.');
  });

  it('moves a month back and forth, keeping the day where the month has it, and comes back with «Σήμερα»', async () => {
    await open();
    await loaded();
    press('calendar-day-31');

    press('calendar-prev');
    expect(text('calendar-month-label')).toBe('Νοέμβριος 2026');
    expect(text('calendar-selected-date')).toBe('Δευτέρα, 30 Νοεμβρίου 2026');
    expect(find('calendar-grid')!.classList.contains('grid--back')).toBe(true);
    expect(root().querySelector('.day--today')).toBeNull();

    press('calendar-next');
    press('calendar-next');
    expect(text('calendar-month-label')).toBe('Ιανουάριος 2027');
    expect(text('calendar-selected-date')).toBe('Σάββατο, 30 Ιανουαρίου 2027');
    expect(find('calendar-grid')!.classList.contains('grid--forward')).toBe(true);

    press('calendar-today');
    expect(text('calendar-month-label')).toBe('Δεκέμβριος 2026');
    expect(text('calendar-selected-date')).toBe('Τετάρτη, 9 Δεκεμβρίου 2026');
    expect(day(9).classList.contains('day--selected')).toBe(true);
  });

  it('says how much of the month the εορτολόγιο covers, when it is not all of it', async () => {
    await open();
    await loaded();
    expect(find('calendar-coverage-notice')).toBeNull();

    // January 2027: every day has its entry, the readings only the 1st.
    press('calendar-next');
    expect(text('calendar-coverage-notice')).toContain('τα αναγνώσματα δεν έχουν συμπληρωθεί ακόμη');

    // November 2026: one fixed feast; a day with no entry gets the «no entry» card.
    page.pickMonth({ year: 2026, month: 11 });
    fixture.detectChanges();
    expect(text('calendar-coverage-notice')).toContain('μόνο τις σταθερές γιορτές');
    expect(celebrations()[0].slice(0, 2)).toEqual(['Κανονική ημέρα', 'Δεν υπάρχει καταχωρημένη εορτή']);
    expect(dot(21)).toBe('religious_observance');

    page.pickMonth({ year: 2026, month: 10 });
    fixture.detectChanges();
    expect(text('calendar-coverage-notice')).toContain('Δεν υπάρχουν ακόμη δεδομένα εορτολογίου');
  });

  it('opens the picker on the visible month and goes to the month picked, the day kept inside it', async () => {
    await open();
    press('calendar-day-31');
    expect(page.picker()).toBeNull();

    press('calendar-month-label');
    expect(page.picker()).toEqual({ year: 2026, month: 12 });

    page.pickMonth({ year: 2028, month: 2 });
    fixture.detectChanges();
    expect(page.picker()).toBeNull();
    expect(text('calendar-month-label')).toBe('Φεβρουάριος 2028');
    expect(text('calendar-selected-date')).toBe('Τρίτη, 29 Φεβρουαρίου 2028');
  });

  it('names the period where a week has no tone, and offers the Anastasimatarion only where it has one', async () => {
    await open();

    // Holy Week of 2027 (Pascha on 2 May).
    page.pickMonth({ year: 2027, month: 4 });
    fixture.detectChanges();
    press('calendar-day-28');
    expect(text('calendar-tone-name')).toBe('Κυριακή των Βαΐων – Μεγάλη Εβδομάδα: χωρίς ήχο εβδομάδας');
    expect(text('calendar-week-range')).toBe('Εβδομάδα: 25 Απρ 2027 – 1 Μάι 2027');
    expect(find('calendar-open-anastasimatarion')).toBeNull();

    // Bright Week: each day has its own tone.
    page.pickMonth({ year: 2027, month: 5 });
    fixture.detectChanges();
    press('calendar-day-3');
    expect(text('calendar-tone-name')).toBe('Διακαινήσιμος – ήχος ημέρας: Β’ Ήχος');
    expect(find('calendar-open-anastasimatarion')).not.toBeNull();

    // The week of Pentecost (20 June 2027).
    page.pickMonth({ year: 2027, month: 6 });
    fixture.detectChanges();
    press('calendar-day-21');
    expect(text('calendar-tone-name')).toBe('Εβδομάδα της Πεντηκοστής: χωρίς ήχο εβδομάδας');
    expect(find('calendar-open-anastasimatarion')).toBeNull();
  });

  it('opens a reading on the selected day, as the native extras say which', async () => {
    await open();
    await loaded();
    press('calendar-day-26');

    all('calendar-reading')[0].click();
    expect(nav.navigateForward).toHaveBeenCalledTimes(1);
    expect(nav.navigateForward).toHaveBeenCalledWith('/calendar/reading', {
      queryParams: { id: 'ΚΑΤΑ ΛΟΥΚΑΝ-26', date: '2026-12-26' },
    });
  });

  it('opens the Anastasimatarion on the selected week’s mode, as the native extra names it', async () => {
    await open();
    await loaded();

    // The week of 27 September 2026 is in πλ. Δ΄ on the published charts.
    page.pickMonth({ year: 2026, month: 9 });
    fixture.detectChanges();
    press('calendar-day-30');
    press('calendar-open-anastasimatarion');
    expect(nav.navigateForward).toHaveBeenCalledTimes(1);
    expect(nav.navigateForward).toHaveBeenCalledWith('/anastasimatarion', { queryParams: { mode: 'plagal_fourth' } });
  });

  it('takes today again at every press, so the day changes after midnight', async () => {
    await open();
    vi.setSystemTime(new Date(2026, 11, 10, 0, 5));

    press('calendar-day-20');
    expect(day(10).classList.contains('day--today')).toBe(true);
    expect(day(9).classList.contains('day--today')).toBe(false);

    press('calendar-today');
    expect(text('calendar-selected-date')).toBe('Πέμπτη, 10 Δεκεμβρίου 2026');
  });

  const markedToday = () => [...root().querySelectorAll('.day--today')].map((cell) => cell.getAttribute('data-testid'));

  it('marks the real day when the app comes back the next morning, and leaves the selected day', async () => {
    await open();
    press('calendar-day-25');
    vi.setSystemTime(new Date(2026, 11, 10, 8, 0));

    // On the web, Capacitor's `resume` is the page becoming visible; its plugin loads on first use, so the first page
    // of a run may not be listening yet.
    await vi.waitFor(() => {
      document.dispatchEvent(new Event('visibilitychange'));
      fixture.detectChanges();
      expect(markedToday()).toEqual(['calendar-day-10']);
    });
    expect(text('calendar-selected-date')).toBe('Παρασκευή, 25 Δεκεμβρίου 2026');
  });

  it('marks the real day when it is shown again after another page', async () => {
    await open();
    vi.setSystemTime(new Date(2026, 11, 10, 0, 5));

    page.ionViewWillEnter();
    fixture.detectChanges();
    expect(markedToday()).toEqual(['calendar-day-10']);
    expect(text('calendar-selected-date')).toBe('Τετάρτη, 9 Δεκεμβρίου 2026');
  });

  it('does not lose a midnight that falls while it reads the clock', async () => {
    await open();
    vi.useRealTimers();
    // Every reading of this clock is a millisecond after the one before: the first is the last of the 9th.
    let next = new Date(2026, 11, 9, 23, 59, 59, 999).getTime();
    vi.stubGlobal(
      'Date',
      class extends Date {
        constructor(...args: number[]) {
          super(...((args.length ? args : [next++]) as [number]));
        }
      },
    );
    try {
      page.ionViewWillEnter();
      await vi.waitFor(() => {
        fixture.detectChanges();
        expect(markedToday()).toEqual(['calendar-day-10']);
      });
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('moves the mark at every midnight while it is on screen, until it closes', async () => {
    await open();
    vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] });
    vi.setSystemTime(new Date(2026, 11, 9, 23, 59));
    page.ionViewWillEnter();

    vi.advanceTimersByTime(59_999);
    fixture.detectChanges();
    expect(markedToday()).toEqual(['calendar-day-9']);

    vi.advanceTimersByTime(1);
    fixture.detectChanges();
    expect(markedToday()).toEqual(['calendar-day-10']);

    vi.advanceTimersByTime(24 * 60 * 60_000);
    fixture.detectChanges();
    expect(markedToday()).toEqual(['calendar-day-11']);
    expect(text('calendar-selected-date')).toBe('Τετάρτη, 9 Δεκεμβρίου 2026');

    fixture.destroy();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('keeps waiting when the εορτολόγιο cannot be read, as the native screen', async () => {
    const logged = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    await open();

    fail(new Error('unreadable'));
    await settle();

    expect(all('calendar-loading').length).toBe(2);
    expect(text('calendar-tone-name')).toBe('Β’ Ήχος');
    expect(logged).toHaveBeenCalledTimes(1);
    logged.mockRestore();
  });

  it('writes the dates in English when the app is in English', async () => {
    await open('en');
    await loaded();

    expect(text('calendar-month-label')).toBe('December 2026');
    expect(text('calendar-selected-date')).toBe('Wednesday, 9 December 2026');
    expect(text('calendar-week-range')).toBe('Week: 6 Dec 2026 – 12 Dec 2026');
    expect(text('calendar-tone-name')).toBe('Second Mode');
    expect(day(25).getAttribute('aria-label')).toBe('25 December 2026, Public holiday');
    expect(text('calendar-today')).toBe('Today');
  });

  it('draws every icon it names', async () => {
    await open();
    await loaded();
    press('calendar-day-25');

    // The hero's back arrow is Ionic's own.
    const names = [...root().querySelectorAll<HTMLElement & { name?: string }>('ion-icon')]
      .map((icon) => icon.name ?? icon.getAttribute('name'))
      .filter((name) => name !== 'arrow-back');
    expect(names).toEqual(expect.arrayContaining(['md-chevron-left', 'md-today', 'md-expand-more']));
    for (const name of names) expect(Object.keys(MATERIAL_ICONS)).toContain(name);
  });
});
