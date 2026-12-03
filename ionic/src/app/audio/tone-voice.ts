/**
 * One sustained tone as samples, ported from the native `ToneTimbre` / `ToneVoice` / `ToneFadeOut`
 * (`modes/PhthongTonePlayer.kt`) so the web build sounds the same: the same harmonics, the same 12 ms
 * attack, the same 50 ms glide on a retune and the same five-step fade-out.
 *
 * It has no Web Audio dependency, so the AudioWorklet runs it and the unit tests check it directly.
 * Samples are floats in -1 … 1 (the native writes 16-bit shorts; the shape is identical).
 */

const TWO_PI = 2 * Math.PI;

interface Harmonic {
  readonly multiplier: number;
  readonly gain: number;
}

interface TimbreSpec {
  readonly harmonics: readonly Harmonic[];
  readonly detuneCents: readonly number[];
  readonly vibratoHz: number;
  readonly vibratoDepthCents: number;
}

export type ToneTimbreName = 'CLEAN' | 'SOFT' | 'CRYSTAL';

/** The three timbres the settings offer: «Καθαρός», «Μαλακός», «Κρυστάλλινο». */
export const TONE_TIMBRES: Readonly<Record<ToneTimbreName, TimbreSpec>> = {
  CLEAN: {
    harmonics: [{ multiplier: 1, gain: 1 }],
    detuneCents: [0],
    vibratoHz: 0,
    vibratoDepthCents: 0,
  },
  SOFT: {
    harmonics: [
      { multiplier: 1, gain: 1 },
      { multiplier: 2, gain: 0.22 },
      { multiplier: 3, gain: 0.08 },
    ],
    detuneCents: [0],
    vibratoHz: 0,
    vibratoDepthCents: 0,
  },
  CRYSTAL: {
    harmonics: [
      { multiplier: 1, gain: 1 },
      { multiplier: 2, gain: 0.74 },
      { multiplier: 3, gain: 0.52 },
      { multiplier: 4, gain: 0.37 },
      { multiplier: 5, gain: 0.22 },
      { multiplier: 6, gain: 0.11 },
    ],
    detuneCents: [0],
    vibratoHz: 6.5,
    vibratoDepthCents: 3,
  },
};

/** The native player's level: 18 % of full scale. */
export const TONE_AMPLITUDE = 0.18;
export const GLIDE_MS = 50;
export const ATTACK_MS = 12;

export function isPlayable(frequency: number): boolean {
  return Number.isFinite(frequency) && frequency > 0;
}

export class ToneVoice {
  readonly glideSamples: number;
  readonly attackSamples: number;

  private readonly spec: TimbreSpec;
  private readonly detuneFactors: number[];
  private readonly harmonicGainSum: number;
  private readonly voicePhases: Float64Array;
  private readonly increments: Float64Array;
  private readonly vibratoIncrement: number;
  private vibratoPhase = 0;
  private sampleCounter = 0;

  private requestedHz: number;
  private currentHz: number;
  private glideFromHz: number;
  private glideToHz: number;
  private glideSample: number;

  constructor(
    frequency: number,
    timbre: ToneTimbreName,
    private readonly sampleRate: number,
  ) {
    this.spec = TONE_TIMBRES[timbre];
    this.detuneFactors = this.spec.detuneCents.map((cents) => 2 ** (cents / 1200));
    this.harmonicGainSum = Math.max(
      this.spec.harmonics.reduce((sum, h) => sum + h.gain, 0),
      1e-6,
    );
    this.voicePhases = new Float64Array(this.detuneFactors.length);
    this.increments = new Float64Array(this.detuneFactors.length);
    this.vibratoIncrement = this.spec.vibratoHz <= 0 ? 0 : (TWO_PI * this.spec.vibratoHz) / sampleRate;
    this.glideSamples = Math.round((sampleRate * GLIDE_MS) / 1000);
    this.attackSamples = Math.max(1, Math.round((sampleRate * ATTACK_MS) / 1000));
    this.requestedHz = frequency;
    this.currentHz = frequency;
    this.glideFromHz = frequency;
    this.glideToHz = frequency;
    this.glideSample = this.glideSamples;
    this.fillIncrements(frequency);
  }

  /** The pitch the last rendered sample sounded; exactly the requested one once a glide ends. */
  get frequencyHz(): number {
    return this.currentHz;
  }

  retune(frequency: number): void {
    this.requestedHz = frequency;
  }

  /** Writes the next `out.length` samples, scaled to `amplitude` (0 … 1 of full scale). */
  render(out: Float32Array, amplitude: number): void {
    const requested = this.requestedHz;
    if (requested !== this.glideToHz) {
      // A retune mid-glide starts from wherever the pitch is now, so it cannot jump either.
      this.glideFromHz = this.currentHz;
      this.glideToHz = requested;
      this.glideSample = 0;
    }
    for (let index = 0; index < out.length; index++) {
      if (this.glideSample < this.glideSamples) {
        this.glideSample++;
        // Even in μόρια (a straight line in log-frequency), landing exactly on the target.
        this.currentHz =
          this.glideSample === this.glideSamples
            ? this.glideToHz
            : this.glideFromHz * (this.glideToHz / this.glideFromHz) ** (this.glideSample / this.glideSamples);
        this.fillIncrements(this.currentHz);
      }
      const sample = this.buildSample(this.vibratoFactor(this.vibratoPhase));
      const attackGain = this.sampleCounter < this.attackSamples ? this.sampleCounter / this.attackSamples : 1;
      out[index] = Math.max(-1, Math.min(1, sample * amplitude * attackGain));
      this.sampleCounter++;
      this.vibratoPhase += this.vibratoIncrement;
      if (this.vibratoPhase >= TWO_PI) {
        this.vibratoPhase -= TWO_PI;
      }
    }
  }

  private fillIncrements(frequency: number): void {
    for (let i = 0; i < this.increments.length; i++) {
      this.increments[i] = (TWO_PI * frequency * this.detuneFactors[i]) / this.sampleRate;
    }
  }

  private vibratoFactor(phase: number): number {
    if (this.spec.vibratoDepthCents <= 0) {
      return 1;
    }
    return 2 ** ((Math.sin(phase) * this.spec.vibratoDepthCents) / 1200);
  }

  private buildSample(vibratoFactor: number): number {
    let mixed = 0;
    for (let v = 0; v < this.voicePhases.length; v++) {
      let phase = this.voicePhases[v] + this.increments[v] * vibratoFactor;
      if (phase >= TWO_PI) {
        phase -= TWO_PI;
      }
      this.voicePhases[v] = phase;
      for (const harmonic of this.spec.harmonics) {
        mixed += Math.sin(phase * harmonic.multiplier) * harmonic.gain;
      }
    }
    return mixed / (this.harmonicGainSum * this.voicePhases.length);
  }
}

/** The fade a stopping tone steps through: from its own level down, never above it. */
export const FADE_STEPS = 5;
export const FADE_STEP_MS = 8;

export function fadeLevels(from: number): number[] {
  const level = Math.max(0, Math.min(1, from));
  return Array.from({ length: FADE_STEPS }, (_, step) => (level * (FADE_STEPS - step)) / FADE_STEPS);
}
