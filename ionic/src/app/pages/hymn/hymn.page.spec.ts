import { type WritableSignal, signal } from '@angular/core';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { NavController } from '@ionic/angular';
import { TranslocoService } from '@jsverse/transloco';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { firstValueFrom } from 'rxjs';

import { AnastasimatarionCatalog } from '../../anastasimatarion/anastasimatarion-catalog';
import { HymnFolderWatch } from '../../anastasimatarion/hymn-folder-watch';
import { HymnRecordings } from '../../anastasimatarion/hymn-recordings';
import { provideAppTransloco } from '../../i18n/transloco';
import {
  ANASTASIMATARION_ASSET_NAME,
  type Hymn,
  type HymnCatalog,
  parseAnastasimatarionCatalog,
} from '../../logic/anastasimatarion/catalog';
import type { HymnFolderContents } from '../../logic/anastasimatarion/hymn-folders';
import { EMPTY_PLAYER_STATE, type PlayerState } from '../../logic/recordings/player-controller';
import type { IndexedItem } from '../../logic/recordings/recordings-index';
import { PracticeReminders } from '../../practice/practice-reminders';
import { RecordingPlayerSession } from '../../recordings/player-session';

import { HymnPage } from './hymn.page';

const CATALOG = parseAnastasimatarionCatalog(
  readFileSync(resolve(process.cwd(), '..', 'app/src/main/assets', ANASTASIMATARION_ASSET_NAME), 'utf8'),
);

const FOLDER = 'content://tree/root';
const NOTHING: HymnFolderContents = { recordings: [], savingFolder: null };

function recording(name: string, updatedTs: number): IndexedItem {
  return {
    uri: `uri:${name}`,
    name,
    relativePath: `Αναστασιματάριο/Ήχος Α΄/02 x/${name}`,
    isDirectory: false,
    mimeType: 'audio/flac',
    updatedTs,
  };
}

const AFTERNOON = new Date(2026, 11, 9, 14, 5).getTime();

/** The native `HymnActivity`, its view model and `HymnScreen`, on the page's state and template. */
describe('HymnPage (native HymnActivity, HymnScreen)', () => {
  let fixture: ComponentFixture<HymnPage>;
  let page: HymnPage;
  let nav: Record<'back' | 'navigateRoot' | 'navigateForward', ReturnType<typeof vi.fn>>;
  let player: {
    state: WritableSignal<PlayerState>;
    start: ReturnType<typeof vi.fn>;
    open: ReturnType<typeof vi.fn>;
    pause: ReturnType<typeof vi.fn>;
    suspend: ReturnType<typeof vi.fn>;
  };
  /** Each request for the hymn's recordings, answered by [answer]. */
  let requests: { folder: string; hymn: string; answer: (contents: HymnFolderContents | null | undefined) => void }[];
  let recordings: {
    version: WritableSignal<number>;
    saves: WritableSignal<number>;
    folder: ReturnType<typeof vi.fn<() => Promise<string | null | undefined>>>;
    readable: ReturnType<typeof vi.fn<(folder: string) => boolean>>;
    scan: ReturnType<typeof vi.fn<(folder: string) => Promise<void>>>;
  };
  let readCatalog: { resolve: (catalog: HymnCatalog) => void; reject: (error: Error) => void };

  beforeEach(() => {
    nav = { back: vi.fn(), navigateRoot: vi.fn(), navigateForward: vi.fn() };
    player = {
      state: signal(EMPTY_PLAYER_STATE),
      start: vi.fn(),
      open: vi.fn(),
      pause: vi.fn(),
      suspend: vi.fn(),
    };
    requests = [];
    recordings = {
      version: signal(0),
      saves: signal(0),
      folder: vi.fn(() => Promise.resolve(FOLDER)),
      readable: vi.fn(() => true),
      scan: vi.fn(() => Promise.resolve()),
    };
  });

  /** Opens the page as the given route opens it, while the catalog is still being read. */
  async function open(params: { mode?: string; code?: string } = { mode: 'first', code: '02' }): Promise<void> {
    TestBed.configureTestingModule({
      imports: [HymnPage],
      providers: [
        provideAppTransloco(),
        { provide: NavController, useValue: nav },
        { provide: PracticeReminders, useValue: { is24Hour: () => Promise.resolve(true) } },
        {
          provide: HymnRecordings,
          useValue: {
            ...recordings,
            recordingsFor: (folder: string, mode: string, hymn: Hymn) =>
              new Promise<HymnFolderContents | null | undefined>((answer) =>
                requests.push({ folder, hymn: `${mode} ${hymn.code}`, answer }),
              ),
          },
        },
      ],
    });
    TestBed.overrideComponent(HymnPage, {
      set: { providers: [HymnFolderWatch, { provide: RecordingPlayerSession, useValue: player }] },
    });
    const transloco = TestBed.inject(TranslocoService);
    await firstValueFrom(transloco.load('el'));
    TestBed.inject(AnastasimatarionCatalog).useReader(
      () =>
        new Promise((resolve, reject) => {
          readCatalog = { resolve, reject };
        }),
    );
    fixture = TestBed.createComponent(HymnPage);
    page = fixture.componentInstance;
    for (const [name, value] of Object.entries(params)) fixture.componentRef.setInput(name, value);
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
    readCatalog.resolve(CATALOG);
    await settle();
    // What the page then asks for, when nothing holds it up.
    await settle();
  }

  /** Answers the newest request for the hymn's recordings. */
  async function answer(contents: HymnFolderContents | null | undefined, index = requests.length - 1): Promise<void> {
    requests[index].answer(contents);
    await settle();
  }

  const root = () => fixture.nativeElement as HTMLElement;
  const find = (testId: string) => root().querySelector<HTMLElement>(`[data-testid="${testId}"]`);
  const textOf = (element: Element | null | undefined) => element?.textContent?.replace(/\s+/g, ' ').trim() ?? '';
  const text = (testId: string) => textOf(find(testId));
  /** A row's name and date. */
  const named = (row: HTMLElement) => [...row.querySelectorAll('.recording__text span')].map(textOf);
  const rows = () => [...root().querySelectorAll<HTMLElement>('[data-testid="hymn-recording"]')];

  it('names the hymn by its incipit, and its mode, service, group and note under it', async () => {
    await open({ mode: 'first', code: '01' });
    expect(text('lesson-title')).toBe('Αναστασιματάριο');
    expect(text('lesson-subtitle')).toBe('');
    expect(find('hymn-record-card')).toBeNull();
    expect(find('hymn-missing')).toBeNull();

    await loaded();
    expect(text('lesson-title')).toBe('Κύριε ἐκέκραξα πρὸς σέ, εἰσάκουσόν μου');
    expect(text('lesson-subtitle')).toBe('Α’ Ήχος · Εσπερινός · Κύριε ἐκέκραξα · Ψαλμός 140');
    expect(find('hymn-missing')).toBeNull();
  });

  it('leaves the note out when the hymn has none, and names an ode', async () => {
    await open();
    await loaded();
    expect(text('lesson-subtitle')).toBe('Α’ Ήχος · Εσπερινός · Στιχηρά Αναστάσιμα');
    TestBed.resetTestingModule();

    const ode = CATALOG.modes[0].services[1].groups
      .flatMap((group) => group.hymns)
      .find((hymn) => hymn.note === 'Ωδή α΄')!;
    await open({ mode: 'first', code: ode.code });
    await loaded();
    expect(text('lesson-subtitle')).toMatch(/· Ωδή α΄$/);
  });

  it.each([
    ['an unknown mode', { mode: 'ninth', code: '02' }],
    ['an unknown code', { mode: 'first', code: '99' }],
    ['no hymn at all', {}],
  ])('says the hymn was not found for %s', async (_, params) => {
    await open(params);
    await loaded();
    expect(text('hymn-missing')).toBe('Ο ύμνος δεν βρέθηκε στον κατάλογο.');
    expect(text('lesson-title')).toBe('Αναστασιματάριο');
    expect(find('hymn-record-card')).toBeNull();
    expect(find('hymn-recordings-card')).toBeNull();
    expect(requests).toHaveLength(0);
  });

  it('says the same when the catalog cannot be read', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    await open();
    readCatalog.reject(new Error('gone'));
    await settle();
    expect(text('hymn-missing')).toBe('Ο ύμνος δεν βρέθηκε στον κατάλογο.');
    expect(error).toHaveBeenCalled();
    error.mockRestore();
  });

  it('names the folder the recordings are saved in once it knows it, and can record before that', async () => {
    await open();
    await loaded();
    expect(find('hymn-folder')).toBeNull();
    expect(find('hymn-no-recordings')).toBeNull();
    expect((find('hymn-record') as HTMLButtonElement).disabled).toBe(false);

    await answer(NOTHING);
    expect(text('hymn-folder')).toBe(
      'Οι ηχογραφήσεις αποθηκεύονται στον φάκελο: Αναστασιματάριο › Ήχος Α΄ › 02 Τὰς ἑσπερινὰς ἡμῶν εὐχάς',
    );
    expect(text('hymn-no-recordings')).toBe('Δεν έχεις ακόμη ηχογραφήσεις για αυτόν τον ύμνο.');
  });

  it('names the folder that already receives the recordings, whatever its name', async () => {
    await open();
    await loaded();
    await answer({ recordings: [], savingFolder: '02 δικό μου' });
    expect(text('hymn-folder')).toMatch(/Αναστασιματάριο › Ήχος Α΄ › 02 δικό μου$/);
  });

  it('opens the recordings page for the hymn’s folder', async () => {
    await open();
    await loaded();
    find('hymn-record')!.click();
    expect(nav.navigateForward).toHaveBeenCalledWith('/recordings', {
      queryParams: {
        folder: 'Αναστασιματάριο/Ήχος Α΄/02 Τὰς ἑσπερινὰς ἡμῶν εὐχάς',
        matchPrefix: '02 ',
        label: 'Α’ Ήχος · Τὰς ἑσπερινὰς ἡμῶν εὐχάς',
      },
    });
  });

  it('lists the recordings with their dates, one with none without it', async () => {
    await open();
    await loaded();
    await answer({ recordings: [recording('b.flac', AFTERNOON), recording('a.flac', 0)], savingFolder: '02 x' });
    expect(rows().map(named)).toEqual([['b.flac', '9 Δεκ 2026 14:05'], ['a.flac']]);
    expect(rows().map((row) => [...row.querySelectorAll('button')].map(textOf))).toEqual([
      ['Ανάλυση', 'Άνοιγμα'],
      ['Ανάλυση', 'Άνοιγμα'],
    ]);
    expect(find('hymn-no-recordings')).toBeNull();
    expect(find('hymn-no-folder')).toBeNull();
  });

  it('analyses a recording with the hymn’s settings, on its mode, and pauses the player', async () => {
    await open();
    await loaded();
    await answer({ recordings: [recording('a.flac', AFTERNOON)], savingFolder: '02 x' });
    find('hymn-analyze')!.click();
    expect(player.pause).toHaveBeenCalledTimes(1);
    expect(nav.navigateForward).toHaveBeenCalledWith('/recordings/analysis', {
      queryParams: { uri: 'uri:a.flac', rootUri: FOLDER, name: 'a.flac', context: 'hymn:first:02', mode: 'first' },
    });
  });

  it('plays a recording on its own player, and lets the player go when the page is left', async () => {
    await open();
    expect(player.start).toHaveBeenCalledTimes(1);
    await loaded();
    await answer({ recordings: [recording('a.flac', AFTERNOON)], savingFolder: '02 x' });
    find('hymn-open')!.click();
    expect(player.open).toHaveBeenCalledWith({
      rootUri: FOLDER,
      uri: 'uri:a.flac',
      name: 'a.flac',
      mimeType: 'audio/flac',
      relativePath: 'Αναστασιματάριο/Ήχος Α΄/02 x/a.flac',
    });

    page.ionViewWillLeave();
    expect(player.suspend).toHaveBeenCalledTimes(1);
  });

  it('shows the player’s card under the hero while it has a recording', async () => {
    await open();
    await loaded();
    expect(find('player-card')).toBeNull();
    player.state.set({ ...EMPTY_PLAYER_STATE, phase: 'PAUSED', title: 'a.flac' });
    await settle();
    expect(text('player-title')).toBe('a.flac');
    expect(root().querySelector('.column')!.firstElementChild!.tagName).toBe('APP-RECORDING-PLAYER-CARD');
  });

  it('tells how to keep recordings while there is no folder, and still names the one it would make', async () => {
    recordings.folder.mockResolvedValue(null);
    await open();
    await loaded();
    expect(text('hymn-no-folder')).toBe(
      'Για να κρατάς ηχογραφήσεις ανά ύμνο, διάλεξε πρώτα φάκελο στη σελίδα «Ηχογραφήσεις».',
    );
    expect(text('hymn-folder')).toMatch(/› 02 Τὰς ἑσπερινὰς ἡμῶν εὐχάς$/);
    expect(requests).toHaveLength(0);

    // A folder chosen on «Ηχογραφήσεις», then back here: it says nothing of the recordings in it before it knows.
    let end: () => void = () => undefined;
    recordings.scan.mockImplementation(() => new Promise<void>((resolve) => (end = resolve)));
    recordings.folder.mockResolvedValue(FOLDER);
    show();
    await settle();
    const saysNothing = () => {
      expect(find('hymn-no-folder')).toBeNull();
      expect(find('hymn-no-recordings')).toBeNull();
      expect(find('hymn-folder')).toBeNull();
    };
    saysNothing();
    await answer(null);
    saysNothing();
    recordings.version.set(1);
    end();
    await settle();
    await answer({ recordings: [recording('a.flac', AFTERNOON)], savingFolder: '02 x' });
    expect(find('hymn-no-folder')).toBeNull();
    expect(rows()).toHaveLength(1);
  });

  it('lists nothing of the old folder under a new one', async () => {
    await open();
    await loaded();
    await answer({ recordings: [recording('a.flac', AFTERNOON)], savingFolder: '02 x' });
    recordings.folder.mockResolvedValue('content://tree/other');
    show();
    await settle();
    expect(rows()).toHaveLength(0);
    expect(find('hymn-no-recordings')).toBeNull();
    expect(requests.at(-1)!.folder).toBe('content://tree/other');
  });

  it('keeps the list when the recordings cannot be read again', async () => {
    await open();
    await loaded();
    await answer({ recordings: [recording('a.flac', AFTERNOON)], savingFolder: '02 x' });
    recordings.version.set(1);
    await settle();
    await answer(undefined);
    expect(rows()).toHaveLength(1);
    expect(find('hymn-no-recordings')).toBeNull();
  });

  it('has no recordings, as natively, when they cannot be read at all', async () => {
    await open();
    await loaded();
    await answer(undefined);
    expect(find('hymn-no-recordings')).not.toBeNull();
  });

  it('looks again for a recording whose saving ends while the page is shown', async () => {
    await open();
    await loaded();
    expect(recordings.scan).toHaveBeenCalledTimes(1);
    recordings.saves.set(1);
    await settle();
    await settle();
    expect(recordings.scan).toHaveBeenCalledTimes(2);
  });

  it('reads nothing under another page, and reads when it returns', async () => {
    await open();
    await loaded();
    await answer(NOTHING);
    const read = requests.length;
    page.ionViewDidLeave();
    await settle();
    recordings.version.set(1);
    await settle();
    expect(requests).toHaveLength(read);

    show();
    await settle();
    expect(requests.length).toBeGreaterThan(read);
    expect(find('hymn-no-recordings')).not.toBeNull();
  });

  it('says nothing of the recordings before it knows whether there is a folder', async () => {
    recordings.folder.mockResolvedValue(undefined);
    await open();
    await loaded();
    expect(find('hymn-record')).not.toBeNull();
    expect(find('hymn-folder')).toBeNull();
    expect(find('hymn-no-folder')).toBeNull();
    expect(find('hymn-no-recordings')).toBeNull();
  });

  it('shows what the index has at once, and waits for the scan when it has nothing of the folder', async () => {
    let end: () => void = () => undefined;
    recordings.scan.mockImplementation(() => new Promise<void>((resolve) => (end = resolve)));
    await open();
    await loaded();
    // The index may never have seen the folder.
    await answer(null);
    expect(find('hymn-no-recordings')).toBeNull();
    expect(find('hymn-folder')).toBeNull();

    // It has seen the folder: an earlier scan found no recordings of this hymn there.
    recordings.version.set(1);
    await settle();
    await answer(NOTHING);
    expect(find('hymn-no-recordings')).not.toBeNull();
    expect(find('hymn-folder')).not.toBeNull();

    recordings.version.set(2);
    await settle();
    await answer({ recordings: [recording('a.flac', AFTERNOON)], savingFolder: '02 x' });
    expect(rows()).toHaveLength(1);

    // The folder has been emptied.
    end();
    await settle();
    await answer(null);
    expect(rows()).toHaveLength(0);
    expect(find('hymn-no-recordings')).not.toBeNull();
  });

  it('drops a slower, older read of the recordings', async () => {
    await open();
    await loaded();
    const older = requests.length - 1;
    recordings.version.set(1);
    await settle();
    await answer({ recordings: [recording('new.flac', AFTERNOON)], savingFolder: '02 x' });
    await answer(NOTHING, older);
    expect(rows().map((row) => textOf(row.querySelector('.recording__name')))).toEqual(['new.flac']);
  });

  it('has no folder when the scan cannot read it', async () => {
    recordings.scan.mockImplementation(() => {
      recordings.readable.mockReturnValue(false);
      return Promise.resolve();
    });
    await open();
    await loaded();
    expect(find('hymn-no-folder')).not.toBeNull();
    expect(rows()).toHaveLength(0);
  });

  it('looks again when it is shown again and when the app comes back, not under another page', async () => {
    await open();
    await loaded();
    expect(recordings.scan).toHaveBeenCalledTimes(1);

    // On the web, Capacitor's `resume` is the page becoming visible.
    document.dispatchEvent(new Event('visibilitychange'));
    await settle();
    expect(recordings.scan).toHaveBeenCalledTimes(2);

    page.ionViewDidLeave();
    // A swipe back to the page that is let go of looks, and leaves it under the other one.
    page.ionViewWillEnter();
    await settle();
    expect(recordings.scan).toHaveBeenCalledTimes(3);
    document.dispatchEvent(new Event('visibilitychange'));
    await settle();
    expect(recordings.scan).toHaveBeenCalledTimes(3);

    show();
    await settle();
    expect(recordings.scan).toHaveBeenCalledTimes(4);

    fixture.destroy();
    await new Promise((done) => setTimeout(done, 50));
    document.dispatchEvent(new Event('visibilitychange'));
    await new Promise((done) => setTimeout(done));
    expect(recordings.scan).toHaveBeenCalledTimes(4);
  });

  it('is in English when the app is', async () => {
    await open({ mode: 'first', code: '01' });
    const transloco = TestBed.inject(TranslocoService);
    await firstValueFrom(transloco.load('en'));
    transloco.setActiveLang('en');
    await loaded();
    await answer({ recordings: [recording('a.flac', AFTERNOON)], savingFolder: null });
    expect(text('lesson-title')).toBe('Κύριε ἐκέκραξα πρὸς σέ, εἰσάκουσόν μου');
    expect(text('lesson-subtitle')).toMatch(/ · Vespers · Lord, I have cried · Psalm 140$/);
    // The folders keep their Greek names.
    expect(text('hymn-folder')).toMatch(/^Recordings are saved in the folder: Αναστασιματάριο › Ήχος Α΄ › 01 /);
    expect(rows().map(named)).toEqual([['a.flac', 'Dec 9, 2026 14:05']]);
  });
});
