import { Component, type OnDestroy, type OnInit, computed, effect, inject, input, signal } from '@angular/core';
import type { PluginListenerHandle } from '@capacitor/core';
import {
  AlertController,
  IonContent,
  IonIcon,
  IonRippleEffect,
  IonSpinner,
  NavController,
  Platform,
} from '@ionic/angular';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import type { Subscription } from 'rxjs';

import type { FolderInfo, PendingRecording, RecorderState } from '../../audio/native/recorder';
import { LessonHeroComponent } from '../../lessons/lesson-hero.component';
import type { OwnedRecordingEntry } from '../../logic/recordings/owned-recordings';
import { recordableFormats, recordingFormat, type RecordingFormatName } from '../../logic/recordings/recording-format';
import type { ManagerListItem } from '../../logic/recordings/recordings-index';
import { AppRecordings } from '../../recordings/app-recordings';
import { AppRecordingsIndex } from '../../recordings/app-recordings-index';
import { RecordingPlayerCardComponent } from '../../recordings/player-card/recording-player-card';
import { type PlayerSource, RecordingPlayerSession } from '../../recordings/player-session';
import { FRAMEWORK_DIALOG, RecordingDialogs } from '../../recordings/recording-dialogs';
import {
  type StatusText,
  formatElapsed,
  isActive,
  isCapturing,
  pendingCaption,
  sessionStatus,
} from '../../recordings/recordings-view';
import { type RowMenuItem, RowMenuComponent } from '../../recordings/row-menu/row-menu.component';
import { registerMaterialIcons } from '../../theme/material-icons';

/**
 * Above Ionic's own back navigation (0) and below its overlays (100): an open alert closes first, as it always does.
 */
export const RECORDINGS_BACK_BUTTON_PRIORITY = 10;

/** The recent row's ⋮ menu, as natively (`RecordingListItemRow`): open, analyse, rename, share, delete. */
export const RECENT_MENU: readonly RowMenuItem[] = [
  { id: 'open', labelKey: 'recordings_action_open_short', icon: 'md-play-arrow' },
  { id: 'analyze', labelKey: 'recordings_action_analyze_short', icon: 'md-graphic-eq' },
  { id: 'rename', labelKey: 'recordings_action_rename_short', icon: 'md-drive-file-rename-outline' },
  { id: 'share', labelKey: 'recordings_action_share', icon: 'md-share' },
  { id: 'delete', labelKey: 'recordings_action_delete_short', icon: 'md-delete-outline', danger: true },
];

/**
 * «Ηχογραφήσεις», ported from the native `RecordingsActivity` (ClickUp 1amndjntq9a, PR 2a): the folder, the format,
 * the recorder with its timer, the recordings kept in the app, and the last 10 of mine. Managing them is the
 * «Διαχείριση ηχογραφήσεων» page (PR 3). One of mine plays in the page's player when tapped, and its menu opens,
 * analyses, shares, renames or deletes it (PR 4a, PR 4b).
 *
 * The page only shows the native session and forwards taps: leaving it, or the WebView going away, stops nothing.
 * Opened for a hymn, the route's `folder` (sub-folders joined by `/`), `matchPrefix` and `label` say where the
 * recording goes, as the native `EXTRA_TARGET_*` did.
 */
@Component({
  selector: 'app-recordings',
  templateUrl: 'recordings.page.html',
  styleUrl: 'recordings.page.scss',
  imports: [
    IonContent,
    IonIcon,
    IonRippleEffect,
    IonSpinner,
    TranslocoPipe,
    LessonHeroComponent,
    RecordingPlayerCardComponent,
    RowMenuComponent,
  ],
  providers: [RecordingPlayerSession],
})
export class RecordingsPage implements OnInit, OnDestroy {
  readonly folder = input<string>();
  readonly matchPrefix = input<string>();
  readonly label = input<string>();

  private readonly recordings = inject(AppRecordings);
  private readonly alerts = inject(AlertController);
  private readonly transloco = inject(TranslocoService);
  private readonly nav = inject(NavController);
  private readonly platform = inject(Platform);
  private readonly dialogs = inject(RecordingDialogs);
  private readonly index = inject(AppRecordingsIndex);
  readonly player = inject(RecordingPlayerSession);

  readonly available = this.recordings.available;
  readonly formats = recordableFormats();
  readonly state = signal<RecorderState | null>(null);
  readonly folderInfo = signal<FolderInfo | null>(null);
  readonly format = signal<RecordingFormatName>('FLAC');
  /** What the chosen format is for, in the gold box under the chips, as natively (`descriptionResId`). */
  readonly formatDescription = computed(() => recordingFormat(this.format()).descriptionKey);
  /** The hero's back: with a recording running it asks first, as the native exit dialog. */
  readonly backAction = (): void => void this.back();
  readonly recent = signal<OwnedRecordingEntry[]>([]);
  readonly recentMenu = RECENT_MENU;
  /** «My recordings» being read again: the loading row under a list already shown, as natively. */
  readonly recentLoading = signal(0);
  /** The loading row under «my recordings»: a list already shown, being read again (`RecordingsLoadingRow`). */
  readonly showRecentLoading = computed(
    () => this.recentLoading() > 0 && this.recent().length > 0 && this.folderInfo()?.usable === true,
  );
  /** Each read gets the next number; a slower, older one never writes over a newer list. */
  private recentSerial = 0;
  /** The page's own line (ready, choose a folder, a folder outcome), shown when the session has nothing to say. */
  readonly pageStatus = signal<StatusText>({ key: 'recordings_ready', args: [] });
  readonly elapsed = signal('00:00');

  /**
   * The microphone was refused: the page shows the error (its icon, the crimson line) until a folder pick or a
   * recording that runs, as natively (`RecordingsActivity`, `RecordingStateUi.ERROR`). The page's own, so neither a
   * missing first snapshot nor a later idle state from the session drops it.
   */
  readonly micRefused = signal(false);
  readonly phase = computed(() => (this.micRefused() ? 'ERROR' : (this.state()?.phase ?? 'IDLE')));
  readonly capturing = computed(() => isCapturing(this.phase()));
  readonly active = computed(() => isActive(this.phase()));
  readonly pending = computed<PendingRecording[]>(() => this.state()?.pending ?? []);
  readonly status = computed<StatusText>(() => {
    const state = this.state();
    if (this.micRefused()) return this.pageStatus();
    const answer = this.answer();
    if (state?.phase === 'ERROR' && answer !== null) return answer;
    return (state && sessionStatus(state, this.sawSessionChange())) ?? this.pageStatus();
  });
  /** What the recording is for: the session's while one runs, else this page's hymn. */
  readonly targetLabel = computed(() => (this.active() ? this.state()?.target?.label : this.label()) ?? null);

  /** A finished save's line shows only when this page saw it happen (`RecordingsActivity.sessionShown`). */
  private readonly sawSessionChange = signal(false);
  /**
   * What the page last answered since the session's last event: it takes the line over from a failed save's error too,
   * which stays the error's (its icon, the crimson line), as natively (`setStatus`, until `renderSession`).
   */
  private readonly answer = signal<StatusText | null>(null);
  private listeners: PluginListenerHandle[] = [];
  private ticker: ReturnType<typeof setInterval> | undefined;
  private stateReceivedAt = 0;
  /** How many `state` events arrived: the first snapshot is applied only if none came before it. */
  private stateEvents = 0;
  private destroyed = false;
  private systemBack: Subscription | undefined;
  /** The picker opens by itself once per visit, as natively (`hasAttemptedInitialFolderRequest`). */
  private askedForFolder = false;
  /** The page is going back: a second press does nothing. */
  private leaving = false;
  /** The exit question is open, or its answer is being carried out: a second press opens no other (ClickUp 1amndjnxbqd). */
  private askingToLeave = false;

  constructor() {
    registerMaterialIcons();
    // The list follows every finished save and folder change.
    effect(() => {
      this.recordings.listVersion();
      void this.loadRecent();
    });
  }

  async ngOnInit(): Promise<void> {
    if (!this.available) return;
    void this.player.start();
    const recorder = this.recordings.plugin;
    const listener = await recorder.addListener('state', (state) => {
      if (this.destroyed) return;
      this.stateEvents += 1;
      this.sawSessionChange.set(true);
      this.answer.set(null);
      this.applyState(state);
      // A save is where a folder turns out gone or back: the folder line follows it.
      if (state.phase === 'IDLE' || state.phase === 'ERROR') void this.refreshFolder();
    });
    // Closed while the listener was being added: nothing of it may outlive the page.
    if (this.destroyed) {
      void listener.remove();
      return;
    }
    this.listeners.push(listener);
    const eventsBefore = this.stateEvents;
    const snapshot = await recorder.getState();
    // A `state` event that came meanwhile is newer than this snapshot.
    if (this.destroyed) return;
    if (this.stateEvents === eventsBefore) this.applyState(snapshot);
    this.format.set((await this.recordings.format()).name);
    await this.refreshFolder();
    void this.recordings.drainFinishedSaves();
    // No folder, or one that is gone or no longer granted: the picker opens by itself, once (`restoreSavedFolder`).
    if (!this.folderInfo()?.usable && !this.askedForFolder && !this.destroyed) {
      this.askedForFolder = true;
      await this.pickRequiredFolder();
    }
  }

  ngOnDestroy(): void {
    this.destroyed = true;
    this.releaseSystemBack();
    this.stopTicker();
    this.listeners.forEach((listener) => void listener.remove());
    this.listeners = [];
  }

  /** Android's back button and gesture ask the same as the toolbar's arrow while a recording runs. */
  ionViewDidEnter(): void {
    this.systemBack ??= this.platform.backButton.subscribeWithPriority(
      RECORDINGS_BACK_BUTTON_PRIORITY,
      (processNextHandler) => {
        if (this.capturing()) {
          void this.back();
        } else {
          processNextHandler();
        }
      },
    );
  }

  ionViewWillLeave(): void {
    this.releaseSystemBack();
    // Nothing plays on a page that is not shown.
    void this.player.suspend();
  }

  private releaseSystemBack(): void {
    this.systemBack?.unsubscribe();
    this.systemBack = undefined;
  }

  private applyState(state: RecorderState): void {
    if (this.destroyed) return;
    this.state.set(state);
    // A recording that runs, or a save of one, ends the refused microphone's error.
    if (isActive(state.phase)) this.micRefused.set(false);
    this.stateReceivedAt = Date.now();
    this.tick();
    if (state.running) {
      this.ticker ??= setInterval(() => this.tick(), 250);
    } else {
      this.stopTicker();
    }
  }

  private tick(): void {
    const state = this.state();
    if (!state) return;
    const grown = state.running ? Date.now() - this.stateReceivedAt : 0;
    this.elapsed.set(formatElapsed(state.elapsedMs + grown));
  }

  private stopTicker(): void {
    if (this.ticker !== undefined) clearInterval(this.ticker);
    this.ticker = undefined;
  }

  private async refreshFolder(): Promise<void> {
    const uri = await this.recordings.folderUri();
    const info = uri === null ? { usable: false } : await this.recordings.plugin.folderStatus();
    const wasUnusable = this.folderInfo()?.usable === false;
    this.folderInfo.set(info);
    // No usable folder, no «my recordings», as natively (`clearRootFolder`): a folder deleted in Files keeps its uri.
    if (!info.usable) this.clearRecent();
    else if (wasUnusable) void this.loadRecent();
    // Under a save's outcome, not in its place: only what the user does next replaces that line.
    this.pageStatus.set({ key: info.usable ? 'recordings_ready' : 'recordings_select_folder_first', args: [] });
  }

  /** The answer to what the user just did: it takes the status line over from the last save's outcome or error. */
  private say(key: string): void {
    this.sawSessionChange.set(false);
    this.answer.set({ key, args: [] });
    this.pageStatus.set({ key, args: [] });
  }

  private async loadRecent(): Promise<void> {
    if (!this.available) return;
    const serial = ++this.recentSerial;
    this.recentLoading.update((count) => count + 1);
    try {
      const entries = await this.recordings.recent();
      if (serial === this.recentSerial) this.recent.set(this.folderInfo()?.usable === false ? [] : entries);
    } finally {
      this.recentLoading.update((count) => count - 1);
    }
  }

  /** Empties «my recordings»; a read still on its way is not shown either. */
  private clearRecent(): void {
    this.recentSerial += 1;
    this.recent.set([]);
  }

  text(status: StatusText): string {
    return this.transloco.translate(status.key, { args: status.args });
  }

  pendingCaption(recording: PendingRecording): string {
    return pendingCaption(recording.durationMs, recording.label);
  }

  /**
   * «Αλλαγή φακέλου»: asked first, with a folder or without one, as natively. «Ακύρωση» in the dialog changes
   * nothing and says nothing; backing out of the picker keeps the folder and says so.
   */
  async chooseFolder(): Promise<void> {
    if (!(await this.confirm('recordings_change_folder_confirm'))) return;
    const picked = await this.pickFolder();
    if (picked === 'cancelled') this.say('recordings_folder_change_canceled');
  }

  /**
   * The picker when a folder is needed (the first visit, «Έναρξη» or «Αποθήκευση» without one): backing out says
   * the folder is required, with a toast, as natively (`FolderPickMode.INITIAL_REQUIRED`).
   */
  private async pickRequiredFolder(): Promise<void> {
    if (this.destroyed) return;
    const picked = await this.pickFolder();
    if (picked === 'cancelled' && !this.destroyed) await this.tell('recordings_folder_required');
  }

  /** The system picker; a folder whose permission cannot be kept is said with a toast, and nothing changes. */
  private async pickFolder(): Promise<'picked' | 'cancelled' | 'failed'> {
    try {
      const picked = await this.recordings.plugin.pickFolder();
      if (picked.cancelled || picked.uri === undefined) return 'cancelled';
      await this.recordings.setFolderUri(picked.uri);
      this.folderInfo.set(picked);
      // A failed save's error gives way to the new folder, as natively (ERROR back to IDLE on a pick).
      const state = this.state();
      if (state?.phase === 'ERROR') this.state.set({ ...state, phase: 'IDLE' });
      this.micRefused.set(false);
      this.say('recordings_folder_selected');
      return 'picked';
    } catch {
      if (!this.destroyed) await this.tell('recordings_folder_permission_error');
      return 'failed';
    }
  }

  /** «Έναρξη» or «Αποθήκευση» without a folder: say so with a toast, then the picker, as natively. */
  private async needFolder(): Promise<void> {
    await this.tell('recordings_select_folder_first');
    // A page left while the toast came up opens no picker (`pickRequiredFolder`).
    await this.pickRequiredFolder();
  }

  /**
   * «Άνοιγμα φακέλου»: the folder in another app, or a message when none opened it, as natively. A folder that went
   * away since the page last looked asks for a folder again, not for another app.
   */
  async openFolder(): Promise<void> {
    if (!this.folderInfo()?.usable) {
      await this.tell('recordings_select_folder_first');
      return;
    }
    const opened = await this.recordings.plugin
      .openFolder({ title: this.transloco.translate('recordings_open_folder_with') })
      .then(
        (answer) => answer.opened,
        () => false,
      );
    if (opened) return;
    await this.refreshFolder();
    await this.tell(this.folderInfo()?.usable ? 'recordings_open_folder_no_app' : 'recordings_select_folder_first');
  }

  /** The status line and a toast, for what a tap could not do. */
  private async tell(key: string): Promise<void> {
    this.say(key);
    await this.dialogs.toast(key);
  }

  async chooseFormat(name: RecordingFormatName): Promise<void> {
    this.format.set(name);
    await this.recordings.setFormat(name);
  }

  async start(): Promise<void> {
    if (!this.folderInfo()?.usable) {
      await this.needFolder();
      return;
    }
    const folder = this.folder();
    // Nothing plays into the microphone: the player pauses now, not when the recorder's state arrives.
    this.player.hold();
    try {
      const { started } = await this.recordings.plugin.start({
        folderSegments: folder ? folder.split('/').filter((segment) => segment !== '') : [],
        matchPrefix: this.matchPrefix() ?? null,
        label: this.label() ?? null,
      });
      // Refused (another recording, or a save of one, is still running): say so rather than nothing.
      if (!started) {
        this.player.releaseHold();
        this.say('recordings_error_start');
      }
    } catch (error) {
      this.player.releaseHold();
      const code = (error as { code?: string }).code;
      // A refused microphone is said with a toast too, and shown as the error (`micRefused`), as natively.
      if (code === 'MIC_DENIED') {
        this.micRefused.set(true);
        await this.tell('recordings_microphone_permission_required');
      } else this.say('recordings_error_start');
    }
  }

  pause(): void {
    void this.recordings.plugin.pause();
  }

  resume(): void {
    void this.recordings.plugin.resume();
  }

  stop(): void {
    void this.recordings.plugin.stop();
  }

  /** «Αποθήκευση» of a recording kept in the app: into the folder chosen now, or choose one first. */
  async savePending(recording: PendingRecording): Promise<void> {
    if (!this.folderInfo()?.usable) {
      await this.needFolder();
      return;
    }
    void this.recordings.plugin.savePending({ id: recording.id });
  }

  async deletePending(recording: PendingRecording): Promise<void> {
    const confirmed = await this.ask(
      this.transloco.translate('recordings_delete_confirm_title'),
      this.transloco.translate('recordings_pending_delete_confirm_message', { args: [recording.baseName] }),
      this.transloco.translate('recordings_delete_confirm_button'),
      this.transloco.translate('recordings_delete_cancel_button'),
    );
    if (confirmed) void this.recordings.plugin.deletePending({ id: recording.id });
  }

  /** A recording of mine in the player (PR 4a); one deleted outside the app leaves the list instead, as natively. */
  async play(entry: OwnedRecordingEntry): Promise<void> {
    if (!(await this.stillThere(entry))) return;
    this.player.open(sourceOf(entry));
  }

  /** The player card's «no app» goes to the status line too, as natively (`openRecordingInExternalPlayer`). */
  cardTold(key: string): void {
    this.say(key);
  }

  /** False, with the native «removed» status, toast and list update, when [entry] was deleted outside the app. */
  private async stillThere(entry: OwnedRecordingEntry): Promise<boolean> {
    if (await this.index.exists(entry.rootUri, entry.uri)) return true;
    if (!this.destroyed) await this.tell('recordings_error_removed');
    await this.index.forgetRemoved(itemOf(entry));
    return false;
  }

  /** «Ανάλυση φθόγγων» of a recording of mine (PR 4b): its own settings, as natively from this list. */
  analyze(entry: OwnedRecordingEntry): void {
    // Nothing plays behind the analysis.
    void this.player.pause();
    void this.nav.navigateForward('/recordings/analysis', {
      queryParams: { uri: entry.uri, rootUri: entry.rootUri, name: entry.name },
    });
  }

  /** What the recent row's menu chose (`RECENT_MENU`). */
  async recentAction(entry: OwnedRecordingEntry, data: string): Promise<void> {
    const item = itemOf(entry);
    if (data === 'open') {
      await this.play(entry);
    } else if (data === 'analyze') {
      this.analyze(entry);
    } else if (data === 'share') {
      if (!(await this.stillThere(entry))) return;
      const shared = await this.player.share(
        sourceOf(entry),
        this.transloco.translate('recordings_share_chooser_title'),
      );
      if (!shared) await this.dialogs.toast('recordings_share_failed');
    } else if (data === 'rename') {
      // The player lets go of it through `AppRecordingsIndex.gone`.
      const outcome = await this.dialogs.rename(entry.rootUri, item, () => !this.destroyed, 'recordings_error_removed');
      if (outcome === 'REMOVED' && !this.destroyed) this.say('recordings_error_removed');
    } else if (data === 'delete') {
      const outcome = await this.dialogs.delete(entry.rootUri, item, () => !this.destroyed, 'recordings_error_removed');
      if (outcome === 'REMOVED' && !this.destroyed) this.say('recordings_error_removed');
    }
  }

  /** «Διαχείριση ηχογραφήσεων»: the picked folder's recordings and sub-folders; without a folder a message, as natively. */
  async openManager(): Promise<void> {
    // Looked at now, as natively: a folder deleted in Files since the page last looked says so here.
    await this.refreshFolder();
    if (this.destroyed) return;
    if (!this.folderInfo()?.usable) {
      await this.tell('recordings_select_folder_first');
      return;
    }
    void this.nav.navigateForward('/recordings/manage');
  }

  /** Back: with a recording running, stop and save, discard, or stay (the native exit dialog). */
  async back(): Promise<void> {
    // Only the first press counts, as every page's own back (`injectPageBack`): a second one, while this page
    // leaves, would also leave the page below.
    if (this.leaving) return;
    if (!this.capturing()) {
      this.leaving = true;
      void this.nav.back();
      return;
    }
    if (this.askingToLeave) return;
    this.askingToLeave = true;
    try {
      if (!(await this.answerExitQuestion())) return;
    } finally {
      this.askingToLeave = false;
    }
    if (this.leaving) return;
    this.leaving = true;
    void this.nav.back();
  }

  /** The native exit dialog and what its answer asks of the recorder; false when the user stays. */
  private async answerExitQuestion(): Promise<boolean> {
    const alert = await this.alerts.create({
      cssClass: FRAMEWORK_DIALOG,
      header: this.transloco.translate('recordings_exit_recording_title'),
      message: this.transloco.translate('recordings_exit_recording_message'),
      // Three do not fit side by side: one under the other, the native dialog has its positive one first.
      buttons: [
        { text: this.transloco.translate('recordings_exit_stop_save'), role: 'save' },
        { text: this.transloco.translate('recordings_exit_discard'), role: 'destructive' },
        { text: this.transloco.translate('recordings_change_folder_cancel'), role: 'cancel' },
      ],
    });
    await alert.present();
    const { role } = await alert.onDidDismiss();
    if (role === 'save') {
      await this.recordings.plugin.stop();
    } else if (role === 'destructive') {
      await this.recordings.plugin.discard();
    } else {
      return false;
    }
    return true;
  }

  private confirm(prefix: string): Promise<boolean> {
    return this.ask(
      this.transloco.translate(`${prefix}_title`),
      this.transloco.translate(`${prefix}_message`),
      this.transloco.translate('recordings_change_folder_continue'),
      this.transloco.translate('recordings_change_folder_cancel'),
    );
  }

  private async ask(header: string, message: string, ok: string, cancel: string): Promise<boolean> {
    const alert = await this.alerts.create({
      cssClass: FRAMEWORK_DIALOG,
      header,
      message,
      buttons: [
        { text: cancel, role: 'cancel' },
        { text: ok, role: 'confirm' },
      ],
    });
    await alert.present();
    return (await alert.onDidDismiss()).role === 'confirm';
  }
}

function sourceOf(entry: OwnedRecordingEntry): PlayerSource {
  return {
    rootUri: entry.rootUri,
    uri: entry.uri,
    name: entry.name,
    mimeType: entry.mimeType,
    relativePath: entry.relativePath,
  };
}

/** A recording of mine as the manager's row, for its rename and delete. */
function itemOf(entry: OwnedRecordingEntry): ManagerListItem {
  return {
    type: 'AUDIO_FILE',
    name: entry.name,
    uri: entry.uri,
    parentUri: entry.parentUri,
    mimeType: entry.mimeType,
    relativePath: entry.relativePath,
    createdTs: entry.createdTs,
    updatedTs: entry.updatedTs,
  };
}
