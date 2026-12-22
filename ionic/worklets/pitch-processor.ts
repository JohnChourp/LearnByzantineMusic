/**
 * Reads the microphone inside the audio thread (gate point 4, and the loopback measurements of points
 * 1 and 3). Every hop it posts the last window of samples for the app to run YIN on (see
 * `PitchWorkletEvent`); on every sample it watches for an onset (the level jumping over a threshold
 * after a quiet spell) and posts its exact context time, so a click or tone played through the speaker
 * can be timed to the sample.
 */
import type { PitchCommand, PitchWorkletEvent } from '../src/app/audio/worklet-messages';

/** The native trainer's window: 2048 samples at 44.1 kHz, about 46 ms; scaled to the context rate. */
const WINDOW_SECONDS = 2048 / 44_100;
const QUIET_SECONDS = 0.15;

class PitchProcessor extends AudioWorkletProcessor {
  /** The last window of samples as a ring; copied out in order only once per hop. */
  private readonly ring: Float32Array;
  private readonly window: Float32Array;
  private readonly hop: number;
  private writeIndex = 0;
  private filled = 0;
  private sinceHop = 0;
  private onsetThreshold = 0.1;
  private quietSamples = 0;
  private closed = false;
  private readonly quietNeeded = Math.round(sampleRate * QUIET_SECONDS);

  constructor() {
    super();
    const size = 2 ** Math.round(Math.log2(WINDOW_SECONDS * sampleRate));
    this.ring = new Float32Array(size);
    this.window = new Float32Array(size);
    this.hop = size / 2;
    this.port.onmessage = (event) => {
      const command = event.data as PitchCommand;
      if (command.type === 'close') {
        this.closed = true;
      } else if (command.value > 0) {
        this.onsetThreshold = command.value;
      }
    };
  }

  process(inputs: Float32Array[][]): boolean {
    // Only `false` lets the browser free the reader.
    if (this.closed) {
      return false;
    }
    const input = inputs[0]?.[0];
    if (!input) {
      return true;
    }
    for (let i = 0; i < input.length; i++) {
      const sample = input[i];
      const level = Math.abs(sample);
      if (level >= this.onsetThreshold) {
        if (this.quietSamples >= this.quietNeeded) {
          this.port.postMessage({
            type: 'onset',
            contextTime: currentTime + i / sampleRate,
            peak: level,
          } satisfies PitchWorkletEvent);
        }
        this.quietSamples = 0;
      } else {
        this.quietSamples++;
      }
      this.ring[this.writeIndex] = sample;
      this.writeIndex = (this.writeIndex + 1) % this.ring.length;
      if (this.filled < this.ring.length) {
        this.filled++;
      }
    }
    this.sinceHop += input.length;
    if (this.filled === this.ring.length && this.sinceHop >= this.hop) {
      this.sinceHop = 0;
      // Oldest sample first: the ring from the write position, then its start.
      this.window.set(this.ring.subarray(this.writeIndex));
      this.window.set(this.ring.subarray(0, this.writeIndex), this.ring.length - this.writeIndex);
      // A fresh copy each hop, transferred: the ring keeps filling while the app reads this one.
      const samples = this.window.slice();
      this.port.postMessage(
        { type: 'window', contextTime: currentTime, samples, sampleRate } satisfies PitchWorkletEvent,
        [samples.buffer],
      );
    }
    return true;
  }
}

registerProcessor('lbm-pitch', PitchProcessor);
