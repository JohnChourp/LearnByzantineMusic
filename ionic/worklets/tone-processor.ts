/**
 * Synthesises the app's tones inside the audio thread (gate point 1 and 2 of ClickUp 1amndjntq96).
 * Each voice is the ported native `ToneVoice`, so the samples match the Android `AudioTrack` stream;
 * several voices mix, which is how the ison and the touch tones sound together without a second player.
 *
 * Messages in: start / retune / volume / stop (with the native five-step fade). Messages out:
 * `rendering` when a started voice writes its first quantum (for latency) and a heartbeat each second with
 * the voices alive, on which the engine pauses an unused context (ClickUp 1amndjnwf24).
 */
import { fadeLevels, FADE_STEP_MS, isPlayable, TONE_AMPLITUDE, ToneVoice } from '../src/app/audio/tone-voice';
import type { ToneCommand, ToneEvent } from '../src/app/audio/worklet-messages';

interface ActiveVoice {
  voice: ToneVoice;
  volume: number;
  requestId: number;
  announced: boolean;
  /** Fade steps left to play; empty while sounding. */
  fade: number[];
  fadeSamplesLeft: number;
}

const QUANTUM = 128;

class ToneProcessor extends AudioWorkletProcessor {
  private readonly voices = new Map<string, ActiveVoice>();
  private readonly scratch = new Float32Array(QUANTUM);
  private readonly fadeStepSamples = Math.round((sampleRate * FADE_STEP_MS) / 1000);
  private nextHeartbeat = 0;

  constructor() {
    super();
    this.port.onmessage = (event) => this.handle(event.data as ToneCommand);
  }

  process(_inputs: Float32Array[][], outputs: Float32Array[][]): boolean {
    const out = outputs[0][0];
    out.fill(0);
    const scratch = this.scratch.length === out.length ? this.scratch : new Float32Array(out.length);
    for (const [id, active] of this.voices) {
      let level = active.volume;
      if (active.fade.length > 0) {
        level = active.fade[0];
        active.fadeSamplesLeft -= out.length;
        if (active.fadeSamplesLeft <= 0) {
          active.fade.shift();
          active.fadeSamplesLeft = this.fadeStepSamples;
        }
        if (active.fade.length === 0) {
          this.voices.delete(id);
          continue;
        }
      }
      active.voice.render(scratch, TONE_AMPLITUDE * level);
      for (let i = 0; i < out.length; i++) {
        out[i] += scratch[i];
      }
      if (!active.announced) {
        active.announced = true;
        this.post({ type: 'rendering', id, requestId: active.requestId, contextTime: currentTime });
      }
    }
    if (currentTime >= this.nextHeartbeat) {
      this.nextHeartbeat = currentTime + 1;
      this.post({ type: 'heartbeat', contextTime: currentTime, voices: this.voices.size });
    }
    return true;
  }

  private handle(command: ToneCommand): void {
    switch (command.type) {
      case 'start':
        if (!isPlayable(command.frequency)) {
          return;
        }
        this.voices.set(command.id, {
          voice: new ToneVoice(command.frequency, command.timbre, sampleRate),
          volume: clampVolume(command.volume),
          requestId: command.requestId,
          announced: false,
          fade: [],
          fadeSamplesLeft: 0,
        });
        return;
      case 'retune':
        if (isPlayable(command.frequency)) {
          this.voices.get(command.id)?.voice.retune(command.frequency);
        }
        return;
      case 'volume': {
        const active = this.voices.get(command.id);
        if (active) {
          active.volume = clampVolume(command.volume);
        }
        return;
      }
      case 'stop': {
        const active = this.voices.get(command.id);
        if (active && active.fade.length === 0) {
          active.fade = fadeLevels(active.volume);
          active.fadeSamplesLeft = this.fadeStepSamples;
        }
        return;
      }
    }
  }

  private post(event: ToneEvent): void {
    this.port.postMessage(event);
  }
}

function clampVolume(volume: number): number {
  return Number.isFinite(volume) ? Math.max(0, Math.min(1, volume)) : 1;
}

registerProcessor('lbm-tone', ToneProcessor);
