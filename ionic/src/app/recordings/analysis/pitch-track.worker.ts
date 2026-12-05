/// <reference lib="webworker" />

import { analyzeWav } from '../../logic/recordings/analysis/wav-pcm';

import type { PitchTrackReply, PitchTrackRequest } from './pitch-track-messages';

/**
 * The pitch track of a decoded recording, off the page's thread (ClickUp 1amndjntq9a, PR 4b): YIN over a long
 * recording takes seconds, and the page keeps scrolling and answering meanwhile. The work is `analyzeWav`, tested
 * on its own.
 */
addEventListener('message', ({ data }: MessageEvent<PitchTrackRequest>) => {
  const reply = (message: PitchTrackReply) => postMessage(message);
  try {
    const track = analyzeWav(data.bytes, (fraction) => reply({ kind: 'progress', fraction }));
    reply({ kind: 'done', track });
  } catch (error) {
    reply({ kind: 'failed', message: error instanceof Error ? error.message : String(error) });
  }
});
