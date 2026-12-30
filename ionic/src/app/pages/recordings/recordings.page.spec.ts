import { ElementRef, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { AlertController, IonRouterOutlet, NavController, Platform } from '@ionic/angular';
import { TranslocoService } from '@jsverse/transloco';
import { Subject, firstValueFrom } from 'rxjs';

import type { PendingRecording, RecorderState } from '../../audio/native/recorder';
import { provideAppTransloco } from '../../i18n/transloco';
import { EMPTY_PLAYER_STATE } from '../../logic/recordings/player-controller';
import { AppRecordings } from '../../recordings/app-recordings';
import { AppRecordingsIndex } from '../../recordings/app-recordings-index';
import { RecordingPlayerSession } from '../../recordings/player-session';
import { FRAMEWORK_DIALOG, RecordingDialogs } from '../../recordings/recording-dialogs';

import { RECENT_MENU, RECORDINGS_BACK_BUTTON_PRIORITY, RecordingsPage } from './recordings.page';

function state(phase: RecorderState['phase'], extra: Partial<RecorderState> = {}): RecorderState {
  return { phase, elapsedMs: 0, running: phase === 'RECORDING', target: null, lastEvent: null, pending: [], ...extra };
}

/** The page against a stand-in recorder whose `addListener` and `getState` resolve when the test says. */
function setUp({ render = false }: { render?: boolean } = {}) {
  let stateListener: ((state: RecorderState) => void) | undefined;
  const removed = vi.fn(async () => undefined);
  let resolveListener: () => void = () => undefined;
  let resolveState: (state: RecorderState) => void = () => undefined;
  const plugin = {
    addListener: vi.fn((_event: string, listener: (state: RecorderState) => void) => {
      stateListener = listener;
      return new Promise((resolve) => (resolveListener = () => resolve({ remove: removed })));
    }),
    getState: vi.fn(() => new Promise<RecorderState>((resolve) => (resolveState = resolve))),
    folderStatus: vi.fn(async () => ({ uri: 'content://tree/root', usable: true })),
    openFolder: vi.fn(async () => ({ opened: true })),
    start: vi.fn(async () => ({ started: true, foregroundService: true })),
    stop: vi.fn(async () => ({ stopping: true })),
    discard: vi.fn(async () => ({ discarded: true })),
    pickFolder: vi.fn(async (): Promise<{ cancelled?: boolean; uri?: string; usable: boolean }> => ({
      cancelled: true,
      usable: false,
    })),
    savePending: vi.fn(async () => undefined),
    deletePending: vi.fn(async () => undefined),
  };
  const recordings = {
    available: true,
    plugin,
    listVersion: signal(0),
    recent: vi.fn(async () => []),
    format: vi.fn(async () => ({ name: 'FLAC' })),
    folderUri: vi.fn(async (): Promise<string | null> => 'content://tree/root'),
    setFolderUri: vi.fn(async () => undefined),
    drainFinishedSaves: vi.fn(async () => undefined),
  };
  /** The dialogs answered, with the class that gives them their native look. */
  const alerts: { role: string; cssClass?: string | string[] }[] = [];
  /** Each alert's buttons by role, in the order they are drawn. */
  const alertButtons: string[][] = [];
  let alertRole = 'cancel';
  /** An alert stays open until this resolves (`holdAlerts`). */
  let alertAnswered: Promise<void> = Promise.resolve();
  let backHandler: ((next: () => void) => void) | undefined;
  const unsubscribe = vi.fn();
  const nav = { back: vi.fn(), navigateForward: vi.fn(async () => true) };
  const host = document.createElement('app-recordings');
  const stackWillChange = new Subject<{ enteringView: { element: HTMLElement } }>();
  const player = {
    state: signal(EMPTY_PLAYER_STATE),
    start: vi.fn(async () => undefined),
    suspend: vi.fn(async () => undefined),
    hold: vi.fn(),
    releaseHold: vi.fn(),
    open: vi.fn(),
    forget: vi.fn(),
    share: vi.fn(async () => true),
    pause: vi.fn(async () => undefined),
  };
  const dialogs = {
    toast: vi.fn(async () => undefined),
    rename: vi.fn(async (): Promise<string | null> => 'SUCCESS'),
    delete: vi.fn(async (): Promise<string | null> => 'SUCCESS'),
  };
  const index = {
    exists: vi.fn(async () => true),
    forgetRemoved: vi.fn(async () => undefined),
  };
  TestBed.configureTestingModule({
    providers: [
      { provide: AppRecordings, useValue: recordings },
      { provide: RecordingPlayerSession, useValue: player },
      // Its questions are the real ones, over the alerts below.
      { provide: RecordingDialogs, useFactory: () => Object.assign(new RecordingDialogs(), dialogs) },
      { provide: AppRecordingsIndex, useValue: index },
      {
        provide: AlertController,
        useValue: {
          create: async ({ cssClass, buttons }: { cssClass?: string | string[]; buttons: { role: string }[] }) => ({
            present: async () => undefined,
            onDidDismiss: async () => {
              await alertAnswered;
              alerts.push({ role: alertRole, cssClass });
              alertButtons.push(buttons.map((button) => button.role));
              return { role: alertRole };
            },
          }),
        },
      },
      render ? provideAppTransloco() : { provide: TranslocoService, useValue: { translate: (key: string) => key } },
      { provide: NavController, useValue: nav },
      { provide: IonRouterOutlet, useValue: { canGoBack: () => true, stackWillChange } },
      { provide: ElementRef, useValue: new ElementRef(host) },
      {
        provide: Platform,
        useValue: {
          backButton: {
            subscribeWithPriority: vi.fn((priority: number, handler: (next: () => void) => void) => {
              expect(priority).toBe(RECORDINGS_BACK_BUTTON_PRIORITY);
              backHandler = handler;
              return { unsubscribe };
            }),
          },
        },
      },
    ],
  });
  // Drawn, the page keeps its own player (component provider): the stand-in takes its place there too.
  if (render) {
    TestBed.overrideComponent(RecordingsPage, {
      set: { providers: [{ provide: RecordingPlayerSession, useValue: player }] },
    });
  }
  const fixture = render ? TestBed.createComponent(RecordingsPage) : null;
  const page = fixture?.componentInstance ?? TestBed.runInInjectionContext(() => new RecordingsPage());
  return {
    page,
    fixture,
    alertButtons,
    plugin,
    recordings,
    player,
    dialogs,
    index,
    removed,
    nav,
    alerts,
    unsubscribe,
    setAlertRole: (role: string) => (alertRole = role),
    /** The outlet shows another page over this one, and then this one again. */
    cover: () => stackWillChange.next({ enteringView: { element: document.createElement('app-over') } }),
    uncover: () => stackWillChange.next({ enteringView: { element: host } }),
    /** The alerts from now on stay open until the returned function is called. */
    holdAlerts: () => {
      let answer: () => void = () => undefined;
      alertAnswered = new Promise((resolve) => (answer = resolve));
      return answer;
    },
    emit: (next: RecorderState) => stateListener?.(next),
    resolveListener: () => resolveListener(),
    resolveState: (next: RecorderState) => resolveState(next),
    pressSystemBack: () => {
      const next = vi.fn();
      backHandler?.(next);
      return next;
    },
  };
}

/** A recording of mine in «πρόσφατες». */
const OWNED = {
  rootUri: 'content://tree/root',
  uri: 'content://tree/root/document/a.flac',
  name: 'a.flac',
  mimeType: 'audio/flac',
  parentUri: 'content://tree/root/document',
  relativePath: 'a.flac',
  parentRelativePath: '/',
  createdTs: 1,
  updatedTs: 1,
};

/** ngOnInit up to the end, with the plugin answering at once. */
async function opened(rig: ReturnType<typeof setUp>, initial: RecorderState): Promise<void> {
  const init = rig.page.ngOnInit();
  await vi.waitFor(() => expect(rig.plugin.addListener).toHaveBeenCalled());
  rig.resolveListener();
  await vi.waitFor(() => expect(rig.plugin.getState).toHaveBeenCalled());
  rig.resolveState(initial);
  await init;
}

describe('RecordingsPage', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("asks before leaving when Android's back is pressed while recording, and steps aside otherwise", async () => {
    const rig = setUp();
    await opened(rig, state('RECORDING'));
    rig.page.ionViewDidEnter();

    rig.setAlertRole('save');
    const passedOn = rig.pressSystemBack();
    await vi.waitFor(() => expect(rig.nav.back).toHaveBeenCalled());
    expect(passedOn).not.toHaveBeenCalled();
    expect(rig.alerts).toEqual([{ role: 'save', cssClass: FRAMEWORK_DIALOG }]);
    // One under the other, as natively: stop and save first, cancel last.
    expect(rig.alertButtons).toEqual([['save', 'destructive', 'cancel']]);
    expect(rig.plugin.stop).toHaveBeenCalled();

    rig.emit(state('IDLE'));
    expect(rig.pressSystemBack()).toHaveBeenCalled();

    rig.page.ionViewWillLeave();
    expect(rig.unsubscribe).toHaveBeenCalled();
    rig.page.ngOnDestroy();
  });

  it('asks in the framework dialog before changing a chosen folder, and «Ακύρωση» there changes and says nothing', async () => {
    const rig = setUp();
    await opened(rig, state('IDLE'));
    await vi.waitFor(() => expect(rig.page.folderInfo()?.uri).toBe('content://tree/root'));
    await rig.page.chooseFolder();
    expect(rig.alerts).toEqual([{ role: 'cancel', cssClass: FRAMEWORK_DIALOG }]);
    expect(rig.plugin.pickFolder).not.toHaveBeenCalled();
    expect(rig.page.folderInfo()?.uri).toBe('content://tree/root');
    expect(rig.page.pageStatus().key).toBe('recordings_ready');
    rig.page.ngOnDestroy();
  });

  it('asks before the picker even with no folder, and backing out of the picker says the change was cancelled', async () => {
    const rig = setUp();
    rig.recordings.folderUri.mockResolvedValue(null);
    await opened(rig, state('IDLE'));
    rig.dialogs.toast.mockClear();
    rig.setAlertRole('confirm');
    await rig.page.chooseFolder();
    expect(rig.alerts).toEqual([{ role: 'confirm', cssClass: FRAMEWORK_DIALOG }]);
    expect(rig.plugin.pickFolder).toHaveBeenCalledTimes(2);
    expect(rig.page.pageStatus().key).toBe('recordings_folder_change_canceled');
    expect(rig.dialogs.toast).not.toHaveBeenCalled();
    rig.page.ngOnDestroy();
  });

  it('opens the picker by itself on a visit with no folder, once, and says with a toast that one is required', async () => {
    const rig = setUp();
    rig.recordings.folderUri.mockResolvedValue(null);
    await opened(rig, state('IDLE'));
    expect(rig.plugin.pickFolder).toHaveBeenCalledTimes(1);
    expect(rig.page.pageStatus().key).toBe('recordings_folder_required');
    expect(rig.dialogs.toast).toHaveBeenCalledWith('recordings_folder_required');
    expect(rig.plugin.folderStatus).not.toHaveBeenCalled();
    rig.page.ngOnDestroy();
  });

  it('opens the picker by itself when the stored folder is no longer usable, and keeps the folder picked there', async () => {
    const rig = setUp();
    rig.plugin.folderStatus.mockResolvedValue({ uri: 'content://tree/root', usable: false });
    rig.plugin.pickFolder.mockResolvedValueOnce({ uri: 'content://tree/new', usable: true });
    await opened(rig, state('IDLE'));
    expect(rig.plugin.pickFolder).toHaveBeenCalledTimes(1);
    expect(rig.recordings.setFolderUri).toHaveBeenCalledWith('content://tree/new');
    expect(rig.page.folderInfo()).toEqual({ uri: 'content://tree/new', usable: true });
    expect(rig.page.pageStatus().key).toBe('recordings_folder_selected');
    expect(rig.dialogs.toast).not.toHaveBeenCalled();
    rig.page.ngOnDestroy();
  });

  it('shows no «my recordings» while the stored folder is not usable, as natively, and lists them again once it is', async () => {
    const rig = setUp();
    rig.recordings.recent.mockResolvedValue([OWNED] as never[]);
    // A folder deleted in Files keeps its uri, but the iPhone says it is not usable (ClickUp 1amndjnvy94).
    rig.plugin.folderStatus.mockResolvedValue({ uri: 'content://tree/root', usable: false });
    rig.plugin.pickFolder.mockResolvedValueOnce({ cancelled: true, usable: false });
    await opened(rig, state('IDLE'));
    TestBed.tick();
    await vi.waitFor(() => expect(rig.page.recentLoading()).toBe(0));
    expect(rig.page.recent()).toEqual([]);
    rig.plugin.folderStatus.mockResolvedValue({ uri: 'content://tree/root', usable: true });
    // A save is where a folder turns out back: the folder line, and the list with it, follow it.
    rig.emit(state('IDLE'));
    await vi.waitFor(() => expect(rig.page.recent()).toEqual([OWNED]));
    rig.page.ngOnDestroy();
  });

  it('does not open the picker by itself when the folder is ready', async () => {
    const rig = setUp();
    await opened(rig, state('IDLE'));
    expect(rig.plugin.pickFolder).not.toHaveBeenCalled();
    rig.page.ngOnDestroy();
  });

  it('says with a toast that a folder is needed, then opens the picker, on «Έναρξη» or «Αποθήκευση» without one', async () => {
    const rig = setUp();
    rig.recordings.folderUri.mockResolvedValue(null);
    await opened(rig, state('IDLE'));
    rig.plugin.pickFolder.mockClear();
    rig.dialogs.toast.mockClear();

    await rig.page.start();
    expect(rig.plugin.start).not.toHaveBeenCalled();
    expect(rig.dialogs.toast.mock.calls).toEqual([['recordings_select_folder_first'], ['recordings_folder_required']]);
    expect(rig.plugin.pickFolder).toHaveBeenCalledTimes(1);

    rig.dialogs.toast.mockClear();
    rig.plugin.pickFolder.mockResolvedValueOnce({ uri: 'content://tree/new', usable: true });
    const kept = { id: 'p1', baseName: 'a', durationMs: 1000, label: null, busy: false };
    await rig.page.savePending(kept as never);
    expect(rig.dialogs.toast.mock.calls).toEqual([['recordings_select_folder_first']]);
    expect(rig.plugin.pickFolder).toHaveBeenCalledTimes(2);
    expect(rig.plugin.savePending).not.toHaveBeenCalled();
    expect(rig.page.pageStatus().key).toBe('recordings_folder_selected');

    await rig.page.savePending(kept as never);
    expect(rig.plugin.savePending).toHaveBeenCalledWith({ id: 'p1' });
    rig.page.ngOnDestroy();
  });

  it('opens no picker when the page was left while «Έναρξη» said a folder is needed', async () => {
    const rig = setUp();
    rig.recordings.folderUri.mockResolvedValue(null);
    await opened(rig, state('IDLE'));
    rig.plugin.pickFolder.mockClear();
    rig.dialogs.toast.mockImplementationOnce(async () => {
      rig.page.ngOnDestroy();
      return undefined;
    });
    await rig.page.start();
    expect(rig.plugin.pickFolder).not.toHaveBeenCalled();
  });

  it("lets a failed save's error give way to a newly picked folder, as natively", async () => {
    const rig = setUp();
    await opened(rig, state('ERROR', { lastEvent: { kind: 'saveFailed' } }));
    expect(rig.page.status().key).toBe('recordings_error_save');
    rig.setAlertRole('confirm');
    rig.plugin.pickFolder.mockResolvedValueOnce({ uri: 'content://tree/new', usable: true });
    await rig.page.chooseFolder();
    expect(rig.page.phase()).toBe('IDLE');
    expect(rig.page.status().key).toBe('recordings_folder_selected');
    rig.page.ngOnDestroy();
  });

  it('drops a recording deleted outside the app when it is opened or shared, with the native status and toast', async () => {
    const rig = setUp();
    await opened(rig, state('IDLE'));
    rig.index.exists.mockResolvedValue(false);

    await rig.page.play(OWNED);
    expect(rig.player.open).not.toHaveBeenCalled();
    expect(rig.dialogs.toast).toHaveBeenCalledWith('recordings_error_removed');
    expect(rig.page.status().key).toBe('recordings_error_removed');
    expect(rig.index.forgetRemoved).toHaveBeenCalledWith(expect.objectContaining({ uri: OWNED.uri }));

    await rig.page.recentAction(OWNED, 'share');
    expect(rig.player.share).not.toHaveBeenCalled();
    expect(rig.index.forgetRemoved).toHaveBeenCalledTimes(2);

    rig.index.exists.mockResolvedValue(true);
    await rig.page.play(OWNED);
    expect(rig.player.open).toHaveBeenCalled();
    rig.page.ngOnDestroy();
  });

  it("says a rename or delete of a recording removed outside the app in this page's words, on the status line too", async () => {
    const rig = setUp();
    await opened(rig, state('IDLE'));
    rig.dialogs.rename.mockResolvedValueOnce('REMOVED');
    await rig.page.recentAction(OWNED, 'rename');
    expect(rig.dialogs.rename).toHaveBeenCalledWith(
      OWNED.rootUri,
      expect.anything(),
      expect.any(Function),
      'recordings_error_removed',
    );
    expect(rig.page.status().key).toBe('recordings_error_removed');

    rig.dialogs.delete.mockResolvedValueOnce('SUCCESS');
    await rig.page.recentAction(OWNED, 'delete');
    expect(rig.dialogs.delete).toHaveBeenCalledWith(
      OWNED.rootUri,
      expect.anything(),
      expect.any(Function),
      'recordings_error_removed',
    );
    rig.page.ngOnDestroy();
  });

  it('says a refused microphone with a toast, on the status line and as the error state, as natively', async () => {
    const rig = setUp();
    await opened(rig, state('IDLE'));
    rig.plugin.start.mockRejectedValueOnce(Object.assign(new Error('denied'), { code: 'MIC_DENIED' }));
    await rig.page.start();
    expect(rig.dialogs.toast).toHaveBeenCalledWith('recordings_microphone_permission_required');
    expect(rig.page.status().key).toBe('recordings_microphone_permission_required');
    // The error state, as natively: its icon and crimson line, and Start stays to try again.
    expect(rig.page.phase()).toBe('ERROR');
    expect(rig.page.active()).toBe(false);
    // An idle state from the session keeps it; a recording that runs ends it.
    rig.emit(state('IDLE', { lastEvent: { type: 'SAVED', name: 'old.flac' } as never }));
    expect(rig.page.phase()).toBe('ERROR');
    expect(rig.page.status().key).toBe('recordings_microphone_permission_required');
    rig.emit(state('RECORDING'));
    expect(rig.page.phase()).toBe('RECORDING');
    rig.page.ngOnDestroy();
  });

  it('shows a refused microphone even before the first snapshot, and a folder pick ends it', async () => {
    const rig = setUp();
    const init = rig.page.ngOnInit();
    rig.plugin.start.mockRejectedValueOnce(Object.assign(new Error('denied'), { code: 'MIC_DENIED' }));
    rig.page.folderInfo.set({ uri: 'content://tree/root', usable: true } as never);
    await rig.page.start();
    expect(rig.page.state()).toBeNull();
    expect(rig.page.phase()).toBe('ERROR');
    await vi.waitFor(() => expect(rig.plugin.addListener).toHaveBeenCalled());
    rig.resolveListener();
    await vi.waitFor(() => expect(rig.plugin.getState).toHaveBeenCalled());
    rig.resolveState(state('IDLE'));
    await init;
    expect(rig.page.phase()).toBe('ERROR');
    rig.setAlertRole('confirm');
    rig.plugin.pickFolder.mockResolvedValueOnce({ uri: 'content://tree/other', usable: true });
    await rig.page.chooseFolder();
    expect(rig.page.phase()).toBe('IDLE');
    rig.page.ngOnDestroy();
  });

  it("puts the player card's «no app» on the status line", async () => {
    const rig = setUp();
    await opened(rig, state('IDLE'));
    rig.page.cardTold('recordings_open_recording_no_app');
    expect(rig.page.status().key).toBe('recordings_open_recording_no_app');
    rig.page.ngOnDestroy();
  });

  it('counts «my recordings» being read again, for the loading row under the list', async () => {
    const rig = setUp();
    const finishes: ((entries: never[]) => void)[] = [];
    rig.recordings.recent.mockImplementation(() => new Promise((resolve) => finishes.push(resolve)));
    await opened(rig, state('IDLE'));
    rig.recordings.listVersion.update((version) => version + 1);
    TestBed.tick();
    await vi.waitFor(() => expect(rig.page.recentLoading()).toBeGreaterThan(0));
    finishes.forEach((finish) => finish([]));
    await vi.waitFor(() => expect(rig.page.recentLoading()).toBe(0));
    rig.page.ngOnDestroy();
  });

  it('keeps the newer «my recordings» list when an older read ends last', async () => {
    const rig = setUp();
    const finishes: ((entries: never[]) => void)[] = [];
    await opened(rig, state('IDLE'));
    rig.recordings.recent.mockImplementation(() => new Promise((resolve) => finishes.push(resolve)));
    rig.recordings.listVersion.update((version) => version + 1);
    TestBed.tick();
    rig.recordings.listVersion.update((version) => version + 1);
    TestBed.tick();
    await vi.waitFor(() => expect(finishes.length).toBe(2));
    const newer = [{ uri: 'newer' }] as never[];
    finishes[1](newer);
    await vi.waitFor(() => expect(rig.page.recent()).toBe(newer));
    expect(rig.page.showRecentLoading()).toBe(rig.page.folderInfo()?.usable === true);
    finishes[0]([{ uri: 'older' }] as never[]);
    await vi.waitFor(() => expect(rig.page.recentLoading()).toBe(0));
    expect(rig.page.recent()).toBe(newer);
    expect(rig.page.showRecentLoading()).toBe(false);
    rig.page.ngOnDestroy();
  });

  it('has the native recent-row menu: open, analyse, rename, share, delete', () => {
    expect(RECENT_MENU.map((item) => item.id)).toEqual(['open', 'analyze', 'rename', 'share', 'delete']);
    expect(RECENT_MENU.at(-1)?.danger).toBe(true);
  });

  it('says what the chosen format is for, as the native gold box, and asks before leaving a recording', async () => {
    const rig = setUp();
    await opened(rig, state('IDLE'));
    expect(rig.page.formatDescription()).toBe('recordings_format_flac_description');
    rig.page.format.set('WAV');
    expect(rig.page.formatDescription()).toBe('recordings_format_wav_description');
    const back = vi.spyOn(rig.page, 'back').mockResolvedValue(undefined);
    rig.page.backAction();
    expect(back).toHaveBeenCalledOnce();
    rig.page.ngOnDestroy();
  });

  it('goes back only once when back is pressed twice while the page leaves', async () => {
    const rig = setUp();
    await opened(rig, state('IDLE'));
    await rig.page.back();
    await rig.page.back();
    expect(rig.nav.back).toHaveBeenCalledOnce();
    rig.page.ngOnDestroy();
  });

  it('asks once when back is pressed again before the answer, and one answer is enough', async () => {
    const rig = setUp();
    await opened(rig, state('RECORDING'));
    rig.page.ionViewDidEnter();
    rig.setAlertRole('save');
    const answer = rig.holdAlerts();
    const presses = [rig.page.back(), rig.page.back()];
    rig.pressSystemBack();
    answer();
    await Promise.all(presses);
    await vi.waitFor(() => expect(rig.nav.back).toHaveBeenCalledOnce());
    expect(rig.alerts).toHaveLength(1);
    expect(rig.plugin.stop).toHaveBeenCalledOnce();
    rig.page.ngOnDestroy();
  });

  it('asks nothing more while the answer is carried out, and asks again when that failed', async () => {
    const rig = setUp();
    await opened(rig, state('RECORDING'));
    rig.setAlertRole('destructive');
    let fail: (error: Error) => void = () => undefined;
    rig.plugin.discard.mockReturnValueOnce(new Promise((_resolve, reject) => (fail = reject)));
    const first = rig.page.back();
    await vi.waitFor(() => expect(rig.plugin.discard).toHaveBeenCalledOnce());
    await rig.page.back();
    expect(rig.alerts).toHaveLength(1);
    fail(new Error('refused'));
    await expect(first).rejects.toThrow('refused');
    expect(rig.nav.back).not.toHaveBeenCalled();
    await rig.page.back();
    expect(rig.alerts).toHaveLength(2);
    expect(rig.nav.back).toHaveBeenCalledOnce();
    rig.page.ngOnDestroy();
  });

  it('leaves at once, and only once, when back is pressed while the stopped recording is being saved', async () => {
    const rig = setUp();
    await opened(rig, state('RECORDING'));
    rig.setAlertRole('save');
    let stopped: () => void = () => undefined;
    rig.plugin.stop.mockReturnValueOnce(new Promise((resolve) => (stopped = () => resolve({ stopping: true }))));
    const first = rig.page.back();
    await vi.waitFor(() => expect(rig.plugin.stop).toHaveBeenCalledOnce());
    rig.emit(state('SAVING'));
    await rig.page.back();
    expect(rig.nav.back).toHaveBeenCalledOnce();
    stopped();
    await first;
    expect(rig.nav.back).toHaveBeenCalledOnce();
    rig.page.ngOnDestroy();
  });

  it('has an arrow that works again on a page shown again after its exit (1amndjnxrqv)', async () => {
    const rig = setUp();
    await opened(rig, state('IDLE'));
    await rig.page.back();
    rig.cover();
    rig.uncover();
    await rig.page.back();
    expect(rig.nav.back).toHaveBeenCalledTimes(2);
    rig.page.ngOnDestroy();
  });

  it('leaves alone a page opened over it while the answer is carried out, and asks nothing there (1amndjnxrqv)', async () => {
    const rig = setUp();
    await opened(rig, state('RECORDING'));
    rig.setAlertRole('save');
    let stopped: () => void = () => undefined;
    rig.plugin.stop.mockReturnValueOnce(new Promise((resolve) => (stopped = () => resolve({ stopping: true }))));
    const first = rig.page.back();
    await vi.waitFor(() => expect(rig.plugin.stop).toHaveBeenCalledOnce());
    rig.cover();
    stopped();
    await first;
    await rig.page.back();
    expect(rig.alerts).toHaveLength(1);
    expect(rig.nav.back).not.toHaveBeenCalled();
    rig.emit(state('IDLE'));
    rig.uncover();
    await rig.page.back();
    expect(rig.nav.back).toHaveBeenCalledOnce();
    rig.page.ngOnDestroy();
  });

  it('asks nothing more after the answer, while the page leaves and the recorder still says that it records', async () => {
    const rig = setUp();
    await opened(rig, state('RECORDING'));
    rig.setAlertRole('save');
    await rig.page.back();
    await rig.page.back();
    expect(rig.alerts).toHaveLength(1);
    expect(rig.nav.back).toHaveBeenCalledOnce();
    rig.page.ngOnDestroy();
  });

  it('asks once before the picker and before a delete, however quickly the button is pressed (1amndjnxrr0)', async () => {
    const rig = setUp();
    await opened(rig, state('IDLE'));
    rig.setAlertRole('confirm');
    let answer = rig.holdAlerts();
    const folder = [rig.page.chooseFolder(), rig.page.chooseFolder()];
    answer();
    await Promise.all(folder);
    expect(rig.plugin.pickFolder).toHaveBeenCalledOnce();
    expect(rig.alerts).toHaveLength(1);

    answer = rig.holdAlerts();
    const kept = { id: 'p1', baseName: 'kept', durationMs: 1000, label: null, busy: false } as PendingRecording;
    const deleted = [rig.page.deletePending(kept), rig.page.deletePending(kept)];
    answer();
    await Promise.all(deleted);
    expect(rig.plugin.deletePending).toHaveBeenCalledOnce();
    expect(rig.alerts).toHaveLength(2);
    expect(rig.alertButtons).toEqual([
      ['cancel', 'confirm'],
      ['cancel', 'confirm'],
    ]);
    rig.page.ngOnDestroy();
  });

  it('asks again at the next press when the user stayed', async () => {
    const rig = setUp();
    await opened(rig, state('RECORDING'));
    await rig.page.back();
    await rig.page.back();
    expect(rig.alerts).toHaveLength(2);
    expect(rig.nav.back).not.toHaveBeenCalled();
    rig.page.ngOnDestroy();
  });

  it('draws each state as natively: mic, dots, saving spinner, error icon and crimson line, busy kept row', async () => {
    const rig = setUp({ render: true });
    const transloco = TestBed.inject(TranslocoService);
    await firstValueFrom(transloco.load('el'));
    transloco.setActiveLang('el');
    vi.spyOn(rig.page, 'ngOnInit').mockResolvedValue(undefined);
    const root = rig.fixture!.nativeElement as HTMLElement;
    const draw = (next: RecorderState) => {
      rig.page.state.set(next);
      rig.fixture!.detectChanges();
      return {
        mark: root.querySelector('[data-testid="recordings-state"]')!.firstElementChild,
        timer: root.querySelector('[data-testid="recordings-elapsed"]'),
        status: root.querySelector('[data-testid="recordings-status"]')!,
      };
    };

    const idle = draw(state('IDLE'));
    expect(idle.mark?.getAttribute('name')).toBe('md-mic');
    expect(idle.timer).toBeNull();
    expect(root.querySelector('[data-testid="recordings-start"]')).not.toBeNull();

    const recording = draw(state('RECORDING'));
    expect(recording.mark?.classList).toContain('recordings-dot--live');
    expect(recording.timer?.classList).toContain('recordings-elapsed--live');

    expect(draw(state('PAUSED')).mark?.classList).toContain('recordings-dot--paused');
    expect(root.querySelector('[data-testid="recordings-resume"]')).not.toBeNull();

    const saving = draw(state('SAVING'));
    expect(saving.mark?.tagName).toBe('ION-SPINNER');
    expect(root.querySelector('[data-testid="recordings-start"]')).toBeNull();
    expect((root.querySelector('[data-testid="recordings-pause"]') as HTMLButtonElement).disabled).toBe(true);
    expect((root.querySelector('[data-testid="recordings-stop"]') as HTMLButtonElement).disabled).toBe(true);

    const error = draw(state('ERROR'));
    expect(error.mark?.getAttribute('name')).toBe('md-error-outline');
    expect(error.status.classList).toContain('recordings-status--error');

    draw(
      state('IDLE', {
        pending: [{ id: 'p1', baseName: 'kept', durationMs: 4000, busy: true, meta: { target: {} } } as never],
      }),
    );
    expect(root.querySelector('[data-testid="recordings-pending-busy"]')).not.toBeNull();
    root
      .querySelectorAll<HTMLButtonElement>('[data-testid="recordings-pending-row"] button')
      .forEach((button) => expect(button.disabled).toBe(true));
    rig.fixture!.destroy();
  });

  it('says with a toast when the picked folder cannot be kept, and keeps the folder it had', async () => {
    const rig = setUp();
    await opened(rig, state('IDLE'));
    rig.setAlertRole('confirm');
    rig.plugin.pickFolder.mockRejectedValueOnce(new Error('no permission'));
    await rig.page.chooseFolder();
    expect(rig.dialogs.toast).toHaveBeenCalledWith('recordings_folder_permission_error');
    expect(rig.page.pageStatus().key).toBe('recordings_folder_permission_error');
    expect(rig.page.folderInfo()?.uri).toBe('content://tree/root');
    rig.page.ngOnDestroy();
  });

  it('leaves no listener or ticker behind when closed while the listener is being added', async () => {
    vi.useFakeTimers();
    try {
      const rig = setUp();
      const init = rig.page.ngOnInit();
      await vi.waitFor(() => expect(rig.plugin.addListener).toHaveBeenCalled());
      rig.page.ngOnDestroy();
      rig.resolveListener();
      await init;
      expect(rig.removed).toHaveBeenCalled();
      expect(rig.plugin.getState).not.toHaveBeenCalled();
      rig.emit(state('RECORDING', { elapsedMs: 1000 }));
      expect(rig.page.state()).toBeNull();
      expect(vi.getTimerCount()).toBe(0);
    } finally {
      vi.useRealTimers();
    }
  });

  it('keeps a state event that came while the first snapshot was on its way', async () => {
    const rig = setUp();
    const init = rig.page.ngOnInit();
    await vi.waitFor(() => expect(rig.plugin.addListener).toHaveBeenCalled());
    rig.resolveListener();
    await vi.waitFor(() => expect(rig.plugin.getState).toHaveBeenCalled());
    rig.emit(state('PAUSED'));
    rig.resolveState(state('RECORDING'));
    await init;
    expect(rig.page.phase()).toBe('PAUSED');
    rig.page.ngOnDestroy();
  });

  it("shows what the page answers in place of a failed save's error, still as an error, until the recorder's next event, as natively", async () => {
    const rig = setUp();
    await opened(rig, state('IDLE'));
    const failed = state('ERROR', { lastEvent: { kind: 'keptInApp' } as never });
    rig.recordings.folderUri.mockResolvedValue(null);
    rig.emit(failed);
    await vi.waitFor(() => expect(rig.page.folderInfo()?.usable).toBe(false));
    expect(rig.page.status().key).toBe('recordings_kept_in_app');

    const kept = { id: 'p1', baseName: 'a', durationMs: 1000, label: null, busy: false };
    await rig.page.savePending(kept as never);
    expect(rig.page.status()).toEqual({ key: 'recordings_folder_required', args: [] });
    expect(rig.page.phase()).toBe('ERROR');

    rig.emit(failed);
    expect(rig.page.status().key).toBe('recordings_kept_in_app');
    // The folder looked at again answers nothing: the error stays.
    await new Promise((resolve) => setTimeout(resolve));
    expect(rig.page.status().key).toBe('recordings_kept_in_app');
    rig.page.ngOnDestroy();
  });

  it("shows what the user does next in place of the last save's outcome", async () => {
    const rig = setUp();
    await opened(rig, state('IDLE'));
    rig.emit(state('IDLE', { lastEvent: { kind: 'saved', fileName: 'a.flac', fellBackFrom: null } }));
    expect(rig.page.status().key).toBe('recordings_status_saved_template');
    // The folder line follows the save; let that check finish first.
    await vi.waitFor(() => expect(rig.plugin.folderStatus).toHaveBeenCalledTimes(2));
    await new Promise((resolve) => setTimeout(resolve));
    expect(rig.page.status().key).toBe('recordings_status_saved_template');

    rig.plugin.start.mockResolvedValueOnce({ started: false, foregroundService: false });
    await rig.page.start();
    expect(rig.page.status()).toEqual({ key: 'recordings_error_start', args: [] });
    rig.page.ngOnDestroy();
  });

  it('holds the player before a recording starts, lets it go when the start is refused, and suspends it on leaving', async () => {
    const rig = setUp();
    await opened(rig, state('IDLE'));
    await vi.waitFor(() => expect(rig.page.folderInfo()?.usable).toBe(true));
    expect(rig.player.start).toHaveBeenCalled();

    await rig.page.start();
    expect(rig.player.hold).toHaveBeenCalledTimes(1);
    expect(rig.player.releaseHold).not.toHaveBeenCalled();

    rig.plugin.start.mockResolvedValueOnce({ started: false, foregroundService: false });
    await rig.page.start();
    expect(rig.player.releaseHold).toHaveBeenCalledTimes(1);

    rig.page.ionViewWillLeave();
    expect(rig.player.suspend).toHaveBeenCalled();
    rig.page.ngOnDestroy();
  });

  it('opens the folder in another app, says so when none took it, and asks for a folder when none is ready, as natively', async () => {
    const rig = setUp();
    rig.page.folderInfo.set({ uri: 'content://tree/root', usable: true });
    await rig.page.openFolder();
    expect(rig.plugin.openFolder).toHaveBeenCalledWith({ title: 'recordings_open_folder_with' });
    expect(rig.dialogs.toast).not.toHaveBeenCalled();

    rig.plugin.openFolder.mockResolvedValueOnce({ opened: false });
    await rig.page.openFolder();
    expect(rig.page.status()).toEqual({ key: 'recordings_open_folder_no_app', args: [] });
    expect(rig.dialogs.toast).toHaveBeenLastCalledWith('recordings_open_folder_no_app');

    rig.plugin.openFolder.mockRejectedValueOnce(new Error('no activity'));
    await rig.page.openFolder();
    expect(rig.dialogs.toast).toHaveBeenCalledTimes(2);

    // The folder went away since the page last looked: a folder is asked for, not another app.
    rig.plugin.openFolder.mockResolvedValueOnce({ opened: false });
    rig.plugin.folderStatus.mockResolvedValueOnce({ uri: 'content://tree/root', usable: false });
    await rig.page.openFolder();
    expect(rig.page.folderInfo()).toEqual({ uri: 'content://tree/root', usable: false });
    expect(rig.page.status()).toEqual({ key: 'recordings_select_folder_first', args: [] });
    expect(rig.dialogs.toast).toHaveBeenLastCalledWith('recordings_select_folder_first');
    expect(rig.plugin.openFolder).toHaveBeenCalledTimes(4);

    rig.page.folderInfo.set({ usable: false });
    await rig.page.openFolder();
    expect(rig.plugin.openFolder).toHaveBeenCalledTimes(4);
    expect(rig.page.status()).toEqual({ key: 'recordings_select_folder_first', args: [] });
    expect(rig.dialogs.toast).toHaveBeenLastCalledWith('recordings_select_folder_first');
  });

  it('plays a recent recording of mine in the player', async () => {
    const rig = setUp();
    await rig.page.play({
      rootUri: 'content://tree/root',
      uri: 'content://doc/a.flac',
      name: 'a.flac',
      mimeType: 'audio/flac',
      parentUri: 'content://doc/root',
      relativePath: 'a.flac',
      parentRelativePath: '',
      createdTs: 1,
      updatedTs: 1,
    });
    expect(rig.player.open).toHaveBeenCalledWith({
      rootUri: 'content://tree/root',
      uri: 'content://doc/a.flac',
      name: 'a.flac',
      mimeType: 'audio/flac',
      relativePath: 'a.flac',
    });
  });

  it('opens «Διαχείριση ηχογραφήσεων» with a folder, and without one says so with a toast, as natively', async () => {
    const rig = setUp();
    rig.recordings.folderUri.mockResolvedValue(null);
    await rig.page.openManager();
    expect(rig.nav.navigateForward).not.toHaveBeenCalled();
    expect(rig.page.status()).toEqual({ key: 'recordings_select_folder_first', args: [] });
    expect(rig.dialogs.toast).toHaveBeenLastCalledWith('recordings_select_folder_first');

    rig.recordings.folderUri.mockResolvedValue('content://tree/root');
    await rig.page.openManager();
    expect(rig.nav.navigateForward).toHaveBeenCalledWith('/recordings/manage');
    expect(rig.dialogs.toast).toHaveBeenCalledOnce();
  });

  it('looks at the folder again on «Διαχείριση»: one deleted in Files since the page looked opens no manager', async () => {
    const rig = setUp();
    rig.page.folderInfo.set({ uri: 'content://tree/root', usable: true });
    rig.plugin.folderStatus.mockResolvedValueOnce({ uri: 'content://tree/root', usable: false });
    await rig.page.openManager();
    expect(rig.page.folderInfo()).toEqual({ uri: 'content://tree/root', usable: false });
    expect(rig.nav.navigateForward).not.toHaveBeenCalled();
    expect(rig.dialogs.toast).toHaveBeenLastCalledWith('recordings_select_folder_first');
  });

  it('opens no manager when the page was left while «Διαχείριση» looked at the folder', async () => {
    const rig = setUp();
    let answer: (status: { uri: string; usable: boolean }) => void = () => undefined;
    rig.plugin.folderStatus.mockImplementationOnce(() => new Promise((resolve) => (answer = resolve)));
    const tapped = rig.page.openManager();
    await vi.waitFor(() => expect(rig.plugin.folderStatus).toHaveBeenCalled());
    rig.page.ngOnDestroy();
    answer({ uri: 'content://tree/root', usable: true });
    await tapped;
    expect(rig.nav.navigateForward).not.toHaveBeenCalled();
    expect(rig.dialogs.toast).not.toHaveBeenCalled();
  });

  it('opens the analysis of a recent recording of mine, pausing the player', () => {
    const rig = setUp();
    rig.page.analyze({
      rootUri: 'content://tree/root',
      uri: 'content://doc/a.flac',
      name: 'a.flac',
      mimeType: 'audio/flac',
      parentUri: 'content://doc/root',
      relativePath: 'a.flac',
      parentRelativePath: '',
      createdTs: 1,
      updatedTs: 1,
    });
    expect(rig.player.pause).toHaveBeenCalled();
    expect(rig.nav.navigateForward).toHaveBeenCalledWith('/recordings/analysis', {
      queryParams: { uri: 'content://doc/a.flac', rootUri: 'content://tree/root', name: 'a.flac' },
    });
  });
});
