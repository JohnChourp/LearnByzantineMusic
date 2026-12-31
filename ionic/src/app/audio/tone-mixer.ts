import { isPlayable, RELEASE_MS, TONE_AMPLITUDE, ToneVoice } from './tone-voice';
import type { ToneCommand } from './worklet-messages';

interface ActiveVoice {
  readonly voice: ToneVoice;
  readonly requestId: number;
  volume: number;
  announced: boolean;
  /** Samples left of its fade-out; null while it sounds. */
  releaseLeft: number | null;
}

/**
 * The voices the tone worklet sounds, mixed into one signal: the ison and the tones over it without a second player.
 * It has no Web Audio dependency, so the unit tests check what two voices give together.
 *
 * A voice that starts at the pitch of one that sounds goes on from where that one's wave is (ClickUp 1amndjnxxwj). Each
 * began its own wave before, so by the moment it started a syllable on the ison's φθόγγος came out twice as strong, or
 * the two cancelled each other and both were lost.
 */
export class ToneMixer {
  private readonly voices = new Map<string, ActiveVoice>();
  private readonly releaseSamples: number;
  private scratch = new Float32Array(0);

  /** [onRendering] runs as a started voice writes its first samples. */
  constructor(
    private readonly sampleRate: number,
    private readonly onRendering: (id: string, requestId: number) => void,
  ) {
    this.releaseSamples = Math.round((sampleRate * RELEASE_MS) / 1000);
  }

  /** How many voices are alive, the ones fading out included. */
  get size(): number {
    return this.voices.size;
  }

  /** Writes the next `out.length` samples. */
  mix(out: Float32Array): void {
    out.fill(0);
    if (this.scratch.length !== out.length) this.scratch = new Float32Array(out.length);
    const scratch = this.scratch;
    for (const [id, active] of this.voices) {
      active.voice.render(scratch, TONE_AMPLITUDE * active.volume);
      for (let i = 0; i < out.length; i++) {
        out[i] += active.releaseLeft === null ? scratch[i] : scratch[i] * this.releaseGain(active);
      }
      if (active.releaseLeft === 0) this.voices.delete(id);
      if (!active.announced) {
        active.announced = true;
        this.onRendering(id, active.requestId);
      }
    }
  }

  handle(command: ToneCommand): void {
    switch (command.type) {
      case 'start': {
        if (!isPlayable(command.frequency)) {
          return;
        }
        const voice = new ToneVoice(command.frequency, command.timbre, this.sampleRate);
        const unison = [...this.voices.values()].find(
          (active) => active.releaseLeft === null && active.voice.frequencyHz === command.frequency,
        );
        if (unison) voice.follow(unison.voice);
        this.voices.set(command.id, {
          voice,
          volume: clampVolume(command.volume),
          requestId: command.requestId,
          announced: false,
          releaseLeft: null,
        });
        return;
      }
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
        if (active) {
          active.releaseLeft ??= this.releaseSamples;
        }
        return;
      }
    }
  }

  /** The level of a fading voice's next sample: an even line down to silence, so its end does not click. */
  private releaseGain(active: ActiveVoice): number {
    active.releaseLeft = Math.max(0, (active.releaseLeft ?? 0) - 1);
    return active.releaseLeft / this.releaseSamples;
  }
}

function clampVolume(volume: number): number {
  return Number.isFinite(volume) ? Math.max(0, Math.min(1, volume)) : 1;
}
