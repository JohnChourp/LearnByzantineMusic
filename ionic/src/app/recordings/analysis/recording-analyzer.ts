import { Injectable } from '@angular/core';
import { Capacitor } from '@capacitor/core';

import { RecordingDecoder, type RecordingDecoderPlugin } from '../../audio/native/recording-decoder';
import type { PitchTrack } from '../../logic/recordings/analysis/pitch-track';
import { analyzeWav } from '../../logic/recordings/analysis/wav-pcm';

import type { PitchTrackReply } from './pitch-track-messages';

/** A recording to analyse: where it is, and its name (its extension says how to decode it). */
export interface AnalysisSource {
  rootUri: string;
  uri: string;
  name: string;
}

/** The pitch track of a WAV's bytes; reports 0..1 and stops when [signal] aborts. */
export type TrackRunner = (
  bytes: ArrayBuffer,
  onProgress: (fraction: number) => void,
  signal: AbortSignal,
) => Promise<PitchTrack>;

/** An analysis that was stopped: the page was left. Not a failure to show. */
export class AnalysisAborted extends Error {
  constructor() {
    super('analysis_aborted');
  }
}

/**
 * The pitch track of a recording (ClickUp 1amndjntq9a, PR 4b), as the native view model's `analyze`: the native
 * decoder writes a mono WAV at 22050 Hz to the cache, the WebView reads it, a Web Worker tracks its pitch, and the
 * WAV is removed whatever happens. Where there is no Worker (the unit tests), the track is computed in place.
 */
@Injectable({ providedIn: 'root' })
export class RecordingAnalyzer {
  private decoder: RecordingDecoderPlugin = RecordingDecoder;
  private read: (path: string) => Promise<ArrayBuffer> = async (path) => {
    const response = await fetch(Capacitor.convertFileSrc(path));
    // On iOS, Capacitor answers a media file (`.wav`) with a bare URLResponse, which `fetch` sees as status 0 with
    // its body (`WebViewAssetHandler.swift`); a file it cannot read makes `fetch` reject instead.
    if (!response.ok && response.status !== 0) throw new Error(`wav_not_readable:${response.status}`);
    return response.arrayBuffer();
  };
  private runner: TrackRunner = typeof Worker === 'undefined' ? inPlace : inWorker;

  /** For tests: the decoder, the reading of its WAV and the tracking. */
  useParts(parts: {
    decoder?: RecordingDecoderPlugin;
    read?: (path: string) => Promise<ArrayBuffer>;
    runner?: TrackRunner;
  }): void {
    if (parts.decoder) this.decoder = parts.decoder;
    if (parts.read) this.read = parts.read;
    if (parts.runner) this.runner = parts.runner;
  }

  /**
   * The track of [source]. [onAnalyzing] is called once the decode is done, then with each percent. Rejects with
   * [AnalysisAborted] when [signal] aborts, and otherwise when the recording cannot be read, decoded or tracked.
   */
  async track(
    source: AnalysisSource,
    onAnalyzing: (fraction: number) => void,
    signal: AbortSignal,
  ): Promise<PitchTrack> {
    const decoded = await this.decoder.decode(source);
    try {
      if (signal.aborted) throw new AnalysisAborted();
      onAnalyzing(0);
      const bytes = await this.read(decoded.path);
      if (signal.aborted) throw new AnalysisAborted();
      return await this.runner(bytes, onAnalyzing, signal);
    } finally {
      void this.decoder.discard({ path: decoded.path }).catch(() => undefined);
    }
  }
}

const inPlace: TrackRunner = async (bytes, onProgress, signal) => {
  const track = analyzeWav(bytes, onProgress);
  if (signal.aborted) throw new AnalysisAborted();
  return track;
};

const inWorker: TrackRunner = (bytes, onProgress, signal) =>
  new Promise<PitchTrack>((resolve, reject) => {
    const worker = new Worker(new URL('./pitch-track.worker', import.meta.url), { type: 'module' });
    const end = () => {
      worker.terminate();
      signal.removeEventListener('abort', abort);
    };
    const abort = () => {
      end();
      reject(new AnalysisAborted());
    };
    signal.addEventListener('abort', abort);
    worker.onmessage = ({ data }: MessageEvent<PitchTrackReply>) => {
      if (data.kind === 'progress') {
        onProgress(data.fraction);
      } else {
        end();
        if (data.kind === 'done') resolve(data.track);
        else reject(new Error(data.message));
      }
    };
    worker.onerror = (event) => {
      end();
      reject(new Error(event.message || 'worker_failed'));
    };
    worker.postMessage({ bytes }, [bytes]);
  });
