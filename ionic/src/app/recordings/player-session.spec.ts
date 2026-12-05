import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Subject } from 'rxjs';

import type { RecorderState } from '../audio/native/recorder';
import type { AudioPlayerListener } from '../logic/recordings/player-controller';

import { AppRecordings } from './app-recordings';
import { AppRecordingsIndex, type GoneItem } from './app-recordings-index';
import { PLAYER_TICK_MS, type PlayerSource, RecordingPlayerSession, type SessionPlayer } from './player-session';

/** A bridge player: [native] is where the device is, and [positionMs] only learns it on [refresh]. */
class BridgePlayer implements SessionPlayer {
  native = 0;
  private known = 0;
  listener: AudioPlayerListener | null = null;
  playing = false;
  released = false;
  refreshes = 0;

  prepare(listener: AudioPlayerListener): void {
    this.listener = listener;
    listener.onPrepared(60_000);
  }
  start(): void {
    this.playing = true;
  }
  pause(): void {
    this.playing = false;
  }
  seekTo(positionMs: number): void {
    this.native = positionMs;
    this.known = positionMs;
  }
  setTuning(): boolean {
    return true;
  }
  get positionMs(): number {
    return this.known;
  }
  async refresh(): Promise<void> {
    this.refreshes += 1;
    this.known = this.native;
  }
  release(): void {
    this.released = true;
    this.playing = false;
  }
}

const SOURCE: PlayerSource = {
  rootUri: 'content://tree/root',
  uri: 'content://doc/Hymn%2Fa.flac',
  name: 'a.flac',
  mimeType: 'audio/flac',
  relativePath: 'Hymn/a.flac',
};

function recorderState(phase: RecorderState['phase']): RecorderState {
  return { phase, elapsedMs: 0, running: phase === 'RECORDING', target: null, lastEvent: null, pending: [] };
}

function setUp(available = false) {
  let stateListener: ((state: RecorderState) => void) | undefined;
  const recordings = {
    available,
    listVersion: signal(0),
    plugin: {
      addListener: vi.fn(async (_event: string, listener: (state: RecorderState) => void) => {
        stateListener = listener;
        return { remove: async () => undefined };
      }),
      getState: vi.fn(async () => recorderState('IDLE')),
    },
  };
  const index = { gone: new Subject<GoneItem>() };
  TestBed.configureTestingModule({
    providers: [
      { provide: AppRecordings, useValue: recordings },
      { provide: AppRecordingsIndex, useValue: index },
      RecordingPlayerSession,
    ],
  });
  const session = TestBed.inject(RecordingPlayerSession);
  const players: BridgePlayer[] = [];
  session.useParts({
    playerFor: () => {
      const player = new BridgePlayer();
      players.push(player);
      return player;
    },
  });
  return { session, players, index, recorder: (state: RecorderState) => stateListener?.(state) };
}

describe('RecordingPlayerSession', () => {
  afterEach(() => vi.useRealTimers());

  it('marks the loop where the device is, not where the last tick saw it', async () => {
    const { session, players } = setUp();
    session.open(SOURCE);
    const player = players[0];
    player.native = 10_000;
    expect(await session.markLoopStart()).toBe('SET');
    expect(session.state().loopStartMs).toBe(10_000);
    player.native = 10_200;
    expect(await session.markLoopEnd()).toBe('TOO_SHORT');
    player.native = 14_000;
    expect(await session.markLoopEnd()).toBe('SET');
    expect(session.state().loopEndMs).toBe(14_000);
  });

  it('follows the position while playing, and stops reading it once paused', async () => {
    vi.useFakeTimers();
    const { session, players } = setUp();
    session.open(SOURCE);
    const player = players[0];
    player.native = 3_000;
    await vi.advanceTimersByTimeAsync(PLAYER_TICK_MS);
    expect(session.state().positionMs).toBe(3_000);

    player.native = 3_500;
    await session.pause();
    expect(session.state().phase).toBe('PAUSED');
    expect(session.state().positionMs).toBe(3_500);
    const reads = player.refreshes;
    await vi.advanceTimersByTimeAsync(PLAYER_TICK_MS * 5);
    expect(player.refreshes).toBe(reads);
  });

  it('releases the player where it was when the page is left', async () => {
    const { session, players } = setUp();
    session.open(SOURCE);
    players[0].native = 8_000;
    await session.suspend();
    expect(players[0].released).toBe(true);
    expect(session.state().phase).toBe('PAUSED');
    expect(session.state().positionMs).toBe(8_000);
  });

  it('lets go of a recording renamed, moved or deleted, or of one inside such a folder', () => {
    const { session } = setUp();
    session.open(SOURCE);
    session.forget({ type: 'AUDIO_FILE', uri: 'content://doc/other.flac', relativePath: 'other.flac' });
    session.forget({ type: 'FOLDER', uri: 'content://doc/Hymnal', relativePath: 'Hymnal' });
    expect(session.openUri).toBe(SOURCE.uri);

    session.forget({ type: 'FOLDER', uri: 'content://doc/Hymn', relativePath: 'Hymn' });
    expect(session.openUri).toBeNull();
    expect(session.state().phase).toBe('EMPTY');

    session.open(SOURCE);
    session.forget({ type: 'AUDIO_FILE', uri: SOURCE.uri, relativePath: SOURCE.relativePath });
    expect(session.openUri).toBeNull();
  });

  it('lets go of a recording another page renamed, moved or deleted', () => {
    const { session, index } = setUp();
    session.open(SOURCE);
    index.gone.next({ type: 'FOLDER', uri: 'content://doc/Hymn', relativePath: 'Hymn' });
    expect(session.openUri).toBeNull();
  });

  it('pauses for a recording, at once on hold, and plays again only when the recorder is idle', async () => {
    const { session, players, recorder } = setUp(true);
    await session.start();
    session.open(SOURCE);
    expect(players[0].playing).toBe(true);

    session.hold();
    expect(players[0].playing).toBe(false);
    session.releaseHold();
    expect(session.state().blocked).toBe(false);

    recorder(recorderState('RECORDING'));
    expect(session.state().blocked).toBe(true);
    await session.toggle();
    expect(players[0].playing).toBe(false);
    recorder(recorderState('SAVING'));
    expect(session.state().blocked).toBe(true);
    recorder(recorderState('IDLE'));
    await session.toggle();
    expect(players[0].playing).toBe(true);
  });

  it('shares and opens through the files plugin, and says false when it fails', async () => {
    const { session } = setUp();
    const files = {
      openExternally: vi.fn(async () => ({ opened: true })),
      share: vi.fn(async () => {
        throw new Error('no copy');
      }),
    };
    session.useParts({ playerFor: () => new BridgePlayer(), files: files as never });
    expect(await session.openExternally(SOURCE, 'Open with')).toBe(true);
    expect(files.openExternally).toHaveBeenCalledWith(expect.objectContaining({ uri: SOURCE.uri, title: 'Open with' }));
    expect(await session.share(SOURCE, 'Share')).toBe(false);
  });

  it('closes the player with the page', () => {
    const { session, players } = setUp();
    session.open(SOURCE);
    TestBed.resetTestingModule();
    expect(players[0].released).toBe(true);
  });
});
