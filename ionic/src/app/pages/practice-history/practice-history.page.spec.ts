import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { NavController } from '@ionic/angular';
import { TranslocoService } from '@jsverse/transloco';
import { firstValueFrom } from 'rxjs';

import { provideAppTransloco } from '../../i18n/transloco';
import { stubTickingDate } from '../../logic/testing/ticking-date';
import { PRACTICE_LOG_KEY, PracticeLogStore } from '../../practice/practice-log-store';
import { PracticeReminders, REMINDER_ENABLED_KEY, REMINDER_MINUTE_KEY } from '../../practice/practice-reminders';
import type { KeyValueStore } from '../../settings/app-language';
import { MATERIAL_ICONS } from '../../theme/material-icons';

import { PracticeHistoryPage, formatReminderTime } from './practice-history.page';

/** Wednesday 9 December 2026, at noon on the test's clock. */
const TODAY = new Date(2026, 11, 9, 12, 0).getTime();

function log(days: [date: string, sessions: number, minutes: number][]): string {
  return JSON.stringify({
    schemaVersion: 1,
    days: days.map(([date, sessions, minutes]) => ({ date, sessions, minutes })),
  });
}

/** The native `PracticeHistoryActivity` and `PracticeHistoryScreen`, on the page's own state and its template. */
describe('PracticeHistoryPage (native PracticeHistoryActivity, PracticeHistoryScreen)', () => {
  let fixture: ComponentFixture<PracticeHistoryPage>;
  let page: PracticeHistoryPage;
  let data: Record<string, string>;

  async function open(stored: string | null, lang = 'el', get?: KeyValueStore['get']): Promise<void> {
    data = stored === null ? {} : { [PRACTICE_LOG_KEY]: stored };
    TestBed.configureTestingModule({
      imports: [PracticeHistoryPage],
      providers: [
        provideAppTransloco(),
        { provide: NavController, useValue: { back: vi.fn(), navigateRoot: vi.fn() } },
      ],
    });
    const transloco = TestBed.inject(TranslocoService);
    await firstValueFrom(transloco.load(lang));
    transloco.setActiveLang(lang);
    TestBed.inject(PracticeLogStore).useStore({
      get: get ?? (({ key }) => Promise.resolve({ value: key in data ? data[key] : null })),
      set: () => Promise.resolve(),
    });
    fixture = TestBed.createComponent(PracticeHistoryPage);
    page = fixture.componentInstance;
    await enter();
  }

  async function enter(): Promise<void> {
    page.ionViewWillEnter();
    // The read is not a task Angular waits for: a macrotask lets it finish.
    await new Promise((resolve) => setTimeout(resolve));
    fixture.detectChanges();
  }

  function text(testId: string): string {
    return (fixture.nativeElement as HTMLElement).querySelector(`[data-testid="${testId}"]`)?.textContent?.trim() ?? '';
  }

  function bars(): { said: string; label: string; height: string; done: boolean }[] {
    return [...(fixture.nativeElement as HTMLElement).querySelectorAll('[data-testid="history-bar"]')].map((bar) => {
      const fill = bar.querySelector<HTMLElement>('.bar__fill')!;
      return {
        said: bar.querySelector('.sr-only')!.textContent!.trim(),
        label: bar.querySelector('.bar__label')!.textContent!.trim(),
        height: fill.style.height,
        done: fill.classList.contains('bar__fill--done'),
      };
    });
  }

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(TODAY);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('shows the streak, today, the best streak and the last seven days, today last', async () => {
    await open(
      log([
        ['2026-11-20', 1, 5],
        ['2026-11-21', 1, 5],
        ['2026-11-22', 1, 5],
        ['2026-11-23', 1, 5],
        ['2026-12-03', 1, 5],
        ['2026-12-07', 1, 10],
        ['2026-12-08', 2, 12],
        ['2026-12-09', 1, 4],
      ]),
    );

    const root = fixture.nativeElement as HTMLElement;
    expect(text('lesson-title')).toBe('Ιστορικό εξάσκησης');
    expect(root.querySelector('.lesson-hero__subtitle')?.textContent?.trim()).toBe(
      'Οι ημέρες που ολοκλήρωσες το πεντάλεπτο, και μια υπενθύμιση αν τη θέλεις.',
    );
    expect(root.querySelector<HTMLElement & { name: string }>('.lesson-hero__badge ion-icon')?.name).toBe(
      'md-insights',
    );
    expect([...root.querySelectorAll('.lesson-card__title')].map((title) => title.textContent?.trim())).toEqual([
      'Συνέχεια',
      'Οι τελευταίες 7 ημέρες',
    ]);
    expect(text('history-streak-days')).toBe('Συνέχεια ημερών: 3');
    expect(text('history-today')).toBe('Σήμερα: ολοκληρώθηκε');
    expect(text('history-best')).toBe('Καλύτερη συνέχεια: 4');
    // Native: 96 dp × minutes / the week's most, in whole dp; a day with none keeps a 3 dp mark in the outline colour.
    expect(bars()).toEqual([
      { said: 'Πέμπτη — λεπτά: 5', label: 'Πέμ', height: '40px', done: true },
      { said: 'Παρασκευή — λεπτά: 0', label: 'Παρ', height: '3px', done: false },
      { said: 'Σάββατο — λεπτά: 0', label: 'Σάβ', height: '3px', done: false },
      { said: 'Κυριακή — λεπτά: 0', label: 'Κυρ', height: '3px', done: false },
      { said: 'Δευτέρα — λεπτά: 10', label: 'Δευ', height: '80px', done: true },
      { said: 'Τρίτη — λεπτά: 12', label: 'Τρί', height: '96px', done: true },
      { said: 'Τετάρτη — λεπτά: 4', label: 'Τετ', height: '32px', done: true },
    ]);
    expect(text('history-week-total')).toBe('Ημέρες: 4 · Λεπτά: 31');
  });

  it('measures a quiet week against 5 minutes, and keeps yesterday’s streak while today is still open', async () => {
    await open(
      log([
        ['2026-12-06', 1, 1],
        ['2026-12-08', 1, 3],
      ]),
    );

    expect(text('history-streak-days')).toBe('Συνέχεια ημερών: 1');
    expect(text('history-today')).toBe('Σήμερα: όχι ακόμη');
    // 96 × 3 / 5 = 57.6 and 96 × 1 / 5 = 19.2: whole dp cut, as Kotlin's integer division; one minute is brown.
    expect(bars().map((bar) => [bar.height, bar.done])).toEqual([
      ['3px', false],
      ['3px', false],
      ['3px', false],
      ['19px', true],
      ['3px', false],
      ['57px', true],
      ['3px', false],
    ]);
    expect(text('history-week-total')).toBe('Ημέρες: 2 · Λεπτά: 4');
  });

  it('starts at zero with no history', async () => {
    await open(null);

    expect(text('history-streak-days')).toBe('Συνέχεια ημερών: 0');
    expect(text('history-today')).toBe('Σήμερα: όχι ακόμη');
    expect(text('history-best')).toBe('Καλύτερη συνέχεια: 0');
    expect(bars().every((bar) => bar.height === '3px' && !bar.done)).toBe(true);
    expect(text('history-week-total')).toBe('Ημέρες: 0 · Λεπτά: 0');
  });

  it('names the days in the app’s language', async () => {
    await open(log([['2026-12-09', 1, 4]]), 'en');

    expect(text('lesson-title')).toBe('Practice history');
    expect(bars().map((bar) => bar.label)).toEqual(['Thu', 'Fri', 'Sat', 'Sun', 'Mon', 'Tue', 'Wed']);
    expect(bars()[6].said).toBe('Wednesday — minutes: 4');
  });

  it('names each day the same in any time zone', async () => {
    const zone = process.env['TZ'];
    // 11 hours behind UTC: a day's UTC midnight is still the day before here.
    process.env['TZ'] = 'Pacific/Pago_Pago';
    vi.setSystemTime(Date.UTC(2026, 11, 9, 12));
    try {
      await open(log([['2026-12-09', 1, 4]]));

      expect(bars().map((bar) => bar.label)).toEqual(['Πέμ', 'Παρ', 'Σάβ', 'Κυρ', 'Δευ', 'Τρί', 'Τετ']);
      expect(bars()[6].said).toBe('Τετάρτη — λεπτά: 4');
    } finally {
      if (zone === undefined) delete process.env['TZ'];
      else process.env['TZ'] = zone;
    }
  });

  it('reads the history again on every return, as the native onResume', async () => {
    await open(null);
    data[PRACTICE_LOG_KEY] = log([['2026-12-09', 1, 5]]);

    await enter();

    expect(text('history-streak-days')).toBe('Συνέχεια ημερών: 1');
    expect(text('history-today')).toBe('Σήμερα: ολοκληρώθηκε');
  });

  it('reads it again when the app comes back to the front, and stops listening once the page is gone', async () => {
    const reads = vi.fn();
    await open(null, 'el', ({ key }) => {
      reads();
      return Promise.resolve({ value: key in data ? data[key] : null });
    });
    // The listener is added once the App plugin has loaded.
    await new Promise((resolve) => setTimeout(resolve, 50));
    data[PRACTICE_LOG_KEY] = log([['2026-12-09', 1, 5]]);

    // On the web, Capacitor's `resume` is the page becoming visible.
    document.dispatchEvent(new Event('visibilitychange'));
    await new Promise((resolve) => setTimeout(resolve));
    fixture.detectChanges();
    expect(text('history-streak-days')).toBe('Συνέχεια ημερών: 1');

    const before = reads.mock.calls.length;
    fixture.destroy();
    await new Promise((resolve) => setTimeout(resolve, 50));
    document.dispatchEvent(new Event('visibilitychange'));
    await new Promise((resolve) => setTimeout(resolve));
    expect(reads.mock.calls.length).toBe(before);
  });

  it('moves to the new day at midnight while it is on screen, until it closes', async () => {
    await open(
      log([
        ['2026-12-08', 1, 5],
        ['2026-12-09', 1, 5],
      ]),
    );
    vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] });
    vi.setSystemTime(new Date(2026, 11, 9, 23, 59));
    page.ionViewWillEnter();

    await vi.advanceTimersByTimeAsync(59_999);
    fixture.detectChanges();
    expect(text('history-today')).toBe('Σήμερα: ολοκληρώθηκε');
    expect(bars().at(-1)?.label).toBe('Τετ');

    await vi.advanceTimersByTimeAsync(1);
    fixture.detectChanges();
    expect(text('history-today')).toBe('Σήμερα: όχι ακόμη');
    expect(text('history-streak-days')).toBe('Συνέχεια ημερών: 2');
    expect(bars().at(-1)?.label).toBe('Πέμ');

    fixture.destroy();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('does not lose a midnight that falls while it reads the clock', async () => {
    await open(log([['2026-12-09', 1, 5]]));
    vi.useRealTimers();
    stubTickingDate(new Date(2026, 11, 9, 23, 59, 59, 999));
    try {
      page.ionViewWillEnter();
      await vi.waitFor(() => {
        fixture.detectChanges();
        expect(text('history-today')).toBe('Σήμερα: όχι ακόμη');
      });
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('keeps the figures shown when a later read fails', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    let fail = false;
    await open(log([['2026-12-09', 1, 5]]), 'el', ({ key }) =>
      fail ? Promise.reject(new Error('unreadable')) : Promise.resolve({ value: key in data ? data[key] : null }),
    );
    fail = true;

    await enter();

    expect(error).toHaveBeenCalledTimes(1);
    expect(text('history-streak-days')).toBe('Συνέχεια ημερών: 1');
  });

  it('shows no figures it could not read', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    await open(null, 'el', () => Promise.reject(new Error('unreadable')));

    expect(error).toHaveBeenCalledWith('The practice history could not be read.', expect.any(Error));
    expect(text('history-streak')).toBe('');
    expect(text('lesson-title')).toBe('Ιστορικό εξάσκησης');
  });

  it('draws the native Insights icon', () => {
    expect(MATERIAL_ICONS['md-insights']).toBe(
      "data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'><path d='M21 8c-1.45 " +
        '0-2.26 1.44-1.93 2.51l-3.55 3.56c-.3-.09-.74-.09-1.04 0l-2.55-2.55C12.27 10.45 11.46 9 10 9c-1.45 0-2.27 ' +
        '1.44-1.93 2.52l-4.56 4.55C2.44 15.74 1 16.55 1 18c0 1.1.9 2 2 2 1.45 0 2.26-1.44 1.93-2.51l4.55-4.56c.3.09' +
        '.74.09 1.04 0l2.55 2.55C12.73 16.55 13.54 18 15 18c1.45 0 2.27-1.44 1.93-2.52l3.56-3.55c1.07.33 2.51-.48 ' +
        "2.51-1.93 0-1.1-.9-2-2-2z'/><path d='m15 9 .94-2.07L18 6l-2.06-.93L15 3l-.92 2.07L12 6l2.08.93zM3.5 11 4 " +
        "9l2-.5L4 8l-.5-2L3 8l-2 .5L3 9z'/></svg>",
    );
  });
});

/** The native reminder card of `PracticeHistoryScreen` and its handlers in `PracticeHistoryActivity` (PR 9). */
describe('PracticeHistoryPage reminder card', () => {
  let fixture: ComponentFixture<PracticeHistoryPage>;
  let page: PracticeHistoryPage;
  let reminders: PracticeReminders;
  let settings: Record<string, string>;
  let canShow: boolean;
  let is24Hour: boolean | undefined;

  async function open(values: Record<string, string> = {}, lang = 'el'): Promise<void> {
    settings = { ...values };
    TestBed.configureTestingModule({
      imports: [PracticeHistoryPage],
      providers: [provideAppTransloco(), { provide: NavController, useValue: { back: vi.fn() } }],
    });
    const transloco = TestBed.inject(TranslocoService);
    await firstValueFrom(transloco.load(lang));
    transloco.setActiveLang(lang);
    TestBed.inject(PracticeLogStore).useStore({
      get: () => Promise.resolve({ value: null }),
      set: () => Promise.resolve(),
    });
    reminders = TestBed.inject(PracticeReminders);
    const store: KeyValueStore = {
      get: ({ key }) => Promise.resolve({ value: key in settings ? settings[key] : null }),
      set: ({ key, value }) => {
        settings[key] = value;
        return Promise.resolve();
      },
    };
    reminders.useStores(store, { get: () => Promise.resolve({ value: null }), set: () => Promise.resolve() });
    vi.spyOn(reminders, 'canShow').mockImplementation(() => Promise.resolve(canShow));
    vi.spyOn(reminders, 'is24Hour').mockImplementation(() => Promise.resolve(is24Hour));
    vi.spyOn(reminders, 'plan').mockResolvedValue();
    fixture = TestBed.createComponent(PracticeHistoryPage);
    page = fixture.componentInstance;
    page.ionViewWillEnter();
    await settle();
  }

  async function settle(): Promise<void> {
    await new Promise((resolve) => setTimeout(resolve));
    fixture.detectChanges();
  }

  function el<T extends HTMLElement = HTMLElement>(testId: string): T | null {
    return (fixture.nativeElement as HTMLElement).querySelector<T>(`[data-testid="${testId}"]`);
  }

  function text(testId: string): string {
    return el(testId)?.textContent?.trim().replace(/\s+/g, ' ') ?? '';
  }

  beforeEach(() => {
    canShow = true;
    is24Hour = undefined;
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('shows the switch off, the time 19:00 and the note, as the native card first does', async () => {
    await open();

    expect(text('history-reminder')).toContain('Υπενθύμιση');
    expect(text('history-reminder-switch')).toBe('Υπενθύμισέ μου αν δεν έχω εξασκηθεί');
    expect(el<HTMLIonToggleElement>('history-reminder-switch')!.checked).toBe(false);
    expect(text('history-reminder-time')).toBe('Ώρα: 7:00 μ.μ.');
    expect(text('history-reminder-change')).toBe('Αλλαγή ώρας');
    expect(el<HTMLInputElement>('history-reminder-input')!.value).toBe('19:00');
    expect(text('history-reminder-note')).toBe(
      'Κοντά σε αυτή την ώρα, και μόνο αν δεν έχεις ολοκληρώσει ακόμη το πεντάλεπτο της ημέρας.',
    );
    expect(el('history-reminder-blocked')).toBeNull();
    expect(el('history-reminder-settings')).toBeNull();
  });

  it('writes the stored time as the phone does: in 24 hours, else with π.μ./μ.μ., in the language shown', async () => {
    await open({ [REMINDER_ENABLED_KEY]: 'true', [REMINDER_MINUTE_KEY]: '1305' });
    expect(el<HTMLIonToggleElement>('history-reminder-switch')!.checked).toBe(true);
    expect(text('history-reminder-time')).toBe('Ώρα: 9:45 μ.μ.');
    expect(el<HTMLInputElement>('history-reminder-input')!.value).toBe('21:45');

    is24Hour = true;
    settings[REMINDER_MINUTE_KEY] = '425';
    page.ionViewWillEnter();
    await settle();
    expect(text('history-reminder-time')).toBe('Ώρα: 07:05');

    is24Hour = false;
    page.ionViewWillEnter();
    await settle();
    expect(text('history-reminder-time')).toBe('Ώρα: 7:05 π.μ.');
  });

  it('formats times as the native formatTime', () => {
    const at = { hour: 19, minute: 0 };
    expect(formatReminderTime(at, 'el', false)).toBe('7:00 μ.μ.');
    expect(formatReminderTime(at, 'en', false)).toBe('7:00 PM');
    expect(formatReminderTime(at, 'el', true)).toBe('19:00');
    expect(formatReminderTime({ hour: 0, minute: 5 }, 'en', true)).toBe('00:05');
    expect(formatReminderTime({ hour: 0, minute: 5 }, 'en', false)).toBe('12:05 AM');
  });

  it('says why a reminder that is on cannot show, and opens the notification settings', async () => {
    canShow = false;
    await open();
    expect(el('history-reminder-blocked')).toBeNull();

    settings[REMINDER_ENABLED_KEY] = 'true';
    page.ionViewWillEnter();
    await settle();
    expect(text('history-reminder-blocked')).toBe(
      'Οι ειδοποιήσεις της εφαρμογής είναι κλειστές, οπότε η υπενθύμιση δεν θα φαίνεται.',
    );
    const open$ = vi.spyOn(reminders, 'openNotificationSettings').mockImplementation(() => undefined);
    el('history-reminder-settings')!.click();
    expect(open$).toHaveBeenCalledOnce();
    expect(text('history-reminder-settings')).toBe('Ρυθμίσεις ειδοποιήσεων');
  });

  it('switching on stores it, then reads the card again after the permission’s answer', async () => {
    await open();
    canShow = false;
    const setEnabled = vi.spyOn(reminders, 'setEnabled');

    el('history-reminder-switch')!.dispatchEvent(new CustomEvent('ionChange', { detail: { checked: true } }));
    await settle();

    expect(setEnabled).toHaveBeenCalledWith(true);
    expect(settings[REMINDER_ENABLED_KEY]).toBe('true');
    expect(el('history-reminder-blocked')).not.toBeNull();

    el('history-reminder-switch')!.dispatchEvent(new CustomEvent('ionChange', { detail: { checked: false } }));
    await settle();
    expect(settings[REMINDER_ENABLED_KEY]).toBe('false');
    expect(el('history-reminder-blocked')).toBeNull();
  });

  it('the switch shows its new state at once, while the prompt and the save are still running', async () => {
    await open();
    let saved!: () => void;
    vi.spyOn(reminders, 'setEnabled').mockImplementation(() => new Promise<void>((resolve) => (saved = resolve)));

    el('history-reminder-switch')!.dispatchEvent(new CustomEvent('ionChange', { detail: { checked: true } }));
    fixture.detectChanges();

    expect(page.reminder()?.enabled).toBe(true);
    expect(el<HTMLIonToggleElement>('history-reminder-switch')!.checked).toBe(true);
    saved();
    await settle();
  });

  it('a switch that cannot be saved is logged, and the card shows what is stored', async () => {
    await open();
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    vi.spyOn(reminders, 'setEnabled').mockRejectedValue(new Error('full'));

    await page.setReminder(true);
    fixture.detectChanges();

    expect(error).toHaveBeenCalledWith('The practice reminder could not be saved.', expect.any(Error));
    expect(el<HTMLIonToggleElement>('history-reminder-switch')!.checked).toBe(false);
  });

  it('opens the phone’s time picker from «Αλλαγή ώρας», and a picked time is stored and shown', async () => {
    await open();
    const input = el<HTMLInputElement>('history-reminder-input')!;
    const showPicker = vi.fn();
    input.showPicker = showPicker;

    el('history-reminder-change')!.click();
    expect(showPicker).toHaveBeenCalledOnce();

    input.value = '06:30';
    input.dispatchEvent(new Event('change'));
    await settle();
    expect(settings[REMINDER_MINUTE_KEY]).toBe('390');
    expect(text('history-reminder-time')).toBe('Ώρα: 6:30 π.μ.');
    expect(input.value).toBe('06:30');
  });

  it('where showPicker fails, a tap on the input opens it', async () => {
    await open();
    const input = el<HTMLInputElement>('history-reminder-input')!;
    input.showPicker = () => {
      throw new DOMException('not allowed', 'NotAllowedError');
    };
    const click = vi.spyOn(input, 'click');
    const focus = vi.spyOn(input, 'focus');

    page.pickTime();

    expect(focus).toHaveBeenCalledOnce();
    expect(click).toHaveBeenCalledOnce();
  });

  it('on iOS, whose showPicker opens nothing, «Αλλαγή ώρας» focuses the input, which opens the time wheel', async () => {
    await open();
    reminders.platform = 'ios';
    const input = el<HTMLInputElement>('history-reminder-input')!;
    const showPicker = vi.fn();
    input.showPicker = showPicker;
    const focus = vi.spyOn(input, 'focus');

    el('history-reminder-change')!.click();

    expect(focus).toHaveBeenCalledOnce();
    expect(showPicker).not.toHaveBeenCalled();
  });

  it('on Android, «Αλλαγή ώρας» opens the native clock dialog on the stored time, and stores what is picked (B-HIST-08)', async () => {
    await open({ [REMINDER_MINUTE_KEY]: '1305' });
    reminders.platform = 'android';
    const input = el<HTMLInputElement>('history-reminder-input')!;
    const showPicker = vi.fn();
    input.showPicker = showPicker;
    const pickTime = vi.spyOn(reminders, 'pickTime').mockResolvedValue({ hour: 6, minute: 30 });

    await page.pickTime();
    await settle();

    expect(pickTime).toHaveBeenCalledWith({ hour: 21, minute: 45 });
    expect(showPicker).not.toHaveBeenCalled();
    expect(settings[REMINDER_MINUTE_KEY]).toBe('390');
    expect(text('history-reminder-time')).toBe('Ώρα: 6:30 π.μ.');
  });

  it('on Android, a dialog closed without a time changes nothing, and a second quick tap opens no second dialog', async () => {
    await open({ [REMINDER_MINUTE_KEY]: '1305' });
    reminders.platform = 'android';
    const setTime = vi.spyOn(reminders, 'setTime');
    let close: (time: null) => void = () => undefined;
    const pickTime = vi
      .spyOn(reminders, 'pickTime')
      .mockImplementation(() => new Promise((resolve) => (close = resolve)));

    const first = page.pickTime();
    await page.pickTime();
    close(null);
    await first;
    await settle();

    expect(pickTime).toHaveBeenCalledOnce();
    expect(setTime).not.toHaveBeenCalled();
    expect(text('history-reminder-time')).toBe('Ώρα: 9:45 μ.μ.');
  });

  it('a cleared time keeps the reminder’s own, and the picker opens on it again', async () => {
    await open({ [REMINDER_MINUTE_KEY]: '1305' });
    const setTime = vi.spyOn(reminders, 'setTime');
    const input = el<HTMLInputElement>('history-reminder-input')!;

    input.value = '';
    input.dispatchEvent(new Event('change'));
    await settle();

    expect(setTime).not.toHaveBeenCalled();
    expect(input.value).toBe('21:45');
    expect(text('history-reminder-time')).toBe('Ώρα: 9:45 μ.μ.');
  });
});
