import { LoopRegion, type LoopMarkResult } from './loop-region';
import { PlaybackTuning } from './playback-tuning';

/**
 * The in-app player's behaviour, ported from the native `player/PlayerController.kt` (ClickUp 1amndjntq9a, PR 4a):
 * open a recording, play and pause, seek, the A-B loop, speed and shift. Every decision is here, so the native
 * players (`RecordingPlayer` on Android and the iPhone) stay thin and the rules are tested without a device.
 *
 * **Two platform traps it is built around**, as natively:
 * - On Android, a speed applied to a paused `MediaPlayer` *starts* it. So speed and shift reach the player only
 *   while it plays, or as playback starts; changed while paused, they wait.
 * - The player is released when the page is left or the app goes to the background: nothing plays there.
 *   [suspend] keeps the recording, position, loop and tuning, and the next [play] prepares it again where it was.
 */

/** What [PlayerController] needs from a media player: the native plugin in the app, a fake in tests. */
export interface AudioPlayer {
  /** Starts preparing; the listener then hears [AudioPlayerListener.onPrepared] or [AudioPlayerListener.onError]. */
  prepare(listener: AudioPlayerListener): void;
  start(): void;
  pause(): void;
  seekTo(positionMs: number): void;
  /**
   * Speed and pitch factor. **On Android a non-zero speed also starts playback**, even from pause, so the
   * controller calls this only when it means to play. False when the device cannot apply them to this file.
   */
  setTuning(speed: number, pitchRatio: number): boolean;
  readonly positionMs: number;
  release(): void;
}

export interface AudioPlayerListener {
  onPrepared(durationMs: number): void;
  onError(): void;
  onCompletion(): void;
  /** The player stopped by itself (the iPhone's route change or interruption): it now waits, paused. */
  onInterrupted(): void;
}

export type PlayerPhase = 'EMPTY' | 'LOADING' | 'PAUSED' | 'PLAYING' | 'FAILED';

export interface PlayerState {
  phase: PlayerPhase;
  title: string | null;
  durationMs: number;
  positionMs: number;
  tuning: PlaybackTuning;
  loopStartMs: number | null;
  loopEndMs: number | null;
  /** A recording is in progress: nothing plays, it would go into the microphone. */
  blocked: boolean;
  /** False once the device refused speed or pitch for this file: it still plays, unchanged. */
  tuningAvailable: boolean;
  /** How many recordings were opened so far: a page scrolls its card into view when it changes. */
  openCount: number;
}

export const EMPTY_PLAYER_STATE: PlayerState = {
  phase: 'EMPTY',
  title: null,
  durationMs: 0,
  positionMs: 0,
  tuning: new PlaybackTuning(),
  loopStartMs: null,
  loopEndMs: null,
  blocked: false,
  tuningAvailable: true,
  openCount: 0,
};

export function loopOf(state: PlayerState): LoopRegion | null {
  if (state.loopStartMs === null || state.loopEndMs === null) return null;
  return LoopRegion.of(state.loopStartMs, state.loopEndMs, state.durationMs);
}

export function controlsEnabled(state: PlayerState): boolean {
  return !state.blocked && (state.phase === 'PAUSED' || state.phase === 'PLAYING');
}

function sameTuning(a: PlaybackTuning, b: PlaybackTuning): boolean {
  return a.speed === b.speed && a.shiftMoria === b.shiftMoria;
}

function clamp(value: number, low: number, high: number): number {
  return Math.min(high, Math.max(low, value));
}

function attempt(action: () => void): boolean {
  try {
    action();
    return true;
  } catch {
    return false;
  }
}

/** [S] identifies a recording: its uri in the app, a string in the tests. */
export class PlayerController<S> {
  private current: PlayerState = EMPTY_PLAYER_STATE;
  private source: S | null = null;
  private player: AudioPlayer | null = null;
  private playWhenReady = false;
  /** What the current player was last told; null: its own defaults, 1× and unshifted. */
  private appliedTuning: PlaybackTuning | null = null;

  constructor(
    private readonly playerFor: (source: S) => AudioPlayer,
    private readonly onChange: (state: PlayerState) => void = () => undefined,
  ) {}

  get state(): PlayerState {
    return this.current;
  }

  private update(change: (state: PlayerState) => PlayerState): void {
    this.current = change(this.current);
    this.onChange(this.current);
  }

  /** Selects [source] and starts it. A new recording starts at 0, with no loop; speed and shift carry over. */
  open(source: S, title: string): void {
    this.releasePlayer();
    this.source = source;
    this.update((it) => ({
      ...EMPTY_PLAYER_STATE,
      title,
      tuning: it.tuning,
      blocked: it.blocked,
      openCount: it.openCount + 1,
    }));
    this.load(true);
  }

  play(): void {
    const state = this.current;
    if (state.blocked) return;
    if (state.phase === 'LOADING') {
      this.playWhenReady = true;
    } else if (state.phase === 'PAUSED') {
      // Released when the page was left: prepare it again, and it resumes where it was.
      if (this.player === null) this.load(true);
      else this.startPlaying(this.player);
    }
  }

  pause(): void {
    this.playWhenReady = false;
    const player = this.player;
    if (player === null || this.current.phase !== 'PLAYING') return;
    attempt(() => player.pause());
    this.update((it) => ({ ...it, phase: 'PAUSED', positionMs: player.positionMs }));
  }

  toggle(): void {
    if (this.current.phase === 'PLAYING') this.pause();
    else this.play();
  }

  seekTo(positionMs: number): void {
    const state = this.current;
    if (state.phase !== 'PAUSED' && state.phase !== 'PLAYING') return;
    const target = clamp(Math.trunc(positionMs), 0, state.durationMs);
    const player = this.player;
    if (player !== null) attempt(() => player.seekTo(target));
    this.update((it) => ({ ...it, positionMs: target }));
  }

  setSpeed(speed: number): void {
    this.retune(this.current.tuning.withSpeed(speed));
  }

  setShift(moria: number): void {
    this.retune(this.current.tuning.withShift(moria));
  }

  resetTuning(): void {
    this.retune(new PlaybackTuning());
  }

  /** A at the current position. A mark B no longer fits after is dropped. */
  markLoopStart(): LoopMarkResult {
    const state = this.current;
    if (!this.hasMedia(state)) return 'UNAVAILABLE';
    const start = clamp(this.currentPositionMs(), 0, state.durationMs);
    const end =
      state.loopEndMs !== null && state.loopEndMs > start && LoopRegion.of(start, state.loopEndMs, state.durationMs)
        ? state.loopEndMs
        : null;
    this.update((it) => ({ ...it, loopStartMs: start, loopEndMs: end }));
    return 'SET';
  }

  /** B at the current position: after A, and far enough from it. */
  markLoopEnd(): LoopMarkResult {
    const state = this.current;
    if (!this.hasMedia(state)) return 'UNAVAILABLE';
    const start = state.loopStartMs;
    if (start === null) return 'NEEDS_START';
    const end = clamp(this.currentPositionMs(), 0, state.durationMs);
    if (end <= start) return 'BEFORE_START';
    if (LoopRegion.of(start, end, state.durationMs) === null) return 'TOO_SHORT';
    this.update((it) => ({ ...it, loopEndMs: end }));
    return 'SET';
  }

  clearLoop(): void {
    this.update((it) => ({ ...it, loopStartMs: null, loopEndMs: null }));
  }

  /** Called many times a second while playing: follows the position, and goes back to A at B. */
  tick(): void {
    const player = this.player;
    if (player === null || this.current.phase !== 'PLAYING') return;
    const position = player.positionMs;
    const backTo = loopOf(this.current)?.wrap(position) ?? null;
    if (backTo !== null) {
      attempt(() => player.seekTo(backTo));
      this.update((it) => ({ ...it, positionMs: backTo }));
    } else {
      this.update((it) => ({ ...it, positionMs: position }));
    }
  }

  /** While a recording is in progress nothing plays; what was playing pauses. */
  setBlocked(blocked: boolean): void {
    if (blocked) this.pause();
    this.update((it) => ({ ...it, blocked }));
  }

  /** The page was left or the app went to the background: the player is released and everything else kept. */
  suspend(): void {
    const player = this.player;
    if (player === null) return;
    const state = this.current;
    const position = state.phase === 'PLAYING' ? player.positionMs : state.positionMs;
    this.playWhenReady = false;
    this.releasePlayer();
    this.update((it) =>
      it.phase === 'LOADING' || it.phase === 'PAUSED' || it.phase === 'PLAYING'
        ? { ...it, phase: 'PAUSED', positionMs: position }
        : it,
    );
  }

  /** Forgets the recording. Speed and shift stay for the next one. */
  close(): void {
    this.releasePlayer();
    this.source = null;
    this.playWhenReady = false;
    this.update((it) => ({ ...EMPTY_PLAYER_STATE, tuning: it.tuning, blocked: it.blocked, openCount: it.openCount }));
  }

  private retune(tuning: PlaybackTuning): void {
    this.update((it) => ({ ...it, tuning }));
    // Only while playing: on Android a speed applied to a paused player starts it. A paused player takes the new
    // tuning as it next starts.
    const player = this.player;
    if (player !== null && this.current.phase === 'PLAYING') this.applyTuning(player);
  }

  private load(playAfter: boolean): void {
    const source = this.source;
    if (source === null) return;
    this.playWhenReady = playAfter;
    this.appliedTuning = null;
    this.update((it) => ({ ...it, phase: 'LOADING', tuningAvailable: true }));
    let created: AudioPlayer;
    try {
      created = this.playerFor(source);
    } catch {
      this.fail();
      return;
    }
    this.player = created;
    if (!attempt(() => created.prepare(this.listenerFor(created))) && this.player === created) this.fail();
  }

  private startPlaying(player: AudioPlayer): void {
    if (this.current.blocked) return;
    // Tuning first: on Android that alone starts playback; start() then only makes sure.
    this.applyTuning(player);
    if (!attempt(() => player.start())) {
      this.fail();
      return;
    }
    this.update((it) => ({ ...it, phase: 'PLAYING' }));
  }

  private applyTuning(player: AudioPlayer): void {
    const tuning = this.current.tuning;
    // A fresh player already plays 1×, unshifted: telling it so could only fail on a device without speed
    // control, for a change nobody asked for.
    if (sameTuning(tuning, this.appliedTuning ?? new PlaybackTuning())) return;
    let applied = false;
    attempt(() => {
      applied = player.setTuning(tuning.speed, tuning.pitchRatio);
    });
    if (applied) this.appliedTuning = tuning;
    else this.update((it) => ({ ...it, tuningAvailable: false }));
  }

  private listenerFor(owner: AudioPlayer): AudioPlayerListener {
    return {
      onPrepared: (durationMs) => {
        if (this.player !== owner) return;
        const duration = Math.max(0, Math.trunc(durationMs));
        const resumeAt = clamp(this.current.positionMs, 0, duration);
        if (resumeAt > 0) attempt(() => owner.seekTo(resumeAt));
        this.update((it) => ({ ...it, phase: 'PAUSED', durationMs: duration, positionMs: resumeAt }));
        const play = this.playWhenReady;
        this.playWhenReady = false;
        if (play) this.startPlaying(owner);
      },
      onError: () => {
        if (this.player === owner) this.fail();
      },
      onInterrupted: () => {
        if (this.player !== owner || this.current.phase !== 'PLAYING') return;
        this.update((it) => ({ ...it, phase: 'PAUSED', positionMs: owner.positionMs }));
      },
      onCompletion: () => {
        if (this.player !== owner) return;
        const loop = loopOf(this.current);
        const restartAt = loop?.startMs ?? 0;
        attempt(() => owner.seekTo(restartAt));
        this.update((it) => ({ ...it, phase: 'PAUSED', positionMs: restartAt }));
        // With a loop the passage goes round again; without one the recording waits at its start.
        if (loop !== null) this.startPlaying(owner);
      },
    };
  }

  private fail(): void {
    this.releasePlayer();
    this.playWhenReady = false;
    this.update((it) => ({ ...it, phase: 'FAILED' }));
  }

  private releasePlayer(): void {
    const player = this.player;
    if (player === null) return;
    this.player = null;
    this.appliedTuning = null;
    attempt(() => player.release());
  }

  private hasMedia(state: PlayerState): boolean {
    return (state.phase === 'PAUSED' || state.phase === 'PLAYING') && state.durationMs > 0;
  }

  private currentPositionMs(): number {
    const player = this.player;
    return player !== null && this.current.phase === 'PLAYING' ? player.positionMs : this.current.positionMs;
  }
}
