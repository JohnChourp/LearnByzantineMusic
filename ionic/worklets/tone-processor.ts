/**
 * Synthesises the app's tones inside the audio thread (gate point 1 and 2 of ClickUp 1amndjntq96).
 * Each voice is the ported native `ToneVoice`, so the samples match the Android `AudioTrack` stream;
 * [ToneMixer] mixes several voices, which is how the ison and the tones over it sound together without a second player.
 *
 * Messages in: start / retune / volume / stop (with a 40 ms fade). Messages out:
 * `rendering` when a started voice writes its first quantum (for latency) and a heartbeat each second with
 * the voices alive, on which the engine pauses an unused context (ClickUp 1amndjnwf24).
 */
import { ToneMixer } from '../src/app/audio/tone-mixer';
import type { ToneCommand, ToneEvent } from '../src/app/audio/worklet-messages';

class ToneProcessor extends AudioWorkletProcessor {
  private readonly mixer = new ToneMixer(sampleRate, (id, requestId) =>
    this.post({ type: 'rendering', id, requestId, contextTime: currentTime }),
  );
  private nextHeartbeat = 0;

  constructor() {
    super();
    this.port.onmessage = (event) => this.mixer.handle(event.data as ToneCommand);
  }

  process(_inputs: Float32Array[][], outputs: Float32Array[][]): boolean {
    this.mixer.mix(outputs[0][0]);
    if (currentTime >= this.nextHeartbeat) {
      this.nextHeartbeat = currentTime + 1;
      this.post({ type: 'heartbeat', contextTime: currentTime, voices: this.mixer.size });
    }
    return true;
  }

  private post(event: ToneEvent): void {
    this.port.postMessage(event);
  }
}

registerProcessor('lbm-tone', ToneProcessor);
