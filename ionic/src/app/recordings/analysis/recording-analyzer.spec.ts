import type { PitchTrack } from '../../logic/recordings/analysis/pitch-track';

import { AnalysisAborted, RecordingAnalyzer } from './recording-analyzer';

const SOURCE = { rootUri: 'content://tree/root', uri: 'content://doc/a.flac', name: 'a.flac' };
const TRACK: PitchTrack = { frames: [], hopMs: 10, durationMs: 0 };

function setUp(runner = vi.fn(async () => TRACK)) {
  const decoder = {
    decode: vi.fn(async () => ({ path: 'file:///cache/recording_analysis/pcm_1.wav', sampleRate: 22_050, samples: 1 })),
    discard: vi.fn(async () => undefined),
  };
  const read = vi.fn(async () => new ArrayBuffer(8));
  const analyzer = new RecordingAnalyzer();
  analyzer.useParts({ decoder, read, runner });
  return { analyzer, decoder, read, runner };
}

describe('RecordingAnalyzer', () => {
  it('decodes, reads the WAV, tracks it and removes the WAV', async () => {
    const { analyzer, decoder, read } = setUp();
    const progress: number[] = [];

    const track = await analyzer.track(SOURCE, (fraction) => progress.push(fraction), new AbortController().signal);

    expect(track).toBe(TRACK);
    expect(decoder.decode).toHaveBeenCalledWith(SOURCE);
    expect(read).toHaveBeenCalledWith('file:///cache/recording_analysis/pcm_1.wav');
    expect(progress).toEqual([0]);
    expect(decoder.discard).toHaveBeenCalledWith({ path: 'file:///cache/recording_analysis/pcm_1.wav' });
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
    expect(aborted.runner).not.toHaveBeenCalled();
    expect(aborted.decoder.discard).toHaveBeenCalled();
  });

  it('reads the WAV that iOS serves with status 0, and refuses an HTTP error', async () => {
    const bytes = new ArrayBuffer(8);
    const answer = (status: number) => ({ ok: status === 200, status, arrayBuffer: async () => bytes });
    const fetch = vi.fn(async () => answer(0));
    vi.stubGlobal('fetch', fetch);
    try {
      const analyzer = new RecordingAnalyzer();
      const runner = vi.fn(async (read: ArrayBuffer) => (read === bytes ? TRACK : Promise.reject(new Error('other'))));
      analyzer.useParts({ decoder: setUp().decoder, runner });
      const signal = new AbortController().signal;

      await expect(analyzer.track(SOURCE, () => undefined, signal)).resolves.toBe(TRACK);
      fetch.mockImplementation(async () => answer(404));
      await expect(analyzer.track(SOURCE, () => undefined, signal)).rejects.toThrow('wav_not_readable:404');
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
