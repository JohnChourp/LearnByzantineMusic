import { Component, type OnDestroy, type OnInit, computed, effect, inject, input, signal } from '@angular/core';
import type { PluginListenerHandle } from '@capacitor/core';
import {
  AlertController,
  IonButton,
  IonButtons,
  IonContent,
  IonHeader,
  IonIcon,
  IonSelect,
  IonSelectOption,
  IonTitle,
  IonToolbar,
  NavController,
} from '@ionic/angular';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { addIcons } from 'ionicons';
import { arrowBack, folderOpen, mic, pause, play, stop } from 'ionicons/icons';

import type { FolderInfo, PendingRecording, RecorderState } from '../../audio/native/recorder';
import type { OwnedRecordingEntry } from '../../logic/recordings/owned-recordings';
import { recordableFormats, type RecordingFormatName } from '../../logic/recordings/recording-format';
import { AppRecordings } from '../../recordings/app-recordings';
import {
  type StatusText,
  formatElapsed,
  isActive,
  isCapturing,
  pendingCaption,
  sessionStatus,
} from '../../recordings/recordings-view';

/**
 * «Ηχογραφήσεις», ported from the native `RecordingsActivity` (ClickUp 1amndjntq9a, PR 2a): the folder, the format,
 * the recorder with its timer, the recordings kept in the app, and the last 10 of mine. Managing, playing, sharing
 * and analysing them come in PR 3 and PR 4.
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
    IonHeader,
    IonToolbar,
    IonButtons,
    IonButton,
    IonTitle,
    IonContent,
    IonIcon,
    IonSelect,
    IonSelectOption,
    TranslocoPipe,
  ],
})
export class RecordingsPage implements OnInit, OnDestroy {
  readonly folder = input<string>();
  readonly matchPrefix = input<string>();
  readonly label = input<string>();

  private readonly recordings = inject(AppRecordings);
  private readonly alerts = inject(AlertController);
  private readonly transloco = inject(TranslocoService);
  private readonly nav = inject(NavController);

  readonly available = this.recordings.available;
  readonly formats = recordableFormats();
  readonly state = signal<RecorderState | null>(null);
  readonly folderInfo = signal<FolderInfo | null>(null);
  readonly format = signal<RecordingFormatName>('FLAC');
  readonly recent = signal<OwnedRecordingEntry[]>([]);
  /** The page's own line (ready, choose a folder, a folder outcome), shown when the session has nothing to say. */
  readonly pageStatus = signal<StatusText>({ key: 'recordings_ready', args: [] });
  readonly elapsed = signal('00:00');

  readonly phase = computed(() => this.state()?.phase ?? 'IDLE');
  readonly capturing = computed(() => isCapturing(this.phase()));
  readonly active = computed(() => isActive(this.phase()));
  readonly pending = computed<PendingRecording[]>(() => this.state()?.pending ?? []);
  readonly status = computed<StatusText>(() => {
    const state = this.state();
    return (state && sessionStatus(state, this.sawSessionChange())) ?? this.pageStatus();
  });
  /** What the recording is for: the session's while one runs, else this page's hymn. */
  readonly targetLabel = computed(() => (this.active() ? this.state()?.target?.label : this.label()) ?? null);

  /** A finished save's line shows only when this page saw it happen (`RecordingsActivity.sessionShown`). */
  private readonly sawSessionChange = signal(false);
  private listeners: PluginListenerHandle[] = [];
  private ticker: ReturnType<typeof setInterval> | undefined;
  private stateReceivedAt = 0;

  constructor() {
    addIcons({ arrowBack, folderOpen, mic, pause, play, stop });
    // The list follows every finished save and folder change.
    effect(() => {
      this.recordings.listVersion();
      void this.loadRecent();
    });
  }

  async ngOnInit(): Promise<void> {
    if (!this.available) return;
    const recorder = this.recordings.plugin;
    this.listeners.push(
      await recorder.addListener('state', (state) => {
        this.sawSessionChange.set(true);
        this.applyState(state);
        // A save is where a folder turns out gone or back: the folder line follows it.
        if (state.phase === 'IDLE' || state.phase === 'ERROR') void this.refreshFolder();
      }),
    );
    this.applyState(await recorder.getState());
    this.format.set((await this.recordings.format()).name);
    await this.refreshFolder();
    void this.recordings.drainFinishedSaves();
  }

  ngOnDestroy(): void {
    this.stopTicker();
    this.listeners.forEach((listener) => void listener.remove());
    this.listeners = [];
  }

  private applyState(state: RecorderState): void {
    this.state.set(state);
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
    this.folderInfo.set(info);
    this.pageStatus.set({ key: info.usable ? 'recordings_ready' : 'recordings_select_folder_first', args: [] });
  }

  private async loadRecent(): Promise<void> {
    if (!this.available) return;
    this.recent.set(await this.recordings.recent());
  }

  text(status: StatusText): string {
    return this.transloco.translate(status.key, { args: status.args });
  }

  pendingCaption(recording: PendingRecording): string {
    return pendingCaption(recording.durationMs, recording.label);
  }

  async chooseFolder(): Promise<void> {
    if (this.folderInfo()?.uri !== undefined && !(await this.confirm('recordings_change_folder_confirm'))) {
      this.pageStatus.set({ key: 'recordings_folder_change_canceled', args: [] });
      return;
    }
    try {
      const picked = await this.recordings.plugin.pickFolder();
      if (picked.cancelled || picked.uri === undefined) {
        if (this.folderInfo()?.uri !== undefined) {
          this.pageStatus.set({ key: 'recordings_folder_change_canceled', args: [] });
        }
        return;
      }
      await this.recordings.setFolderUri(picked.uri);
      this.folderInfo.set(picked);
      this.pageStatus.set({ key: 'recordings_folder_selected', args: [] });
    } catch {
      this.pageStatus.set({ key: 'recordings_folder_permission_error', args: [] });
    }
  }

  async chooseFormat(name: RecordingFormatName): Promise<void> {
    this.format.set(name);
    await this.recordings.setFormat(name);
  }

  async start(): Promise<void> {
    if (!this.folderInfo()?.usable) {
      this.pageStatus.set({ key: 'recordings_select_folder_first', args: [] });
      return;
    }
    const folder = this.folder();
    try {
      await this.recordings.plugin.start({
        folderSegments: folder ? folder.split('/').filter((segment) => segment !== '') : [],
        matchPrefix: this.matchPrefix() ?? null,
        label: this.label() ?? null,
      });
    } catch (error) {
      const code = (error as { code?: string }).code;
      this.pageStatus.set({
        key: code === 'MIC_DENIED' ? 'recordings_microphone_permission_required' : 'recordings_error_start',
        args: [],
      });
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

  savePending(recording: PendingRecording): void {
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

  /** Back: with a recording running, stop and save, discard, or stay (the native exit dialog). */
  async back(): Promise<void> {
    if (!this.capturing()) {
      void this.nav.back();
      return;
    }
    const alert = await this.alerts.create({
      header: this.transloco.translate('recordings_exit_recording_title'),
      message: this.transloco.translate('recordings_exit_recording_message'),
      buttons: [
        { text: this.transloco.translate('recordings_change_folder_cancel'), role: 'cancel' },
        { text: this.transloco.translate('recordings_exit_discard'), role: 'destructive' },
        { text: this.transloco.translate('recordings_exit_stop_save'), role: 'save' },
      ],
    });
    await alert.present();
    const { role } = await alert.onDidDismiss();
    if (role === 'save') {
      await this.recordings.plugin.stop();
    } else if (role === 'destructive') {
      await this.recordings.plugin.discard();
    } else {
      return;
    }
    void this.nav.back();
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
