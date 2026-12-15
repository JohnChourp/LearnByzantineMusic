import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActionSheetController, NavController, Platform } from '@ionic/angular';
import { TranslocoService } from '@jsverse/transloco';
import { Subject } from 'rxjs';

import { AppRecordings } from '../../recordings/app-recordings';
import { AppRecordingsIndex } from '../../recordings/app-recordings-index';
import { RecordingPlayerSession } from '../../recordings/player-session';
import { RecordingDialogs } from '../../recordings/recording-dialogs';

import { MANAGER_MENU, RecordingsManagerPage } from './recordings-manager.page';

/** The page's opening against a stand-in folder: stored or not, usable or not. */
function setUp(folderUri: string | null, usable: boolean) {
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
  };
  const dialogs = { toast: vi.fn(async () => undefined) };
  const nav = { back: vi.fn() };
  const player = { start: vi.fn(async () => undefined), open: vi.fn(), suspend: vi.fn(async () => undefined) };
  const resume = new Subject<void>();
  TestBed.configureTestingModule({
    providers: [
      { provide: AppRecordings, useValue: recordings },
      { provide: AppRecordingsIndex, useValue: index },
      { provide: RecordingDialogs, useValue: dialogs },
      { provide: RecordingPlayerSession, useValue: player },
      { provide: ActionSheetController, useValue: {} },
      { provide: TranslocoService, useValue: { translate: (key: string) => key } },
      { provide: NavController, useValue: nav },
      {
        provide: Platform,
        useValue: { resume, backButton: { subscribeWithPriority: () => ({ unsubscribe: () => undefined }) } },
      },
    ],
  });
  const page = TestBed.runInInjectionContext(() => new RecordingsManagerPage());
  return { page, index, dialogs, nav, player, resume };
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
});
