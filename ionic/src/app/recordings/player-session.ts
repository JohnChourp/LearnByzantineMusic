import { DestroyRef, Injectable, inject, signal } from '@angular/core';
import { App } from '@capacitor/app';
import type { PluginListenerHandle } from '@capacitor/core';

import type { RecorderPhase } from '../audio/native/recorder';
import { RecordingFiles, type RecordingFilesPlugin } from '../audio/native/recording-files';
import { NativeAudioPlayer } from '../audio/native/recording-player';
import type { LoopMarkResult } from '../logic/recordings/loop-region';
import {
  EMPTY_PLAYER_STATE,
  PlayerController,
  type AudioPlayer,
  type PlayerState,
} from '../logic/recordings/player-controller';

import { AppRecordings } from './app-recordings';
import { AppRecordingsIndex } from './app-recordings-index';
import { isActive } from './recordings-view';

/** A recording to play, open or share: where it is, and what to call it. */
export interface PlayerSource {
  /** The picked folder: the iPhone opens its access with it. */
  rootUri: string;
  uri: string;
  name: string;
  mimeType: string | null;
  /** Its path in the picked folder, `/`-separated: a renamed, moved or deleted folder lets go of what is in it. */
  relativePath: string;
}

/** What the session needs of a player beyond [AudioPlayer]: the bridge's position is read ahead of use. */
export type SessionPlayer = AudioPlayer & { refresh(): Promise<void> };

/** As natively (`InAppPlayerViewModel.TICK_MS`): the position follows, and B is caught, 25 times a second. */
export const PLAYER_TICK_MS = 40;

/**
 * The in-app player of one page, ported from the native `InAppPlayerViewModel` (ClickUp 1amndjntq9a, PR 4a). Each
 * page provides its own (`providers: [RecordingPlayerSession]`), and it closes with the page.
 *
 * - Nothing plays while a recording is in progress: the recorder's `state` blocks it, and [hold] does at once
 *   before a start, as `holdForRecording`.
 * - Leaving the page ([suspend], from `ionViewWillLeave`) or the app going to the background releases the player;
 *   the recording, position, loop and tuning stay, and play prepares it again where it was.
 * - The bridge's position is read again before each tick, each loop mark and each pause, so the synchronous
 *   [PlayerController] sees where the native player is.
 * - A recording renamed, moved or deleted on any page ([AppRecordingsIndex.gone]) is let go of on every page.
 */
@Injectable()
export class RecordingPlayerSession {
  private readonly recordings = inject(AppRecordings);
  private files: RecordingFilesPlugin = RecordingFiles;
  private playerFor: (source: PlayerSource) => SessionPlayer = (source) =>
    new NativeAudioPlayer(source.rootUri, source.uri);
  private player: SessionPlayer | null = null;
  private source: PlayerSource | null = null;
  private recorderPhase: RecorderPhase = 'IDLE';
  private ticker: ReturnType<typeof setInterval> | undefined;
  private ticking = false;
  private handles: PluginListenerHandle[] = [];
  private started = false;
  private destroyed = false;

  readonly state = signal<PlayerState>(EMPTY_PLAYER_STATE);

  private readonly controller = new PlayerController<PlayerSource>(
    (source) => {
      const created = this.playerFor(source);
      this.player = created;
      return created;
    },
    (state) => this.follow(state),
  );

  constructor() {
    const gone = inject(AppRecordingsIndex).gone.subscribe((item) => this.forget(item));
    inject(DestroyRef).onDestroy(() => {
      gone.unsubscribe();
      this.destroy();
    });
  }

  /** For tests: the player factory and the files plugin. */
  useParts(parts: { playerFor: (source: PlayerSource) => SessionPlayer; files?: RecordingFilesPlugin }): void {
    this.playerFor = parts.playerFor;
    if (parts.files) this.files = parts.files;
  }

  /** Listens to the recorder and the app's background; on a device only. Called once, by the page. */
  async start(): Promise<void> {
    if (this.started || !this.recordings.available) return;
    this.started = true;
    const recorder = this.recordings.plugin;
    try {
      this.keep(await recorder.addListener('state', (state) => this.followRecorder(state.phase)));
      this.keep(await App.addListener('pause', () => void this.suspend()));
      if (!this.destroyed) this.followRecorder((await recorder.getState()).phase);
    } catch (error) {
      console.error('The player cannot follow the recorder or the app.', error);
    }
  }

  /** The recording the player has open, if any. */
  get openUri(): string | null {
    return this.state().phase === 'EMPTY' ? null : (this.source?.uri ?? null);
  }

  open(source: PlayerSource): void {
    this.source = source;
    this.controller.open(source, source.name);
  }

  async toggle(): Promise<void> {
    if (this.state().phase === 'PLAYING') await this.pause();
    else this.controller.play();
  }

  async pause(): Promise<void> {
    await this.player?.refresh();
    this.controller.pause();
  }

  seekTo(positionMs: number): void {
    this.controller.seekTo(positionMs);
  }

  setSpeed(speed: number): void {
    this.controller.setSpeed(speed);
  }

  setShift(moria: number): void {
    this.controller.setShift(moria);
  }

  resetTuning(): void {
    this.controller.resetTuning();
  }

  async markLoopStart(): Promise<LoopMarkResult> {
    await this.refreshIfPlaying();
    return this.controller.markLoopStart();
  }

  async markLoopEnd(): Promise<LoopMarkResult> {
    await this.refreshIfPlaying();
    return this.controller.markLoopEnd();
  }

  clearLoop(): void {
    this.controller.clearLoop();
  }

  /** The page was left or the app went to the background: the player is released, everything else kept. */
  async suspend(): Promise<void> {
    await this.refreshIfPlaying();
    this.controller.suspend();
  }

  close(): void {
    this.source = null;
    this.controller.close();
  }

  /** Closes the player if it has [item] open, or a recording inside it: that was renamed, moved or deleted. */
  forget(item: { type: 'FOLDER' | 'AUDIO_FILE'; uri: string; relativePath: string }): void {
    const source = this.source;
    if (source === null) return;
    const inside =
      item.type === 'FOLDER' ? source.relativePath.startsWith(`${item.relativePath}/`) : source.uri === item.uri;
    if (inside) this.close();
  }

  /** Before a recording starts: pause at once, rather than when the recorder's state arrives. */
  hold(): void {
    this.controller.setBlocked(true);
  }

  /** After a start that did not happen: back to what the recorder last said. */
  releaseHold(): void {
    this.controller.setBlocked(isActive(this.recorderPhase));
  }

  /** Another app opens [source]: Android's chooser, the iPhone's share sheet. False when nothing took it. */
  async openExternally(source: PlayerSource, title: string): Promise<boolean> {
    try {
      return (await this.files.openExternally({ ...source, title })).opened;
    } catch {
      return false;
    }
  }

  /** The share sheet with a copy of [source]. False when the copy or the sheet failed. */
  async share(source: PlayerSource, title: string): Promise<boolean> {
    try {
      return (await this.files.share({ ...source, title })).shared;
    } catch {
      return false;
    }
  }

  /** The open recording, for the card's «Άνοιγμα σε άλλη εφαρμογή». */
  get openSource(): PlayerSource | null {
    return this.openUri === null ? null : this.source;
  }

  private followRecorder(phase: RecorderPhase): void {
    if (this.destroyed) return;
    this.recorderPhase = phase;
    this.controller.setBlocked(isActive(phase));
  }

  private follow(state: PlayerState): void {
    if (!state.title) this.player = null;
    this.state.set(state);
    if (state.phase === 'PLAYING') {
      this.ticker ??= setInterval(() => void this.tick(), PLAYER_TICK_MS);
    } else {
      this.stopTicker();
    }
  }

  private async tick(): Promise<void> {
    if (this.ticking) return;
    this.ticking = true;
    try {
      await this.player?.refresh();
      this.controller.tick();
    } finally {
      this.ticking = false;
    }
  }

  private async refreshIfPlaying(): Promise<void> {
    if (this.state().phase === 'PLAYING') await this.player?.refresh();
  }

  private stopTicker(): void {
    if (this.ticker !== undefined) clearInterval(this.ticker);
    this.ticker = undefined;
  }

  private keep(handle: PluginListenerHandle): void {
    if (this.destroyed) void handle.remove();
    else this.handles.push(handle);
  }

  private destroy(): void {
    this.destroyed = true;
    this.stopTicker();
    this.controller.close();
    this.handles.forEach((handle) => void handle.remove());
    this.handles = [];
  }
}
