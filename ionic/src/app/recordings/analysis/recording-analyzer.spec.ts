import type { PitchTrack } from '../../logic/recordings/analysis/pitch-track';

import { AnalysisAborted, RecordingAnalyzer, type WavChunks } from './recording-analyzer';

const SOURCE = { rootUri: 'content://tree/root', uri: 'content://doc/a.flac', name: 'a.flac' };
const TRACK: PitchTrack = { frames: [], hopMs: 10, durationMs: 0 };
const WAV = 'file:///cache/recording_analysis/pcm_1.wav';

async function* pieces(...chunks: number[][]): WavChunks {
  for (const chunk of chunks) yield Uint8Array.from(chunk);
}

function setUp(runner = vi.fn(async (..._args: unknown[]) => TRACK)) {
  const decoder = {
    decode: vi.fn(async (_options: { id: string }) => ({ path: WAV, sampleRate: 22_050, samples: 7 })),
    cancel: vi.fn(async (): Promise<void> => undefined),
    discard: vi.fn(async () => undefined),
  };
  const open = vi.fn(() => pieces([1, 2]));
  const analyzer = new RecordingAnalyzer();
  analyzer.useParts({ decoder, open, runner });
  return { analyzer, decoder, open, runner };
}

async function collect(chunks: WavChunks): Promise<number[]> {
  const bytes: number[] = [];
  for await (const chunk of chunks) bytes.push(...chunk);
  return bytes;
}

describe('RecordingAnalyzer', () => {
  it('decodes, reads the WAV in pieces, tracks it and removes the WAV', async () => {
    const { analyzer, decoder, open, runner } = setUp();
    const progress: number[] = [];

    const track = await analyzer.track(SOURCE, (fraction) => progress.push(fraction), new AbortController().signal);

    expect(track).toBe(TRACK);
    expect(decoder.decode).toHaveBeenCalledWith({ id: expect.any(String), ...SOURCE });
    expect(open).toHaveBeenCalledWith(WAV);
    expect(runner).toHaveBeenCalledWith(expect.anything(), 7, expect.any(Function), expect.any(AbortSignal));
    expect(progress).toEqual([0]);
    expect(decoder.discard).toHaveBeenCalledWith({ path: WAV });
    expect(decoder.cancel).not.toHaveBeenCalled();
  });

  it('removes the WAV when the tracking fails, and stops when aborted', async () => {
    const failing = setUp(vi.fn(async () => Promise.reject(new Error('worker_failed'))));
    await expect(failing.analyzer.track(SOURCE, () => undefined, new AbortController().signal)).rejects.toThrow(
      'worker_failed',
    );
    expect(failing.decoder.discard).toHaveBeenCalled();

    const aborted = setUp();
    const run = new AbortController();
    run.abort();
    await expect(aborted.analyzer.track(SOURCE, () => undefined, run.signal)).rejects.toBeInstanceOf(AnalysisAborted);
    expect(aborted.decoder.decode).not.toHaveBeenCalled();
    expect(aborted.runner).not.toHaveBeenCalled();
  });

  it('cancels the native decode of the same id when the page leaves during it', async () => {
    const { analyzer, decoder, runner } = setUp();
    const run = new AbortController();
    decoder.decode.mockImplementation(
      () =>
        new Promise((_, reject) => {
          decoder.cancel.mockImplementation(async () =>
            reject(Object.assign(new Error('decode_cancelled'), { code: 'CANCELLED' })),
          );
        }),
    );

    const tracked = analyzer.track(SOURCE, () => undefined, run.signal);
    await vi.waitFor(() => expect(decoder.decode).toHaveBeenCalled());
    run.abort();

    await expect(tracked).rejects.toBeInstanceOf(AnalysisAborted);
    expect(decoder.cancel).toHaveBeenCalledWith({ id: decoder.decode.mock.calls[0][0].id });
    expect(runner).not.toHaveBeenCalled();
    expect(decoder.discard).not.toHaveBeenCalled();
  });

  it('streams the WAV that iOS serves with status 0, and refuses an HTTP error', async () => {
    const body = (status: number) => ({
      ok: status === 200,
      status,
      body: new ReadableStream<Uint8Array>({
        start(controller) {
          controller.enqueue(Uint8Array.from([1, 2]));
          controller.enqueue(Uint8Array.from([3]));
          controller.close();
        },
      }),
    });
    const fetch = vi.fn(async () => body(0));
    vi.stubGlobal('fetch', fetch);
    try {
      // The real reading of the WAV: only the decoder and the tracking are replaced.
      const analyzer = new RecordingAnalyzer();
      const { decoder } = setUp();
      const runner = vi.fn(async (chunks: WavChunks) =>
        (await collect(chunks)).join() === '1,2,3' ? TRACK : Promise.reject(new Error('other')),
      );
      analyzer.useParts({ decoder, runner });
      const signal = new AbortController().signal;

      await expect(analyzer.track(SOURCE, () => undefined, signal)).resolves.toBe(TRACK);
      fetch.mockImplementation(async () => body(404));
      await expect(analyzer.track(SOURCE, () => undefined, signal)).rejects.toThrow('wav_not_readable:404');
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
