import { Injectable } from '@angular/core';
import { Capacitor } from '@capacitor/core';

import { RecordingDecoder, type RecordingDecoderPlugin } from '../../audio/native/recording-decoder';
import type { PitchTrack } from '../../logic/recordings/analysis/pitch-track';
import { WavPitchStream } from '../../logic/recordings/analysis/wav-pcm';

import type { PitchTrackReply } from './pitch-track-messages';

/** A recording to analyse: where it is, and its name (its extension says how to decode it). */
export interface AnalysisSource {
  rootUri: string;
  uri: string;
  name: string;
}

/** The bytes of a WAV, piece by piece, as they are read. */
export type WavChunks = AsyncIterable<Uint8Array>;

/**
 * The pitch track of a WAV's pieces; [totalFrames] is what the decoder wrote, for progress. Reports 0..1 and stops
 * when [signal] aborts.
 */
export type TrackRunner = (
  chunks: WavChunks,
  totalFrames: number | null,
  onProgress: (fraction: number) => void,
  signal: AbortSignal,
) => Promise<PitchTrack>;

/** An analysis that was stopped: the page was left. Not a failure to show. */
export class AnalysisAborted extends Error {
  constructor() {
    super('analysis_aborted');
  }
}

let decodes = 0;

/**
 * The pitch track of a recording (ClickUp 1amndjntq9a, PR 4b), as the native view model's `analyze`: the native
 * decoder writes a mono WAV at 22050 Hz to the cache, the WebView reads it piece by piece, a Web Worker tracks its
 * pitch as it comes, and the WAV is removed whatever happens. Where there is no Worker (the unit tests), the track
 * is computed in place.
 */
@Injectable({ providedIn: 'root' })
export class RecordingAnalyzer {
  private decoder: RecordingDecoderPlugin = RecordingDecoder;
  private open: (path: string) => WavChunks = readWav;
  private runner: TrackRunner = typeof Worker === 'undefined' ? inPlace : inWorker;

  /** For tests: the decoder, the reading of its WAV and the tracking. */
  useParts(parts: {
    decoder?: RecordingDecoderPlugin;
    open?: (path: string) => WavChunks;
    runner?: TrackRunner;
  }): void {
    if (parts.decoder) this.decoder = parts.decoder;
    if (parts.open) this.open = parts.open;
    if (parts.runner) this.runner = parts.runner;
  }

  /**
   * The track of [source]. [onAnalyzing] is called once the decode is done, then with each percent. Rejects with
   * [AnalysisAborted] when [signal] aborts, which also stops the native decode, and otherwise when the recording
   * cannot be read, decoded or tracked.
   */
  async track(
    source: AnalysisSource,
    onAnalyzing: (fraction: number) => void,
    signal: AbortSignal,
  ): Promise<PitchTrack> {
    if (signal.aborted) throw new AnalysisAborted();
    decodes += 1;
    const id = `analysis-${Date.now()}-${decodes}`;
    const cancel = () => void this.decoder.cancel({ id }).catch(() => undefined);
    signal.addEventListener('abort', cancel);
    let decoded;
    try {
      decoded = await this.decoder.decode({ id, ...source });
    } catch (error) {
      throw signal.aborted ? new AnalysisAborted() : error;
    } finally {
      signal.removeEventListener('abort', cancel);
    }
    try {
      if (signal.aborted) throw new AnalysisAborted();
      onAnalyzing(0);
      return await this.runner(this.open(decoded.path), decoded.samples, onAnalyzing, signal);
    } finally {
      void this.decoder.discard({ path: decoded.path }).catch(() => undefined);
    }
  }
}

/**
 * The WAV the decoder wrote, read as a stream. On iOS, Capacitor answers a media file (`.wav`) with a bare
 * URLResponse, which `fetch` sees as status 0 with its body (`WebViewAssetHandler.swift`); a file it cannot read
 * makes `fetch` reject instead.
 */
async function* readWav(path: string): WavChunks {
  const response = await fetch(Capacitor.convertFileSrc(path));
  if (!response.ok && response.status !== 0) throw new Error(`wav_not_readable:${response.status}`);
  if (response.body === null) {
    yield new Uint8Array(await response.arrayBuffer());
    return;
  }
  const reader = response.body.getReader();
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) return;
      yield value;
    }
  } finally {
    void reader.cancel().catch(() => undefined);
  }
}

const inPlace: TrackRunner = async (chunks, totalFrames, onProgress, signal) => {
  const stream = new WavPitchStream(totalFrames, onProgress);
  for await (const chunk of chunks) {
    if (signal.aborted) throw new AnalysisAborted();
    stream.push(chunk);
  }
  if (signal.aborted) throw new AnalysisAborted();
  return stream.finish();
};

/** The worker gets one piece at a time and says `ready` before the next is read: the WAV is never queued whole. */
const inWorker: TrackRunner = async (chunks, totalFrames, onProgress, signal) => {
  const worker = new Worker(new URL('./pitch-track.worker', import.meta.url), { type: 'module' });
  let failure: Error | null = null;
  let waiting: { resolve: (reply: PitchTrackReply) => void; reject: (error: Error) => void } | null = null;
  const fail = (error: Error) => {
    failure ??= error;
    waiting?.reject(failure);
    waiting = null;
  };
  const next = () =>
    new Promise<PitchTrackReply>((resolve, reject) => {
      if (failure) reject(failure);
      else waiting = { resolve, reject };
    });
  const abort = () => fail(new AnalysisAborted());
  signal.addEventListener('abort', abort);
  worker.onmessage = ({ data }: MessageEvent<PitchTrackReply>) => {
    if (data.kind === 'progress') {
      onProgress(data.fraction);
    } else if (data.kind === 'failed') {
      fail(new Error(data.message));
    } else {
      waiting?.resolve(data);
      waiting = null;
    }
  };
  worker.onerror = (event) => fail(new Error(event.message || 'worker_failed'));
  try {
    if (signal.aborted) throw new AnalysisAborted();
    worker.postMessage({ kind: 'start', totalFrames });
    for await (const chunk of chunks) {
      if (failure) throw failure;
      const bytes = (
        chunk.byteOffset === 0 && chunk.byteLength === chunk.buffer.byteLength ? chunk.buffer : chunk.slice().buffer
      ) as ArrayBuffer;
      const ready = next();
      worker.postMessage({ kind: 'chunk', bytes }, [bytes]);
      await ready;
    }
    const done = next();
    worker.postMessage({ kind: 'end' });
    const reply = await done;
    if (reply.kind !== 'done') throw new Error('worker_failed');
    return reply.track;
  } finally {
    signal.removeEventListener('abort', abort);
    worker.terminate();
  }
};
