import { type WritableSignal, signal } from '@angular/core';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { NavController } from '@ionic/angular';
import { TranslocoService } from '@jsverse/transloco';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { firstValueFrom } from 'rxjs';

import { AnastasimatarionCatalog } from '../../anastasimatarion/anastasimatarion-catalog';
import { HymnRecordings } from '../../anastasimatarion/hymn-recordings';
import { provideAppTransloco } from '../../i18n/transloco';
import {
  ANASTASIMATARION_ASSET_NAME,
  type HymnCatalog,
  type HymnMode,
  parseAnastasimatarionCatalog,
} from '../../logic/anastasimatarion/catalog';
import { stubTickingDate } from '../../logic/testing/ticking-date';

import { AnastasimatarionPage } from './anastasimatarion.page';

const CATALOG = parseAnastasimatarionCatalog(
  readFileSync(resolve(process.cwd(), 'src/assets/datasets', ANASTASIMATARION_ASSET_NAME), 'utf8'),
);

const FOLDER = 'content://tree/root';

/** The native `AnastasimatarionActivity`, its view model and `AnastasimatarionScreen`, on the page's state and template. */
describe('AnastasimatarionPage (native AnastasimatarionActivity, AnastasimatarionScreen)', () => {
  let fixture: ComponentFixture<AnastasimatarionPage>;
  let page: AnastasimatarionPage;
  let nav: {
    back: ReturnType<typeof vi.fn>;
    navigateRoot: ReturnType<typeof vi.fn>;
    navigateForward: ReturnType<typeof vi.fn>;
  };
  /** Each count request, answered by [answer]. */
  let requests: { folder: string; mode: string; answer: (counts: ReadonlyMap<string, number> | undefined) => void }[];
  let recordings: {
    version: WritableSignal<number>;
    saves: WritableSignal<number>;
    folder: ReturnType<typeof vi.fn<() => Promise<string | null | undefined>>>;
    readable: ReturnType<typeof vi.fn<(folder: string) => boolean>>;
    scan: ReturnType<typeof vi.fn<(folder: string) => Promise<void>>>;
  };
  let read: { resolve: (catalog: HymnCatalog) => void; reject: (error: Error) => void };

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    // A Wednesday evening in the week of Βαρύς (20 September 2026).
    vi.setSystemTime(new Date(2026, 8, 23, 18, 0));
    recordings = {
      version: signal(0),
      saves: signal(0),
      folder: vi.fn(() => Promise.resolve(FOLDER)),
      readable: vi.fn(() => true),
      scan: vi.fn(() => Promise.resolve()),
    };
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  /** Opens the page as the given route opens it, while the catalog is still being read. */
  async function open(params: { mode?: string } = {}): Promise<void> {
    nav = { back: vi.fn(), navigateRoot: vi.fn(), navigateForward: vi.fn() };
    requests = [];
    TestBed.configureTestingModule({
      imports: [AnastasimatarionPage],
      providers: [
        provideAppTransloco(),
        { provide: NavController, useValue: nav },
        {
          provide: HymnRecordings,
          useValue: {
            ...recordings,
            countsForMode: (folder: string, mode: HymnMode) =>
              new Promise<ReadonlyMap<string, number> | undefined>((answer) =>
                requests.push({ folder, mode: mode.key, answer }),
              ),
          },
        },
      ],
    });
    const transloco = TestBed.inject(TranslocoService);
    await firstValueFrom(transloco.load('el'));
    TestBed.inject(AnastasimatarionCatalog).useReader(
      () =>
        new Promise((resolve, reject) => {
          read = { resolve, reject };
        }),
    );
    fixture = TestBed.createComponent(AnastasimatarionPage);
    page = fixture.componentInstance;
    if (params.mode !== undefined) fixture.componentRef.setInput('mode', params.mode);
    show();
    await settle();
  }

  /** Ionic calls both each time the page is shown, the first one too. */
  function show(): void {
    page.ionViewWillEnter();
    page.ionViewDidEnter();
  }

  /** The reads are not tasks Angular waits for: a macrotask lets them finish. */
  async function settle(): Promise<void> {
    await new Promise((done) => setTimeout(done));
    fixture.detectChanges();
  }

  async function loaded(): Promise<void> {
    read.resolve(CATALOG);
    await settle();
  }

  async function answer(index: number, counts: [string, number][] | undefined): Promise<void> {
    requests[index].answer(counts && new Map(counts));
    await settle();
  }

  /** A scan that wrote the index has ended. */
  async function scanEnds(): Promise<void> {
    recordings.version.update((version) => version + 1);
    await settle();
  }

  const root = () => fixture.nativeElement as HTMLElement;
  const find = (testId: string) => root().querySelector<HTMLElement>(`[data-testid="${testId}"]`);
  const text = (testId: string) => find(testId)?.textContent?.replace(/\s+/g, ' ').trim() ?? '';
  const pressedModes = () =>
    [...root().querySelectorAll('[data-mode]')]
      .filter((chip) => chip.getAttribute('aria-pressed') === 'true')
      .map((chip) => chip.getAttribute('data-mode'));

  function press(testId: string): void {
    find(testId)!.click();
    fixture.detectChanges();
  }

  it('opens on the mode of the week, named by its badge, with the eight modes in the cycle’s order', async () => {
    await open();
    expect([...root().querySelectorAll('[data-mode]')].map((chip) => chip.textContent?.trim())).toEqual([
      'Α’ Ήχος',
      'Β’ Ήχος',
      'Γ’ Ήχος',
      'Δ’ Ήχος',
      'Πλάγιος του Α’',
      'Πλάγιος του Β’',
      'Βαρύς',
      'Πλάγιος του Δ’',
    ]);
    expect(pressedModes()).toEqual(['varys']);
    expect(text('anastasimatarion-week-mode')).toBe('Ήχος της εβδομάδας: Βαρύς');
    expect(find('anastasimatarion-shown-mode')).toBeNull();
  });

  it('opens on the mode the calendar asks for, and says which mode is shown when the badge names another', async () => {
    await open({ mode: 'plagal_fourth' });
    expect(pressedModes()).toEqual(['plagal_fourth']);
    expect(text('anastasimatarion-shown-mode')).toBe('Δείχνει: Πλάγιος του Δ’');
    expect(text('anastasimatarion-week-mode')).toBe('Ήχος της εβδομάδας: Βαρύς');

    // Back to the badge's mode: nothing to tell apart.
    press('anastasimatarion-mode-varys');
    expect(find('anastasimatarion-shown-mode')).toBeNull();
  });

  it('ignores a mode the calendar cannot have asked for', async () => {
    await open({ mode: 'Varys' });
    expect(pressedModes()).toEqual(['varys']);
  });

  it('opens on the first mode with no badge in a week without a tone', async () => {
    vi.setSystemTime(new Date(2026, 3, 8, 18, 0)); // Holy Wednesday
    await open();
    expect(pressedModes()).toEqual(['first']);
    expect(find('anastasimatarion-week-mode')).toBeNull();
    expect(find('anastasimatarion-shown-mode')).toBeNull();
  });

  it('names tonight’s vespers tone from Saturday noon, and the tone of the day in Bright Week', async () => {
    vi.setSystemTime(new Date(2026, 8, 26, 12, 0));
    await open();
    expect(pressedModes()).toEqual(['plagal_fourth']);
    expect(text('anastasimatarion-week-mode')).toBe('Από τον εσπερινό απόψε: Πλάγιος του Δ’');
    TestBed.resetTestingModule();

    vi.setSystemTime(new Date(2026, 3, 14, 10, 0));
    await open();
    expect(pressedModes()).toEqual(['third']);
    expect(text('anastasimatarion-week-mode')).toBe('Ήχος της ημέρας: Γ’ Ήχος');
  });

  it('shows the mode’s three services, each group and each hymn with its code and note', async () => {
    await open({ mode: 'first' });
    expect(find('anastasimatarion-service-vespers')).toBeNull();
    await loaded();

    const services = [...root().querySelectorAll('[data-testid^="anastasimatarion-service-"]')];
    expect(services.map((card) => card.querySelector('h2')?.textContent?.trim())).toEqual([
      'Εσπερινός',
      'Όρθρος',
      'Θεία Λειτουργία',
    ]);
    expect(text('anastasimatarion-group-kekragarion')).toBe('Κύριε ἐκέκραξα');
    const parts = (code: string) =>
      [...find(`anastasimatarion-hymn-${code}`)!.querySelectorAll('.hymn__code, .hymn__incipit, .hymn__note')].map(
        (part) => part.textContent?.trim(),
      );
    expect(parts('01')).toEqual(['01', 'Κύριε ἐκέκραξα πρὸς σέ, εἰσάκουσόν μου', 'Ψαλμός 140']);
    expect(parts('02')).toEqual(['02', 'Τὰς ἑσπερινὰς ἡμῶν εὐχάς']);
    const heirmoi = find('anastasimatarion-service-orthros')!.querySelectorAll('.hymn__note');
    expect([...heirmoi].map((note) => note.textContent?.trim())).toContain('Ωδή α΄');
    expect(root().querySelectorAll('.hymn')).toHaveLength(45);
  });

  it('counts the recordings of the shown mode and drops an answer for a mode no longer shown', async () => {
    await open({ mode: 'first' });
    await loaded();
    expect(requests.map(({ folder, mode }) => [folder, mode])).toEqual([[FOLDER, 'first']]);
    await answer(0, [['02', 3]]);

    expect(text('anastasimatarion-count-02')).toBe('3');
    expect(find('anastasimatarion-count-02')!.getAttribute('aria-label')).toBe('Ηχογραφήσεις: 3');
    expect(find('anastasimatarion-count-01')).toBeNull();
    expect(find('anastasimatarion-no-folder')).toBeNull();

    // Another mode clears the counts at once and asks for its own.
    press('anastasimatarion-mode-second');
    expect(find('anastasimatarion-count-02')).toBeNull();
    press('anastasimatarion-mode-third');
    expect(requests.map((request) => request.mode)).toEqual(['first', 'second', 'third']);
    await answer(2, [['04', 2]]);
    expect(text('anastasimatarion-count-04')).toBe('2');

    // A late answer for the mode left meanwhile changes nothing.
    await answer(1, [['05', 1]]);
    expect(find('anastasimatarion-count-05')).toBeNull();
    expect(text('anastasimatarion-count-04')).toBe('2');

    // The chip already chosen asks for nothing.
    press('anastasimatarion-mode-third');
    expect(requests).toHaveLength(3);
  });

  it('counts again when the scan ends, for the mode then on screen', async () => {
    let end: () => void = () => undefined;
    recordings.scan.mockImplementation(() => new Promise<void>((resolve) => (end = resolve)));
    await open({ mode: 'first' });
    await loaded();
    // The index is still empty, and the mode changes before the scan has filled it.
    await answer(0, []);
    press('anastasimatarion-mode-second');
    await answer(1, []);
    expect(root().querySelectorAll('.badge')).toHaveLength(0);

    end();
    await scanEnds();
    expect(requests.map((request) => request.mode)).toEqual(['first', 'second', 'second']);
    await answer(2, [['04', 2]]);
    expect(text('anastasimatarion-count-04')).toBe('2');
  });

  it('scans the folder when it opens and on coming back, not for another mode', async () => {
    await open({ mode: 'first' });
    await loaded();
    press('anastasimatarion-mode-second');
    press('anastasimatarion-mode-third');
    await settle();
    expect(recordings.scan.mock.calls).toEqual([[FOLDER]]);

    show();
    await settle();
    expect(recordings.scan.mock.calls).toEqual([[FOLDER], [FOLDER]]);
  });

  it('tells how to keep recordings per hymn while there is no recordings folder', async () => {
    recordings.folder.mockResolvedValue(null);
    await open();
    await loaded();
    expect(text('anastasimatarion-no-folder')).toBe(
      'Για να κρατάς ηχογραφήσεις ανά ύμνο, διάλεξε πρώτα φάκελο στη σελίδα «Ηχογραφήσεις».',
    );
    expect(requests).toHaveLength(0);
    expect(recordings.scan).not.toHaveBeenCalled();

    // A folder chosen on «Ηχογραφήσεις», then back here.
    recordings.folder.mockResolvedValue(FOLDER);
    show();
    await settle();
    expect(find('anastasimatarion-no-folder')).toBeNull();
    expect(requests).toHaveLength(1);
  });

  it('asks for no folder before it has looked for one, nor while it scans the one there is', async () => {
    let found: (folder: string) => void = () => undefined;
    recordings.folder.mockReturnValue(new Promise((resolve) => (found = resolve)));
    recordings.scan.mockReturnValue(new Promise(() => undefined));
    await open();
    await loaded();
    expect(root().querySelectorAll('.hymn').length).toBeGreaterThan(0);
    expect(find('anastasimatarion-no-folder')).toBeNull();

    found(FOLDER);
    await settle();
    expect(recordings.scan).toHaveBeenCalledTimes(1);
    expect(find('anastasimatarion-no-folder')).toBeNull();
  });

  it('has no folder, and no counts, when the folder cannot be read now, until a scan reads it', async () => {
    let end: () => void = () => undefined;
    recordings.scan.mockImplementation(() => new Promise<void>((resolve) => (end = resolve)));
    await open({ mode: 'first' });
    await loaded();
    await answer(0, [['02', 3]]);
    expect(text('anastasimatarion-count-02')).toBe('3');

    recordings.readable.mockReturnValue(false);
    end();
    await settle();
    expect(find('anastasimatarion-count-02')).toBeNull();
    expect(find('anastasimatarion-no-folder')).not.toBeNull();

    // Back at once: it is scanned again, and until that ends the page says the same, with no old counts.
    show();
    await settle();
    expect(recordings.scan).toHaveBeenCalledTimes(2);
    expect(find('anastasimatarion-no-folder')).not.toBeNull();
    expect(requests).toHaveLength(1);

    recordings.readable.mockReturnValue(true);
    end();
    await settle();
    expect(find('anastasimatarion-no-folder')).toBeNull();
    await answer(1, [['02', 4]]);
    expect(text('anastasimatarion-count-02')).toBe('4');
  });

  it('keeps what it shows when the folder cannot be checked', async () => {
    recordings.folder.mockResolvedValueOnce(undefined);
    await open({ mode: 'first' });
    await loaded();
    expect(find('anastasimatarion-no-folder')).toBeNull();
    expect(recordings.scan).not.toHaveBeenCalled();

    show();
    await settle();
    await answer(0, [['02', 3]]);
    recordings.folder.mockResolvedValueOnce(undefined);
    show();
    await settle();
    expect(text('anastasimatarion-count-02')).toBe('3');
    expect(find('anastasimatarion-no-folder')).toBeNull();
    expect(recordings.scan).toHaveBeenCalledTimes(1);
  });

  it('drops the folder of an older look that answers after a newer one', async () => {
    let late: (folder: string | null) => void = () => undefined;
    recordings.folder.mockReturnValueOnce(new Promise((resolve) => (late = resolve)));
    await open({ mode: 'first' });
    await loaded();
    show();
    await settle();
    expect(page.recordingsFolder()).toBe(FOLDER);

    late(null);
    await settle();
    expect(page.recordingsFolder()).toBe(FOLDER);
  });

  it('says the catalog could not be loaded, and shows no hymns', async () => {
    await open();
    read.reject(new Error('gone'));
    await settle();
    expect(text('anastasimatarion-load-failed')).toBe('Δεν ήταν δυνατή η φόρτωση του καταλόγου των ύμνων.');
    expect(find('anastasimatarion-no-folder')).toBeNull();
    expect(root().querySelectorAll('.hymn')).toHaveLength(0);
    expect(requests).toHaveLength(0);
  });

  it('moves the badge with the clock on coming back to the page, keeping the mode on screen', async () => {
    vi.setSystemTime(new Date(2026, 8, 26, 11, 0));
    await open({ mode: 'first' });
    await loaded();
    expect(text('anastasimatarion-week-mode')).toBe('Ήχος της εβδομάδας: Βαρύς');

    vi.setSystemTime(new Date(2026, 8, 26, 13, 0));
    show();
    fixture.detectChanges();
    expect(text('anastasimatarion-week-mode')).toBe('Από τον εσπερινό απόψε: Πλάγιος του Δ’');
    expect(pressedModes()).toEqual(['first']);
  });

  it('does the same when the app comes back to the front, until the page closes', async () => {
    vi.setSystemTime(new Date(2026, 8, 26, 11, 0));
    await open({ mode: 'first' });
    await loaded();
    expect(recordings.scan).toHaveBeenCalledTimes(1);

    vi.setSystemTime(new Date(2026, 8, 26, 13, 0));
    // On the web, Capacitor's `resume` is the page becoming visible.
    document.dispatchEvent(new Event('visibilitychange'));
    await settle();
    expect(text('anastasimatarion-week-mode')).toBe('Από τον εσπερινό απόψε: Πλάγιος του Δ’');
    expect(pressedModes()).toEqual(['first']);
    expect(recordings.scan).toHaveBeenCalledTimes(2);

    fixture.destroy();
    await new Promise((done) => setTimeout(done, 50));
    document.dispatchEvent(new Event('visibilitychange'));
    await new Promise((done) => setTimeout(done));
    expect(recordings.folder).toHaveBeenCalledTimes(2);
  });

  it('moves the badge at the vespers hour and at midnight while the page is open, until it closes', async () => {
    await open({ mode: 'first' });
    await loaded();
    const scans = recordings.scan.mock.calls.length;
    vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] });
    vi.setSystemTime(new Date(2026, 8, 26, 11, 59));
    page.ionViewWillEnter();

    await vi.advanceTimersByTimeAsync(59_999);
    fixture.detectChanges();
    expect(text('anastasimatarion-week-mode')).toBe('Ήχος της εβδομάδας: Βαρύς');

    await vi.advanceTimersByTimeAsync(1);
    fixture.detectChanges();
    expect(text('anastasimatarion-week-mode')).toBe('Από τον εσπερινό απόψε: Πλάγιος του Δ’');

    await vi.advanceTimersByTimeAsync(12 * 60 * 60_000);
    fixture.detectChanges();
    expect(text('anastasimatarion-week-mode')).toBe('Ήχος της εβδομάδας: Πλάγιος του Δ’');
    expect(pressedModes()).toEqual(['first']);
    // The clock moves the badge alone: only the entry has scanned the folder again.
    expect(recordings.scan).toHaveBeenCalledTimes(scans + 1);

    fixture.destroy();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('does not lose a vespers hour that falls while it reads the clock', async () => {
    await open();
    await loaded();
    vi.useRealTimers();
    stubTickingDate(new Date(2026, 8, 26, 11, 59, 59, 999));
    try {
      page.ionViewWillEnter();
      await vi.waitFor(() => {
        fixture.detectChanges();
        expect(text('anastasimatarion-week-mode')).toBe('Από τον εσπερινό απόψε: Πλάγιος του Δ’');
      });
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('waits under another page: the app coming back scans nothing until the page is shown again', async () => {
    await open();
    await loaded();
    expect(recordings.scan).toHaveBeenCalledTimes(1);

    page.ionViewDidLeave();
    document.dispatchEvent(new Event('visibilitychange'));
    await settle();
    expect(recordings.scan).toHaveBeenCalledTimes(1);

    show();
    await settle();
    expect(recordings.scan).toHaveBeenCalledTimes(2);
  });

  it('waits under another page too after a swipe back to it that was let go of', async () => {
    await open();
    await loaded();
    page.ionViewDidLeave();
    // The swipe begins: the page is about to be shown, and never is.
    page.ionViewWillEnter();
    await settle();
    expect(recordings.scan).toHaveBeenCalledTimes(2);

    document.dispatchEvent(new Event('visibilitychange'));
    await settle();
    expect(recordings.scan).toHaveBeenCalledTimes(2);
  });

  it('keeps the counts when they cannot be read again, and drops them with their folder', async () => {
    await open({ mode: 'first' });
    await loaded();
    await answer(0, [['02', 3]]);
    await scanEnds();
    await answer(1, undefined);
    expect(text('anastasimatarion-count-02')).toBe('3');

    recordings.folder.mockResolvedValue('content://tree/other');
    show();
    await settle();
    await answer(2, undefined);
    expect(requests[2].folder).toBe('content://tree/other');
    expect(find('anastasimatarion-count-02')).toBeNull();
  });

  it('scans again for a recording whose saving ends while the page is shown', async () => {
    await open();
    await loaded();
    recordings.saves.set(1);
    await settle();
    await settle();
    expect(recordings.scan).toHaveBeenCalledTimes(2);
  });

  it('opens a hymn’s page, by its mode and code', async () => {
    await open({ mode: 'third' });
    await loaded();
    press('anastasimatarion-hymn-01');
    expect(nav.navigateForward).toHaveBeenCalledWith('/anastasimatarion/hymn', {
      queryParams: { mode: 'third', code: '01' },
    });
  });
});
