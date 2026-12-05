import { LoopRegion } from './loop-region';
import { PlaybackTuning } from './playback-tuning';
import {
  type AudioPlayer,
  type AudioPlayerListener,
  PlayerController,
  type PlayerState,
  controlsEnabled,
  loopOf,
} from './player-controller';

/**
 * A fake player that behaves like Android's `MediaPlayer` where it matters (the native `PlayerTestKit.kt`):
 * above all, **a non-zero speed starts playback, even from pause**.
 */
class FakeAudioPlayer implements AudioPlayer {
  private listener: AudioPlayerListener | null = null;
  isPlaying = false;
  released = false;
  position = 0;
  readonly tunings: [number, number][] = [];
  readonly seeks: number[] = [];

  constructor(
    private readonly durationMs: number,
    private readonly failPrepare: boolean,
    private readonly refuseTuning: boolean,
    private readonly prepareAtOnce: boolean,
  ) {}

  prepare(listener: AudioPlayerListener): void {
    this.listener = listener;
    if (this.prepareAtOnce) this.finishPreparing();
  }

  finishPreparing(): void {
    if (this.failPrepare) this.listener?.onError();
    else this.listener?.onPrepared(this.durationMs);
  }

  start(): void {
    this.isPlaying = true;
  }

  pause(): void {
    this.isPlaying = false;
  }

  seekTo(positionMs: number): void {
    this.seeks.push(positionMs);
    this.position = positionMs;
  }

  setTuning(speed: number, pitchRatio: number): boolean {
    if (this.refuseTuning) return false;
    this.tunings.push([speed, pitchRatio]);
    if (speed !== 0) this.isPlaying = true;
    return true;
  }

  get positionMs(): number {
    return this.position;
  }

  release(): void {
    this.released = true;
    this.isPlaying = false;
  }

  complete(): void {
    this.isPlaying = false;
    this.listener?.onCompletion();
  }

  interrupt(): void {
    this.isPlaying = false;
    this.listener?.onInterrupted();
  }
}

class PlayerRig {
  readonly players: FakeAudioPlayer[] = [];
  failPrepare = false;
  refuseTuning = false;
  prepareAtOnce = true;
  factoryThrows = false;
  readonly controller: PlayerController<string>;

  constructor(durationMs = 60_000) {
    this.controller = new PlayerController<string>(() => {
      if (this.factoryThrows) throw new Error('no player for this file (fake)');
      const player = new FakeAudioPlayer(durationMs, this.failPrepare, this.refuseTuning, this.prepareAtOnce);
      this.players.push(player);
      return player;
    });
  }

  get player(): FakeAudioPlayer {
    return this.players[this.players.length - 1];
  }

  get state(): PlayerState {
    return this.controller.state;
  }

  playingAt(positionMs: number, name = 'recording_20260926_101500.flac'): this {
    this.controller.open(name, name);
    this.player.position = positionMs;
    return this;
  }
}

/** The native `PlayerLifecycleTest`. */
describe('the player around the page', () => {
  it('releases the player when the page is left, and keeps the rest', () => {
    const rig = new PlayerRig().playingAt(20_000);
    rig.controller.setSpeed(0.7);
    rig.controller.markLoopStart();
    rig.player.position = 25_000;
    rig.controller.markLoopEnd();
    rig.player.position = 23_000;

    rig.controller.suspend();

    expect(rig.players).toHaveLength(1);
    expect(rig.players[0].released).toBe(true);
    expect(rig.state.phase).toBe('PAUSED');
    expect(rig.state.positionMs).toBe(23_000);
    expect(rig.state.tuning.speed).toBe(Math.fround(0.7));
    expect(loopOf(rig.state)).toEqual(new LoopRegion(20_000, 25_000));
  });

  it('waits, paused where it stopped, when the player stops by itself', () => {
    const rig = new PlayerRig().playingAt(20_000);
    rig.player.position = 21_500;

    rig.player.interrupt();

    expect(rig.state.phase).toBe('PAUSED');
    expect(rig.state.positionMs).toBe(21_500);
    rig.controller.play();
    expect(rig.players).toHaveLength(1);
    expect(rig.player.isPlaying).toBe(true);
  });

  it('prepares a fresh player where it was on the next play', () => {
    const rig = new PlayerRig().playingAt(20_000);
    rig.controller.setSpeed(0.7);
    rig.controller.suspend();

    rig.controller.play();

    expect(rig.players).toHaveLength(2);
    expect(rig.player.seeks[0]).toBe(20_000);
    expect(rig.player.tunings.at(-1)).toEqual([Math.fround(0.7), 1]);
    expect(rig.player.isPlaying).toBe(true);
  });

  it('fails quietly on a file the device cannot decode, or cannot even open', () => {
    const rig = new PlayerRig();
    rig.failPrepare = true;
    rig.controller.open('chant.opus', 'chant.opus');
    expect(rig.state.phase).toBe('FAILED');
    expect(rig.state.title).toBe('chant.opus');
    expect(rig.player.released).toBe(true);
    rig.controller.play();
    expect(rig.state.phase).toBe('FAILED');

    const other = new PlayerRig();
    other.factoryThrows = true;
    other.controller.open('chant.opus', 'chant.opus');
    expect(other.state.phase).toBe('FAILED');
  });

  it('still plays, unchanged, on a device that refuses speed, and says so', () => {
    const rig = new PlayerRig();
    rig.refuseTuning = true;
    rig.playingAt(0);

    rig.controller.setSpeed(0.7);

    expect(rig.state.tuningAvailable).toBe(false);
    expect(rig.player.isPlaying).toBe(true);
    expect(rig.state.phase).toBe('PLAYING');
  });

  it('forgets the recording on close, but keeps speed and shift', () => {
    const rig = new PlayerRig().playingAt(0);
    rig.controller.setShift(3);

    rig.controller.close();

    expect(rig.state.phase).toBe('EMPTY');
    expect(rig.state.title).toBeNull();
    expect(rig.state.tuning.shiftMoria).toBe(3);
    expect(rig.player.released).toBe(true);
  });

  it('starts a new recording at its beginning without the old loop', () => {
    const rig = new PlayerRig().playingAt(20_000);
    rig.controller.markLoopStart();

    rig.controller.open('next.flac', 'next.flac');

    expect(rig.state.positionMs).toBe(0);
    expect(rig.state.loopStartMs).toBeNull();
    expect(rig.state.openCount).toBe(2);
    expect(rig.players[0].released).toBe(true);
  });

  it('ignores late callbacks of a replaced player', () => {
    const rig = new PlayerRig();
    rig.prepareAtOnce = false;
    rig.controller.open('first.flac', 'first.flac');
    rig.controller.open('second.flac', 'second.flac');
    rig.players[1].finishPreparing();

    rig.players[0].finishPreparing();

    expect(rig.state.title).toBe('second.flac');
    expect(rig.players[1].isPlaying).toBe(true);
    expect(rig.players[0].isPlaying).toBe(false);
  });
});

/** The native `PlayerLoopTest`. */
describe('the A-B loop', () => {
  const at = (rig: PlayerRig, positionMs: number) => (rig.player.position = positionMs);

  it('needs a recording, then A before B, at least half a second apart', () => {
    const empty = new PlayerRig();
    expect(empty.controller.markLoopStart()).toBe('UNAVAILABLE');
    expect(empty.controller.markLoopEnd()).toBe('UNAVAILABLE');

    const rig = new PlayerRig().playingAt(10_000);
    expect(rig.controller.markLoopEnd()).toBe('NEEDS_START');
    rig.controller.markLoopStart();
    at(rig, 8_000);
    expect(rig.controller.markLoopEnd()).toBe('BEFORE_START');
    at(rig, 10_000);
    expect(rig.controller.markLoopEnd()).toBe('BEFORE_START');
    at(rig, 10_300);
    expect(rig.controller.markLoopEnd()).toBe('TOO_SHORT');
    expect(loopOf(rig.state)).toBeNull();
  });

  it('goes back to A at B and keeps playing', () => {
    const rig = new PlayerRig().playingAt(10_000);
    rig.controller.markLoopStart();
    at(rig, 15_000);
    expect(rig.controller.markLoopEnd()).toBe('SET');
    expect(loopOf(rig.state)).toEqual(new LoopRegion(10_000, 15_000));

    at(rig, 14_000);
    rig.controller.tick();
    expect(rig.state.positionMs).toBe(14_000);

    at(rig, 15_030);
    rig.controller.tick();
    expect(rig.player.seeks.at(-1)).toBe(10_000);
    expect(rig.state.positionMs).toBe(10_000);
    expect(rig.player.isPlaying).toBe(true);
  });

  it('drops B when a new A is past it', () => {
    const rig = new PlayerRig().playingAt(10_000);
    rig.controller.markLoopStart();
    at(rig, 15_000);
    rig.controller.markLoopEnd();

    at(rig, 16_000);
    expect(rig.controller.markLoopStart()).toBe('SET');
    expect(rig.state.loopStartMs).toBe(16_000);
    expect(rig.state.loopEndMs).toBeNull();
  });

  it('goes round the loop again at the end of the file, and without one rewinds and waits', () => {
    const looped = new PlayerRig().playingAt(50_000);
    looped.controller.markLoopStart();
    at(looped, 60_000);
    looped.controller.markLoopEnd();
    looped.player.complete();
    expect(looped.player.seeks.at(-1)).toBe(50_000);
    expect(looped.player.isPlaying).toBe(true);
    expect(looped.state.phase).toBe('PLAYING');

    const plain = new PlayerRig().playingAt(59_000);
    plain.player.complete();
    expect(plain.player.seeks.at(-1)).toBe(0);
    expect(plain.state.phase).toBe('PAUSED');
    expect(plain.state.positionMs).toBe(0);
    expect(plain.player.isPlaying).toBe(false);
  });

  it('lets playback run on once the loop is cleared', () => {
    const rig = new PlayerRig().playingAt(10_000);
    rig.controller.markLoopStart();
    at(rig, 15_000);
    rig.controller.markLoopEnd();

    rig.controller.clearLoop();
    at(rig, 15_500);
    rig.controller.tick();

    expect(loopOf(rig.state)).toBeNull();
    expect(rig.state.positionMs).toBe(15_500);
  });
});

/** The native `PlayerParamsWhilePausedTest`: on Android a speed applied to a paused player starts it. */
describe('speed and shift while paused', () => {
  const pausedAt = (positionMs: number) => {
    const rig = new PlayerRig().playingAt(positionMs);
    rig.controller.pause();
    return rig;
  };

  it('wait while paused, and are applied as playback starts', () => {
    const rig = pausedAt(12_000);
    const before = rig.player.tunings.length;
    rig.controller.setSpeed(0.6);
    rig.controller.setShift(-3);

    expect(rig.player.isPlaying).toBe(false);
    expect(rig.state.phase).toBe('PAUSED');
    expect(rig.player.tunings).toHaveLength(before);
    expect(rig.state.tuning).toEqual(new PlaybackTuning(Math.fround(0.6), -3));

    rig.controller.play();
    expect(rig.player.tunings.at(-1)).toEqual([Math.fround(0.6), new PlaybackTuning(1, -3).pitchRatio]);
    expect(rig.player.isPlaying).toBe(true);
    expect(rig.state.phase).toBe('PLAYING');
  });

  it('apply at once while playing, and never retune a recording at normal speed for nothing', () => {
    const rig = new PlayerRig().playingAt(3_000);
    expect(rig.player.tunings).toEqual([]);
    rig.controller.setSpeed(0.8);
    expect(rig.player.tunings.at(-1)).toEqual([Math.fround(0.8), 1]);
    expect(rig.state.phase).toBe('PLAYING');
  });

  it('apply a return to normal on play too, not skip it', () => {
    const rig = new PlayerRig().playingAt(0);
    rig.controller.setSpeed(0.5);
    rig.controller.pause();
    rig.controller.resetTuning();
    expect(rig.player.isPlaying).toBe(false);
    rig.controller.play();
    expect(rig.player.tunings.at(-1)).toEqual([1, 1]);
  });
});

/** The native `PlayerBlockedWhileRecordingTest`: nothing plays into the microphone. */
describe('the player while a recording is in progress', () => {
  it('pauses what was playing and refuses to play until it is over', () => {
    const rig = new PlayerRig().playingAt(5_000);
    rig.controller.setBlocked(true);

    expect(rig.player.isPlaying).toBe(false);
    expect(rig.state.phase).toBe('PAUSED');
    expect(controlsEnabled(rig.state)).toBe(false);
    rig.controller.play();
    rig.controller.toggle();
    expect(rig.player.isPlaying).toBe(false);

    rig.controller.setBlocked(false);
    rig.controller.play();
    expect(rig.player.isPlaying).toBe(true);
  });

  it('lets a recording opened meanwhile wait instead of playing', () => {
    const rig = new PlayerRig();
    rig.controller.setBlocked(true);
    rig.controller.open('hymn.flac', 'hymn.flac');
    expect(rig.state.phase).toBe('PAUSED');
    expect(rig.player.isPlaying).toBe(false);
  });
});
