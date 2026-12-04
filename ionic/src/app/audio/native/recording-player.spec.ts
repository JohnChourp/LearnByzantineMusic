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
    position: vi.fn(async () => ({ positionMs: native })),
    release: vi.fn(async () => undefined),
  };
  return { plugin: plugin as unknown as RecordingPlayerPlugin, at: (ms: number) => (native = ms) };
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
});
