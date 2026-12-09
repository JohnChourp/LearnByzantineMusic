import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { NavController } from '@ionic/angular';
import { TranslocoService } from '@jsverse/transloco';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { firstValueFrom } from 'rxjs';

import { AnastasimatarionCatalog } from '../../anastasimatarion/anastasimatarion-catalog';
import { HymnRecordings, type ModeRecordings } from '../../anastasimatarion/hymn-recordings';
import { ComingSoon } from '../../coming-soon';
import { provideAppTransloco } from '../../i18n/transloco';
import {
  ANASTASIMATARION_ASSET_NAME,
  type HymnCatalog,
  type HymnMode,
  parseAnastasimatarionCatalog,
} from '../../logic/anastasimatarion/catalog';

import { AnastasimatarionPage } from './anastasimatarion.page';

const CATALOG = parseAnastasimatarionCatalog(
  readFileSync(resolve(process.cwd(), '..', 'app/src/main/assets', ANASTASIMATARION_ASSET_NAME), 'utf8'),
);

/** The native `AnastasimatarionActivity`, its view model and `AnastasimatarionScreen`, on the page's state and template. */
describe('AnastasimatarionPage (native AnastasimatarionActivity, AnastasimatarionScreen)', () => {
  let fixture: ComponentFixture<AnastasimatarionPage>;
  let page: AnastasimatarionPage;
  let comingSoon: { show: ReturnType<typeof vi.fn> };
  /** Each count request, answered by [answer]. */
  let requests: { mode: string; answer: (recordings: ModeRecordings) => void }[];
  let read: { resolve: (catalog: HymnCatalog) => void; reject: (error: Error) => void };

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    // A Wednesday evening in the week of Βαρύς (20 September 2026).
    vi.setSystemTime(new Date(2026, 8, 23, 18, 0));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  /** Opens the page as the given route opens it, while the catalog is still being read. */
  async function open(params: { mode?: string } = {}): Promise<void> {
    comingSoon = { show: vi.fn(() => Promise.resolve()) };
    requests = [];
    TestBed.configureTestingModule({
      imports: [AnastasimatarionPage],
      providers: [
        provideAppTransloco(),
        { provide: NavController, useValue: { back: vi.fn(), navigateRoot: vi.fn() } },
        { provide: ComingSoon, useValue: comingSoon },
        {
          provide: HymnRecordings,
          useValue: {
            countsForMode: (mode: HymnMode) =>
              new Promise<ModeRecordings>((answer) => requests.push({ mode: mode.key, answer })),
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
    await settle();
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

  async function answer(index: number, counts: [string, number][], hasFolder = true): Promise<void> {
    requests[index].answer({ hasFolder, counts: new Map(counts) });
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
    expect(requests.map((request) => request.mode)).toEqual(['first']);
    await answer(0, [['02', 3]]);

    expect(text('anastasimatarion-count-02')).toBe('3');
    expect(find('anastasimatarion-count-02')!.getAttribute('aria-label')).toBe('Ηχογραφήσεις: 3');
    expect(find('anastasimatarion-count-01')).toBeNull();
    expect(find('anastasimatarion-no-folder')).toBeNull();

    // Another mode clears the counts at once and asks for its own; a late answer for the first mode changes nothing.
    press('anastasimatarion-mode-second');
    expect(find('anastasimatarion-count-02')).toBeNull();
    expect(requests.map((request) => request.mode)).toEqual(['first', 'second']);
    await answer(0, [['05', 1]]);
    expect(find('anastasimatarion-count-05')).toBeNull();
    await answer(1, [['04', 2]]);
    expect(text('anastasimatarion-count-04')).toBe('2');

    // The chip already chosen asks for nothing.
    press('anastasimatarion-mode-second');
    expect(requests).toHaveLength(2);
  });

  it('tells how to keep recordings per hymn while there is no recordings folder', async () => {
    await open();
    await loaded();
    expect(text('anastasimatarion-no-folder')).toBe(
      'Για να κρατάς ηχογραφήσεις ανά ύμνο, διάλεξε πρώτα φάκελο στη σελίδα «Ηχογραφήσεις».',
    );
    await answer(0, [], false);
    expect(find('anastasimatarion-no-folder')).not.toBeNull();

    // A folder chosen on «Ηχογραφήσεις», then back here.
    page.ionViewWillEnter();
    await answer(1, [], true);
    expect(find('anastasimatarion-no-folder')).toBeNull();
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

  it('counts again and moves the badge with the clock on coming back, keeping the mode on screen', async () => {
    vi.setSystemTime(new Date(2026, 8, 26, 11, 0));
    await open({ mode: 'first' });
    await loaded();
    expect(text('anastasimatarion-week-mode')).toBe('Ήχος της εβδομάδας: Βαρύς');

    vi.setSystemTime(new Date(2026, 8, 26, 13, 0));
    page.ionViewWillEnter();
    fixture.detectChanges();
    expect(text('anastasimatarion-week-mode')).toBe('Από τον εσπερινό απόψε: Πλάγιος του Δ’');
    expect(pressedModes()).toEqual(['first']);
    expect(requests.map((request) => request.mode)).toEqual(['first', 'first']);
  });

  it('says «Σύντομα» for a hymn, whose page comes in the next PR', async () => {
    await open();
    await loaded();
    press('anastasimatarion-hymn-01');
    expect(comingSoon.show).toHaveBeenCalledTimes(1);
  });
});
