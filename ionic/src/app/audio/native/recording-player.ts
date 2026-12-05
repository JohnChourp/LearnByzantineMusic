import { type PluginListenerHandle, registerPlugin } from '@capacitor/core';

import type { AudioPlayer, AudioPlayerListener } from '../../logic/recordings/player-controller';

/**
 * The in-app player's media player (ClickUp 1amndjntq9a, PR 4a): Android's `MediaPlayer`
 * (`android/.../player/RecordingPlayerPlugin.kt`) and, on the iPhone, `AVAudioEngine` with a time-pitch unit
 * (`ios/App/App/RecordingPlayerPlugin.swift`). Each player has a [playerId] of TypeScript's, and its events carry it.
 */
export interface PlayerEvent {
  playerId: string;
  durationMs?: number;
  /** With `interrupted`: where the player stopped. */
  positionMs?: number;
}

export interface RecordingPlayerPlugin {
  /**
   * Starts preparing; `prepared` or `error` follows. [rootUri] is the picked folder, which the iPhone opens.
   * `interrupted` (the iPhone only) says the player stopped by itself: a route change or an interruption.
   */
  prepare(options: { playerId: string; rootUri: string; uri: string }): Promise<void>;
  start(options: { playerId: string }): Promise<void>;
  pause(options: { playerId: string }): Promise<void>;
  seekTo(options: { playerId: string; positionMs: number }): Promise<void>;
  /** On Android a non-zero speed also starts a paused player. */
  setTuning(options: { playerId: string; speed: number; pitchRatio: number }): Promise<{ applied: boolean }>;
  /** No [positionMs] when the native side has no such player: the adapter then keeps the last one. */
  position(options: { playerId: string }): Promise<{ positionMs?: number }>;
  release(options: { playerId: string }): Promise<void>;
  addListener(
    event: 'prepared' | 'error' | 'completion' | 'interrupted',
    listener: (event: PlayerEvent) => void,
  ): Promise<PluginListenerHandle>;
}

export const RecordingPlayer = registerPlugin<RecordingPlayerPlugin>('RecordingPlayer');

let nextPlayerId = 0;

/**
 * [AudioPlayer] over the plugin. The controller is synchronous and the bridge is not, so:
 * - calls go out in order and are not awaited;
 * - [positionMs] is the last position read: [refresh] reads it again, and the session calls it before each tick,
 *   each loop mark, a pause and a suspend. A read that went out before a seek is dropped: it would undo the seek;
 * - [setTuning] answers from the last answer: a device that refused speed once is told so the next time, and the
 *   card then says it cannot (natively it knows at once; the file still plays, unchanged, either way).
 */
export class NativeAudioPlayer implements AudioPlayer {
  readonly playerId = `player-${++nextPlayerId}`;
  private position = 0;
  private refused = false;
  private released = false;
  /** Counts seeks: a position read that a seek overtook is stale. */
  private seeks = 0;
  private handles: Promise<PluginListenerHandle>[] = [];

  constructor(
    private readonly rootUri: string,
    private readonly uri: string,
    private readonly plugin: RecordingPlayerPlugin = RecordingPlayer,
  ) {}

  prepare(listener: AudioPlayerListener): void {
    const mine = (event: PlayerEvent) => !this.released && event.playerId === this.playerId;
    this.handles = [
      this.plugin.addListener('prepared', (event) => {
        if (mine(event)) listener.onPrepared(event.durationMs ?? 0);
      }),
      this.plugin.addListener('error', (event) => {
        if (mine(event)) listener.onError();
      }),
      this.plugin.addListener('completion', (event) => {
        if (mine(event)) listener.onCompletion();
      }),
      this.plugin.addListener('interrupted', (event) => {
        if (!mine(event)) return;
        if (typeof event.positionMs === 'number') this.position = Math.max(0, Math.trunc(event.positionMs));
        listener.onInterrupted();
      }),
    ];
    // The listeners are in place before the native side can answer.
    void Promise.all(this.handles)
      .then(() => this.plugin.prepare({ playerId: this.playerId, rootUri: this.rootUri, uri: this.uri }))
      .catch(() => {
        if (!this.released) listener.onError();
      });
  }

  start(): void {
    this.send(() => this.plugin.start({ playerId: this.playerId }));
  }

  pause(): void {
    this.send(() => this.plugin.pause({ playerId: this.playerId }));
  }

  seekTo(positionMs: number): void {
    this.seeks += 1;
    this.position = positionMs;
    this.send(() => this.plugin.seekTo({ playerId: this.playerId, positionMs }));
  }

  setTuning(speed: number, pitchRatio: number): boolean {
    if (this.refused) return false;
    void this.plugin
      .setTuning({ playerId: this.playerId, speed, pitchRatio })
      .then(({ applied }) => {
        if (!applied && !this.released) this.refused = true;
      })
      .catch(() => (this.refused = true));
    return true;
  }

  get positionMs(): number {
    return this.position;
  }

  /** Reads the position again; a released player keeps its last one. */
  async refresh(): Promise<void> {
    if (this.released) return;
    const seeks = this.seeks;
    try {
      const { positionMs } = await this.plugin.position({ playerId: this.playerId });
      if (this.released || seeks !== this.seeks || typeof positionMs !== 'number') return;
      this.position = Math.max(0, Math.trunc(positionMs));
    } catch {
      // Kept: the next tick reads it again.
    }
  }

  release(): void {
    if (this.released) return;
    this.released = true;
    this.handles.forEach((handle) => void handle.then((it) => it.remove()).catch(() => undefined));
    this.send(() => this.plugin.release({ playerId: this.playerId }));
  }

  private send(call: () => Promise<unknown>): void {
    void call().catch(() => undefined);
  }
}
