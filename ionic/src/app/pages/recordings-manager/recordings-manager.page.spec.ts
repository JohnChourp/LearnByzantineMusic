import { ElementRef, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActionSheetController, IonRouterOutlet, NavController, Platform } from '@ionic/angular';
import { TranslocoService } from '@jsverse/transloco';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { Subject } from 'rxjs';

import { provideAppTransloco } from '../../i18n/transloco';
import { EMPTY_PLAYER_STATE } from '../../logic/recordings/player-controller';
import { AppRecordings } from '../../recordings/app-recordings';
import { AppRecordingsIndex } from '../../recordings/app-recordings-index';
import { RecordingPlayerSession } from '../../recordings/player-session';
import { RecordingDialogs } from '../../recordings/recording-dialogs';

import { MANAGER_MENU, MANAGER_PAGE_SIZE, RecordingsManagerPage, SEARCH_DEBOUNCE_MS } from './recordings-manager.page';

/** The page's opening against a stand-in folder: stored or not, usable or not; drawn with its texts on [render]. */
function setUp(folderUri: string | null, usable: boolean, render = false) {
  const recordings = {
    available: true,
    listVersion: signal(0),
    folderUri: vi.fn(async () => folderUri),
    plugin: { folderStatus: vi.fn(async () => ({ uri: folderUri ?? undefined, usable })) },
  };
  const index = {
    version: signal(0),
    indexing: signal(false),
    reindex: vi.fn(async () => null),
    exists: vi.fn(async () => true),
    forgetRemoved: vi.fn(async () => undefined),
    folderPage: vi.fn(async (): Promise<unknown[]> => []),
    folderUri: vi.fn(async () => 'content://doc/root'),
  };
  const dialogs = { toast: vi.fn(async () => undefined) };
  const nav = { back: vi.fn() };
  const host = document.createElement('app-recordings-manager');
  const stackWillChange = new Subject<{ enteringView: { element: HTMLElement } }>();
  const player = {
    state: signal(EMPTY_PLAYER_STATE),
    start: vi.fn(async () => undefined),
    open: vi.fn(),
    suspend: vi.fn(async () => undefined),
  };
  const resume = new Subject<void>();
  const subscribeWithPriority = vi.fn((_priority: number, _back: () => void) => ({ unsubscribe: () => undefined }));
  TestBed.configureTestingModule({
    providers: [
      { provide: AppRecordings, useValue: recordings },
      { provide: AppRecordingsIndex, useValue: index },
      { provide: RecordingDialogs, useValue: dialogs },
      { provide: RecordingPlayerSession, useValue: player },
      { provide: ActionSheetController, useValue: {} },
      render ? provideAppTransloco() : { provide: TranslocoService, useValue: { translate: (key: string) => key } },
      { provide: NavController, useValue: nav },
      { provide: IonRouterOutlet, useValue: { canGoBack: () => true, stackWillChange } },
      { provide: ElementRef, useValue: new ElementRef(host) },
      {
        provide: Platform,
        useValue: { resume, backButton: { subscribeWithPriority } },
      },
    ],
  });
  // Drawn, the page keeps its own player (component provider): the stand-in takes its place there too.
  if (render) {
    TestBed.overrideComponent(RecordingsManagerPage, {
      set: { providers: [{ provide: RecordingPlayerSession, useValue: player }] },
    });
  }
  const fixture = render ? TestBed.createComponent(RecordingsManagerPage) : null;
  const page = fixture?.componentInstance ?? TestBed.runInInjectionContext(() => new RecordingsManagerPage());
  /** The outlet shows another page over this one, and then this one again. */
  const cover = () => stackWillChange.next({ enteringView: { element: document.createElement('app-over') } });
  const uncover = () => {
    stackWillChange.next({ enteringView: { element: host } });
    page.ionViewDidEnter();
  };
  return { page, fixture, recordings, index, dialogs, nav, player, resume, subscribeWithPriority, cover, uncover };
}

describe('RecordingsManagerPage', () => {
  it('says a folder is needed and closes when none is stored, as natively', async () => {
    const rig = setUp(null, false);
    await rig.page.ngOnInit();
    expect(rig.dialogs.toast).toHaveBeenCalledWith('recordings_select_folder_first');
    expect(rig.nav.back).toHaveBeenCalled();
    expect(rig.index.reindex).not.toHaveBeenCalled();
    rig.page.ngOnDestroy();
  });

  it('says a folder is needed and closes when the stored one is no longer usable', async () => {
    const rig = setUp('content://tree/root', false);
    await rig.page.ngOnInit();
    expect(rig.dialogs.toast).toHaveBeenCalledWith('recordings_select_folder_first');
    expect(rig.nav.back).toHaveBeenCalled();
    expect(rig.index.reindex).not.toHaveBeenCalled();
    rig.page.ngOnDestroy();
  });

  it('does not go back a second time when the page was left while the toast came up', async () => {
    const rig = setUp(null, false);
    rig.dialogs.toast.mockImplementationOnce(async () => {
      rig.page.ngOnDestroy();
      return undefined;
    });
    await rig.page.ngOnInit();
    expect(rig.dialogs.toast).toHaveBeenCalledWith('recordings_select_folder_first');
    expect(rig.nav.back).not.toHaveBeenCalled();
  });

  it('goes back once when back is pressed while the toast that closes the page comes up', async () => {
    const rig = setUp(null, false);
    rig.dialogs.toast.mockImplementationOnce(async () => {
      await rig.page.back();
      return undefined;
    });
    await rig.page.ngOnInit();
    expect(rig.nav.back).toHaveBeenCalledOnce();
    rig.page.ngOnDestroy();
  });

  it('leaves alone a page opened over it while it looked for the folder, and closes once shown again (1amndjnxbqn)', async () => {
    const rig = setUp('content://tree/root', false);
    rig.dialogs.toast.mockImplementationOnce(async () => {
      rig.page.ionViewDidEnter();
      rig.cover();
      return undefined;
    });
    await rig.page.ngOnInit();
    expect(rig.nav.back).not.toHaveBeenCalled();
    rig.uncover();
    await vi.waitFor(() => expect(rig.nav.back).toHaveBeenCalledOnce());
    expect(rig.dialogs.toast).toHaveBeenCalledTimes(2);
    expect(rig.index.reindex).not.toHaveBeenCalled();
    rig.page.ngOnDestroy();
  });

  it('opens the folder instead when it is back by the time the page is shown again (1amndjnxbqn)', async () => {
    const rig = setUp('content://tree/root', false);
    rig.dialogs.toast.mockImplementationOnce(async () => {
      rig.cover();
      return undefined;
    });
    await rig.page.ngOnInit();
    rig.recordings.plugin.folderStatus.mockResolvedValue({ uri: 'content://tree/root', usable: true });
    rig.uncover();
    await vi.waitFor(() => expect(rig.index.reindex).toHaveBeenCalledWith('content://tree/root', true));
    expect(rig.nav.back).not.toHaveBeenCalled();
    expect(rig.dialogs.toast).toHaveBeenCalledOnce();
    rig.page.ngOnDestroy();
  });

  it('says once that a folder is needed when the page comes in after it has asked to close', async () => {
    const rig = setUp(null, false);
    await rig.page.ngOnInit();
    rig.page.ionViewDidEnter();
    await new Promise((resolve) => setTimeout(resolve));
    expect(rig.dialogs.toast).toHaveBeenCalledOnce();
    expect(rig.nav.back).toHaveBeenCalledOnce();
    rig.page.ngOnDestroy();
  });

  it('goes up a folder first, then leaves only once when back is pressed twice while the page leaves', async () => {
    const rig = setUp('content://tree/root', true);
    await rig.page.ngOnInit();
    rig.page.rootDocUri.set('content://doc/root');
    rig.page.currentPath.set('Ήχος Α');
    await rig.page.back();
    expect(rig.page.currentPath()).toBe('');
    expect(rig.nav.back).not.toHaveBeenCalled();
    await rig.page.back();
    await rig.page.back();
    expect(rig.nav.back).toHaveBeenCalledOnce();
    rig.page.ngOnDestroy();
  });

  it('goes up a folder first on Android’s back and the iPhone’s swipe too (1amndjnuznb)', async () => {
    const rig = setUp('content://tree/root', true);
    await rig.page.ngOnInit();
    rig.page.rootDocUri.set('content://doc/root');
    rig.page.currentPath.set('Ήχος Α');
    rig.page.ionViewDidEnter();
    const [, back] = rig.subscribeWithPriority.mock.calls[0];
    back();
    await vi.waitFor(() => expect(rig.page.currentPath()).toBe(''));
    expect(rig.nav.back).not.toHaveBeenCalled();
    back();
    await vi.waitFor(() => expect(rig.nav.back).toHaveBeenCalledOnce());
    rig.page.ngOnDestroy();
  });

  it('opens and scans a usable folder', async () => {
    const rig = setUp('content://tree/root', true);
    await rig.page.ngOnInit();
    expect(rig.dialogs.toast).not.toHaveBeenCalled();
    expect(rig.nav.back).not.toHaveBeenCalled();
    expect(rig.page.rootUri()).toBe('content://tree/root');
    expect(rig.index.reindex).toHaveBeenCalledWith('content://tree/root', true);
    rig.page.ngOnDestroy();
  });

  it('drops a recording deleted outside the app when tapped, reads the folder again and says so, as natively', async () => {
    const rig = setUp('content://tree/root', true);
    await rig.page.ngOnInit();
    const item = {
      type: 'AUDIO_FILE' as const,
      name: 'a.flac',
      uri: 'content://tree/root/document/a.flac',
      parentUri: 'content://tree/root/document',
      mimeType: 'audio/flac',
      relativePath: 'a.flac',
      createdTs: 0,
      updatedTs: 0,
    };
    rig.index.exists.mockResolvedValueOnce(false);
    rig.index.reindex.mockClear();
    rig.page.open(item);
    await vi.waitFor(() => expect(rig.dialogs.toast).toHaveBeenCalledWith('recordings_manage_error_entry_removed'));
    expect(rig.index.forgetRemoved).toHaveBeenCalledWith(item);
    expect(rig.index.reindex).toHaveBeenCalledWith('content://tree/root', true);
    expect(rig.player.open).not.toHaveBeenCalled();

    rig.page.open(item);
    await vi.waitFor(() => expect(rig.player.open).toHaveBeenCalled());
    rig.page.ngOnDestroy();
  });

  it('reads the folder again on every return to the page and to the app, as natively (onResume)', async () => {
    const rig = setUp('content://tree/root', true);
    await rig.page.ngOnInit();
    rig.index.reindex.mockClear();
    rig.page.ionViewDidEnter();
    expect(rig.index.reindex).toHaveBeenCalledWith('content://tree/root', false);
    rig.resume.next();
    expect(rig.index.reindex).toHaveBeenCalledTimes(2);
    rig.page.ionViewWillLeave();
    rig.resume.next();
    expect(rig.index.reindex).toHaveBeenCalledTimes(2);
    rig.page.ngOnDestroy();
  });

  it('counts the pages being read, for the loading row under the list', async () => {
    const rig = setUp('content://tree/root', true);
    const finishes: ((rows: unknown[]) => void)[] = [];
    rig.index.folderPage.mockImplementation(() => new Promise((resolve) => finishes.push(resolve)));
    await rig.page.ngOnInit();
    rig.page.currentUri.set('content://tree/root/document');
    TestBed.tick();
    await vi.waitFor(() => expect(rig.page.reading()).toBeGreaterThan(0));
    finishes.forEach((finish) => finish([]));
    await vi.waitFor(() => expect(rig.page.reading()).toBe(0));
    rig.page.ngOnDestroy();
  });

  it('keeps «empty» up while an empty folder is read again, and shows the loading row only for the first read or rows', () => {
    const rig = setUp('content://tree/root', true);
    rig.page.reading.set(1);
    expect(rig.page.showLoading()).toBe(true);
    expect(rig.page.showEmpty()).toBe(false);
    rig.page.loaded.set(true);
    expect(rig.page.showEmpty()).toBe(true);
    expect(rig.page.showLoading()).toBe(false);
    rig.page.items.set([{ uri: 'u', name: 'a.flac', type: 'AUDIO' } as never]);
    expect(rig.page.showLoading()).toBe(true);
    expect(rig.page.showEmpty()).toBe(false);
    rig.page.reading.set(0);
    expect(rig.page.showLoading()).toBe(false);
    rig.page.ngOnDestroy();
  });

  it('reads another folder as a first read: loading row, not the «empty» of the folder before', async () => {
    const rig = setUp('content://tree/root', true);
    const finishes: ((rows: unknown[]) => void)[] = [];
    rig.index.folderPage.mockImplementation(() => new Promise((resolve) => finishes.push(resolve)));
    await rig.page.ngOnInit();
    rig.page.currentUri.set('content://tree/root/empty');
    TestBed.tick();
    await vi.waitFor(() => expect(finishes.length).toBeGreaterThan(0));
    finishes.splice(0).forEach((finish) => finish([]));
    await vi.waitFor(() => expect(rig.page.showEmpty()).toBe(true));
    // A scan of the same folder keeps «empty» up.
    rig.index.version.update((version) => version + 1);
    TestBed.tick();
    await vi.waitFor(() => expect(rig.page.reading()).toBe(1));
    expect(rig.page.showEmpty()).toBe(true);
    finishes.splice(0).forEach((finish) => finish([]));
    await vi.waitFor(() => expect(rig.page.reading()).toBe(0));
    // Another folder: no «empty» from before, the loading row instead.
    rig.page.currentUri.set('content://tree/root');
    TestBed.tick();
    await vi.waitFor(() => expect(rig.page.reading()).toBe(1));
    expect(rig.page.showEmpty()).toBe(false);
    expect(rig.page.showLoading()).toBe(true);
    finishes.splice(0).forEach((finish) => finish([]));
    rig.page.ngOnDestroy();
  });

  it('has the native row menu, «Open» for folders too, which goes into the folder', async () => {
    expect(MANAGER_MENU.map((item) => item.id)).toEqual(['open', 'rename', 'move', 'delete']);
    const rig = setUp('content://tree/root', true);
    await rig.page.action(
      { uri: 'content://tree/root/sub', name: 'sub', type: 'FOLDER', relativePath: 'sub' } as never,
      'open',
    );
    expect(rig.page.currentUri()).toBe('content://tree/root/sub');
    expect(rig.page.currentPath()).toBe('sub');
    rig.page.ngOnDestroy();
  });

  it('draws the native screen: the hero, the two cards, then a card per folder and recording', async () => {
    const rig = setUp('content://tree/root', true, true);
    rig.index.folderPage.mockResolvedValue([
      { uri: 'content://tree/root/a', name: 'Ήχος Α', type: 'FOLDER', relativePath: 'Ήχος Α' },
      { uri: 'content://tree/root/b', name: 'β.flac', type: 'AUDIO', relativePath: 'β.flac' },
    ]);
    const root = rig.fixture!.nativeElement as HTMLElement;
    const one = (id: string) => root.querySelector<HTMLElement>(`[data-testid="${id}"]`);
    const text = (element: Element | null | undefined) => element?.textContent?.replace(/\s+/g, ' ').trim();
    await rig.fixture!.whenStable();
    rig.page.currentUri.set('content://tree/root');
    rig.page.rootName.set('Φάκελος');
    await vi.waitFor(() => expect(rig.page.items().length).toBe(2));
    await rig.fixture!.whenStable();

    // The texts come in a file of their own, after the page.
    await vi.waitFor(() => expect(text(one('lesson-title'))).toBe('Διαχείριση ηχογραφήσεων'));
    await rig.fixture!.whenStable();
    expect([...root.querySelectorAll('.lesson-card__title')].map(text)).toEqual(['Φάκελος αποθήκευσης', 'Αναζήτηση']);
    expect(text(one('manager-breadcrumb'))).toBe('Φάκελος /');
    expect((one('manager-up') as HTMLButtonElement).disabled).toBe(true);
    expect([...root.querySelectorAll('[data-testid="manager-open"]')].map(text)).toEqual([
      'Ήχος Α Φάκελος',
      'β.flac Ηχογράφηση',
    ]);
    expect(root.querySelectorAll('.manager-badge--folder').length).toBe(1);

    // A chip is chosen by itself, and the order's line says the one chosen.
    one('manager-filter-AUDIO')!.click();
    await rig.fixture!.whenStable();
    const pressed = [...root.querySelectorAll('.lesson-chip[aria-pressed="true"]')].map(text);
    expect(pressed).toEqual(['Μόνο ηχογραφήσεις']);
    expect(text(one('manager-sort'))).toBe('Ταξινόμηση: Όνομα (A-Ω)');
    rig.page.openSort(new Event('click'));
    rig.page.setSort('CREATED');
    await rig.fixture!.whenStable();
    expect(rig.page.sortOpen()).toBe(false);
    expect(text(one('manager-sort'))).toBe('Ταξινόμηση: Δημιουργία (νεότερα πρώτα)');

    // A folder opened by its card: «Back» is on.
    await vi.waitFor(() => expect(rig.page.items().length).toBe(2));
    await rig.fixture!.whenStable();
    root.querySelector<HTMLElement>('[data-testid="manager-open"]')!.click();
    await rig.fixture!.whenStable();
    expect((one('manager-up') as HTMLButtonElement).disabled).toBe(false);
  });

  it('tells a screen reader what the moving bar waits for, while the folder is read', async () => {
    const rig = setUp('content://tree/root', true, true);
    const root = rig.fixture!.nativeElement as HTMLElement;
    const bar = () => root.querySelector('[data-testid="manager-indexing"]');
    await rig.fixture!.whenStable();
    expect(bar()).toBeNull();
    rig.index.indexing.set(true);
    // The texts come in a file of their own, after the page.
    await vi.waitFor(async () => {
      await rig.fixture!.whenStable();
      expect(bar()!.getAttribute('aria-label')).toBe('Φόρτωση στοιχείων ηχογραφήσεων...');
    });
  });

  it('clears the search with its ✕, shown only with something typed, and reads the list again', async () => {
    const rig = setUp('content://tree/root', true, true);
    const root = rig.fixture!.nativeElement as HTMLElement;
    const clear = () => root.querySelector<HTMLElement>('[data-testid="manager-search-clear"]');
    await rig.fixture!.whenStable();
    rig.page.currentUri.set('content://tree/root');
    await rig.fixture!.whenStable();
    expect(clear()).toBeNull();
    rig.page.onSearch('ζζζ');
    await rig.fixture!.whenStable();
    const searches = () =>
      (rig.index.folderPage.mock.calls as unknown as [{ search: string }][]).map(([it]) => it.search);
    await vi.waitFor(() => expect(searches().at(-1)).toBe('ζζζ'), { timeout: SEARCH_DEBOUNCE_MS * 4 });
    clear()!.click();
    await rig.fixture!.whenStable();
    expect(rig.page.search()).toBe('');
    expect(clear()).toBeNull();
    await vi.waitFor(() => expect(searches().at(-1)).toBe(''), { timeout: SEARCH_DEBOUNCE_MS * 4 });
  });

  it('adds the next page after a full one, until one comes short', async () => {
    const rig = setUp('content://tree/root', true);
    const rows = (from: number, count: number) =>
      Array.from({ length: count }, (_, i) => ({ uri: `u${from + i}`, name: `${from + i}`, type: 'AUDIO' }));
    rig.index.folderPage.mockImplementation((async ({ offset }: { offset: number }) =>
      rows(offset, offset === 0 ? MANAGER_PAGE_SIZE : 15)) as never);
    await rig.page.ngOnInit();
    rig.page.currentUri.set('content://tree/root');
    TestBed.tick();
    await vi.waitFor(() => expect(rig.page.items().length).toBe(MANAGER_PAGE_SIZE));
    expect(rig.page.hasMore()).toBe(true);
    const complete = vi.fn(async () => undefined);
    await rig.page.loadMore({ target: { complete } } as never);
    expect(rig.page.items().length).toBe(MANAGER_PAGE_SIZE + 15);
    expect(rig.page.hasMore()).toBe(false);
    expect(complete).toHaveBeenCalled();
    rig.page.ngOnDestroy();
  });

  it('reads again as many rows as are shown, so a change in a long folder keeps the place', async () => {
    const rig = setUp('content://tree/root', true);
    let total = 135;
    rig.index.folderPage.mockImplementation((async ({ offset, limit }: { offset: number; limit: number }) =>
      Array.from({ length: total }, (_, i) => ({ uri: `u${i}`, name: `${i}`, type: 'AUDIO' })).slice(
        offset,
        offset + limit,
      )) as never);
    await rig.page.ngOnInit();
    rig.page.currentUri.set('content://tree/root');
    TestBed.tick();
    await vi.waitFor(() => expect(rig.page.items().length).toBe(MANAGER_PAGE_SIZE));
    const more = () => rig.page.loadMore({ target: { complete: async () => undefined } } as never);
    const scanned = async () => {
      rig.index.version.update((version) => version + 1);
      TestBed.tick();
      await vi.waitFor(() => expect(rig.page.reading()).toBe(0));
    };
    await more();
    await scanned();
    expect(rig.page.items().length).toBe(120);
    expect(rig.page.hasMore()).toBe(true);
    await more();
    // One deleted: the other 134 stay.
    total = 134;
    await scanned();
    expect(rig.page.items().length).toBe(134);
    expect(rig.page.hasMore()).toBe(false);
    // Another order is another list: from its first page.
    rig.page.setSort('CREATED');
    TestBed.tick();
    await vi.waitFor(() => expect(rig.page.items().length).toBe(MANAGER_PAGE_SIZE));
    expect(rig.page.hasMore()).toBe(true);
    rig.page.ngOnDestroy();
  });

  it('draws a new infinite scroll for a new list: one switched off while it loads never asks again', async () => {
    const rig = setUp('content://tree/root', true, true);
    const root = rig.fixture!.nativeElement as HTMLElement;
    const scroll = () => root.querySelector('[data-testid="manager-more"]');
    await rig.fixture!.whenStable();
    expect(scroll()).toBeNull();
    rig.page.hasMore.set(true);
    await rig.fixture!.whenStable();
    const first = scroll();
    expect(first).not.toBeNull();
    rig.page.hasMore.set(false);
    await rig.fixture!.whenStable();
    expect(scroll()).toBeNull();
    rig.page.hasMore.set(true);
    await rig.fixture!.whenStable();
    expect(scroll()).not.toBeNull();
    expect(scroll()).not.toBe(first);
  });

  it('gives the infinite scroll a height: with none, Ionic never asks for the next page', () => {
    const styles = readFileSync(resolve('src/app/pages/recordings-manager/recordings-manager.page.scss'), 'utf8');
    const height = /ion-infinite-scroll-content \{\s*min-height: (\d+)px;/.exec(styles)?.[1];
    expect(Number(height)).toBeGreaterThan(0);
  });
});
