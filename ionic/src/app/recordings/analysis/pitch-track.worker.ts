/// <reference lib="webworker" />

import { WavPitchStream } from '../../logic/recordings/analysis/wav-pcm';

import type { PitchTrackReply, PitchTrackRequest } from './pitch-track-messages';

/**
 * The pitch track of a decoded recording, off the page's thread (ClickUp 1amndjntq9a, PR 4b): YIN over a long
 * recording takes seconds, and the page keeps scrolling and answering meanwhile. The WAV arrives in pieces and is
 * tracked as it comes (`WavPitchStream`, tested on its own), so a long recording is never in memory whole.
 */
let stream: WavPitchStream | null = null;

addEventListener('message', ({ data }: MessageEvent<PitchTrackRequest>) => {
  const reply = (message: PitchTrackReply) => postMessage(message);
  try {
    if (data.kind === 'start') {
      stream = new WavPitchStream(data.totalFrames, (fraction) => reply({ kind: 'progress', fraction }));
    } else if (stream === null) {
      throw new Error('worker_not_started');
    } else if (data.kind === 'chunk') {
      stream.push(new Uint8Array(data.bytes));
      reply({ kind: 'ready' });
    } else {
      reply({ kind: 'done', track: stream.finish() });
    }
  } catch (error) {
    reply({ kind: 'failed', message: error instanceof Error ? error.message : String(error) });
  }
});
