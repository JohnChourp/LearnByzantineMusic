import { PlayerController } from '../../logic/recordings/player-controller';

import { NativeAudioPlayer, type PlayerEvent, type RecordingPlayerPlugin } from './recording-player';

/** A bridge that answers later, as Capacitor's does: the position runs on while it plays. */
function fakeBridge() {
  const listeners = new Map<string, (event: PlayerEvent) => void>();
  let native = 0;
  const plugin = {
    addListener: vi.fn(async (event: string, listener: (event: PlayerEvent) => void) => {
      listeners.set(event, listener);
      return { remove: async () => undefined };
    }),
    prepare: vi.fn(async ({ playerId }: { playerId: string }) => {
      setTimeout(() => listeners.get('prepared')?.({ playerId, durationMs: 9_000 }));
    }),
    start: vi.fn(async () => undefined),
    pause: vi.fn(async () => undefined),
    seekTo: vi.fn(async () => undefined),
    setTuning: vi.fn(async () => ({ applied: true })),
    position: vi.fn(async (): Promise<{ positionMs?: number }> => ({ positionMs: native })),
    release: vi.fn(async () => undefined),
  };
  return {
    plugin: plugin as unknown as RecordingPlayerPlugin,
    mock: plugin,
    at: (ms: number) => (native = ms),
    emit: (event: string, data: PlayerEvent) => listeners.get(event)?.(data),
  };
}

describe('NativeAudioPlayer', () => {
  it('lets the controller follow the position the bridge reads', async () => {
    const bridge = fakeBridge();
    let adapter: NativeAudioPlayer | null = null;
    const controller = new PlayerController<string>(
      (uri) => (adapter = new NativeAudioPlayer('root', uri, bridge.plugin)),
    );
    controller.open('a.flac', 'a.flac');
    await vi.waitFor(() => expect(controller.state.phase).toBe('PLAYING'));

    for (const ms of [23, 1_500, 3_000]) {
      bridge.at(ms);
      await adapter!.refresh();
      controller.tick();
      expect(controller.state.positionMs).toBe(ms);
    }
  });

  it('drops a position read that a seek overtook, so the seek stands', async () => {
    const bridge = fakeBridge();
    const adapter = new NativeAudioPlayer('root', 'a.flac', bridge.plugin);
    let answer: (value: { positionMs?: number }) => void = () => undefined;
    bridge.mock.position.mockImplementationOnce(() => new Promise((resolve) => (answer = resolve)));

    const reading = adapter.refresh();
    adapter.seekTo(5_000);
    answer({ positionMs: 19_950 });
    await reading;

    expect(adapter.positionMs).toBe(5_000);
  });

  it('keeps the last position when the native side has no such player', async () => {
    const bridge = fakeBridge();
    const adapter = new NativeAudioPlayer('root', 'a.flac', bridge.plugin);
    bridge.at(4_000);
    await adapter.refresh();
    bridge.mock.position.mockResolvedValueOnce({});

    await adapter.refresh();

    expect(adapter.positionMs).toBe(4_000);
  });

  it('pauses the controller where the iPhone stopped by itself', async () => {
    const bridge = fakeBridge();
    let adapter: NativeAudioPlayer | null = null;
    const controller = new PlayerController<string>(
      (uri) => (adapter = new NativeAudioPlayer('root', uri, bridge.plugin)),
    );
    controller.open('a.flac', 'a.flac');
    await vi.waitFor(() => expect(controller.state.phase).toBe('PLAYING'));

    bridge.emit('interrupted', { playerId: adapter!.playerId, positionMs: 7_250 });

    expect(controller.state.phase).toBe('PAUSED');
    expect(controller.state.positionMs).toBe(7_250);
  });
});
