import { detectPitch } from '../../../audio/yin';
import { OFFLINE_HOP_MS, SILENCE_RMS, WINDOW_MS, samplesIn } from '../../music/intonation-profile';

/**
 * Pitch over time for a whole recording, ported from the native `analysis/PitchTrack.kt` (ClickUp
 * 1amndjntq9a): [PITCH_WINDOW]-sample windows every [PITCH_HOP] samples, a silence gate on RMS, then the
 * Melody Trainer's YIN. At the 22 050 Hz the decoder writes, a frame is 46 ms of audio every 23 ms.
 */
export const UNVOICED = -1;

/** One analysis frame: its start time and the detected pitch, or [UNVOICED]. */
export interface PitchFrame {
  readonly timeMs: number;
  readonly frequencyHz: number;
}

export function isVoiced(frame: PitchFrame): boolean {
  return frame.frequencyHz > 0;
}

export interface PitchTrack {
  readonly frames: readonly PitchFrame[];
  readonly hopMs: number;
  readonly durationMs: number;
}

/** The rate every recording is decoded to before its analysis. */
export const ANALYSIS_SAMPLE_RATE = 22_050;
/** `WINDOW_MS` at the decoder's rate: 1024 samples. */
export const PITCH_WINDOW = samplesIn(WINDOW_MS, ANALYSIS_SAMPLE_RATE);
/** `OFFLINE_HOP_MS` at the decoder's rate: 512 samples, half a window. */
export const PITCH_HOP = samplesIn(OFFLINE_HOP_MS, ANALYSIS_SAMPLE_RATE);

/** A Kotlin `Long` division of non-negative values. */
function millisOf(samples: number, sampleRate: number): number {
  return Math.floor((samples * 1000) / sampleRate);
}

function detect(window: Float32Array, sampleRate: number): number {
  let sumSquares = 0;
  for (const sample of window) {
    // A Float product, then added in double, as Kotlin does.
    sumSquares += Math.fround(sample * sample);
  }
  if (Math.sqrt(sumSquares / window.length) < SILENCE_RMS) {
    return UNVOICED;
  }
  const hz = detectPitch(window, sampleRate);
  return hz > 0 ? hz : UNVOICED;
}

/** The track of samples held in memory (tests, short clips). */
export function analyzeSamples(samples: Float32Array, sampleRate: number): PitchTrack {
  const frames: PitchFrame[] = [];
  for (let start = 0; start + PITCH_WINDOW <= samples.length; start += PITCH_HOP) {
    frames.push({
      timeMs: millisOf(start, sampleRate),
      frequencyHz: detect(samples.slice(start, start + PITCH_WINDOW), sampleRate),
    });
  }
  return { frames, hopMs: (PITCH_HOP * 1000) / sampleRate, durationMs: millisOf(samples.length, sampleRate) };
}

/**
 * The same analysis fed in chunks of any size, as a long recording is decoded, holding one window at a
 * time. Its frames are those of [analyzeSamples]; its duration counts only whole hops after the first
 * window, as the native streaming analysis does. [onProgress] gets 0..1, once per percent, when
 * [totalSamples] is known.
 */
export class PitchTrackStream {
  private readonly window = new Float32Array(PITCH_WINDOW);
  private readonly chunk = new Float32Array(PITCH_HOP);
  private readonly frames: PitchFrame[] = [];
  private filled = 0;
  private hopFilled = 0;
  private consumed = 0;
  private lastReported = -1;

  constructor(
    private readonly sampleRate: number,
    private readonly totalSamples: number | null = null,
    private readonly onProgress?: (fraction: number) => void,
  ) {}

  push(samples: Float32Array): void {
    let offset = 0;
    while (offset < samples.length) {
      if (this.filled < PITCH_WINDOW) {
        const count = Math.min(PITCH_WINDOW - this.filled, samples.length - offset);
        this.window.set(samples.subarray(offset, offset + count), this.filled);
        this.filled += count;
        this.consumed += count;
        offset += count;
        if (this.filled === PITCH_WINDOW) this.emit();
        continue;
      }
      const count = Math.min(PITCH_HOP - this.hopFilled, samples.length - offset);
      this.chunk.set(samples.subarray(offset, offset + count), this.hopFilled);
      this.hopFilled += count;
      offset += count;
      if (this.hopFilled === PITCH_HOP) {
        this.hopFilled = 0;
        this.consumed += PITCH_HOP;
        this.window.copyWithin(0, PITCH_HOP);
        this.window.set(this.chunk, PITCH_WINDOW - PITCH_HOP);
        this.report();
        this.emit();
      }
    }
  }

  finish(): PitchTrack {
    return {
      frames: [...this.frames],
      hopMs: (PITCH_HOP * 1000) / this.sampleRate,
      durationMs: millisOf(this.consumed, this.sampleRate),
    };
  }

  private emit(): void {
    this.frames.push({
      timeMs: millisOf(this.frames.length * PITCH_HOP, this.sampleRate),
      frequencyHz: detect(this.window, this.sampleRate),
    });
  }

  private report(): void {
    const total = this.totalSamples;
    if (total === null || total < 1 || !this.onProgress) return;
    const percent = Math.min(100, Math.max(0, Math.floor((this.consumed * 100) / total)));
    if (percent !== this.lastReported) {
      this.lastReported = percent;
      this.onProgress(Math.fround(percent / 100));
    }
  }
}
