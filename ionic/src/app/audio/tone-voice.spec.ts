import { fadeLevels, FADE_STEPS, isPlayable, TONE_AMPLITUDE, ToneVoice, type ToneTimbreName } from './tone-voice';

/** The same checks as the native `ToneVoiceTest` / `ToneFadeOutTest`, in float samples. */
const SAMPLE_RATE = 44_100;
const AMP = TONE_AMPLITUDE;

function render(voice: ToneVoice, samples: number): Float32Array {
  const out = new Float32Array(samples);
  voice.render(out, AMP);
  return out;
}

function concat(a: Float32Array, b: Float32Array): Float32Array {
  const out = new Float32Array(a.length + b.length);
  out.set(a);
  out.set(b, a.length);
  return out;
}

function largestStep(signal: Float32Array): number {
  let max = 0;
  for (let i = 1; i < signal.length; i++) {
    max = Math.max(max, Math.abs(signal[i] - signal[i - 1]));
  }
  return max;
}

/** The steepest step a sine at `hz` can take, plus the native test's 2-LSB slack in 16-bit terms. */
function sineLimit(hz: number): number {
  return (AMP * 2 * Math.PI * hz) / SAMPLE_RATE + 2 / 32_767;
}

describe('ToneVoice', () => {
  it('glides inside the same stream without a jump', () => {
    const voice = new ToneVoice(220, 'CLEAN', SAMPLE_RATE);
    const first = render(voice, 4_096);
    voice.retune(330);
    const signal = concat(first, render(voice, 8_192));
    expect(voice.frequencyHz).toBe(330);
    expect(largestStep(signal)).toBeLessThanOrEqual(sineLimit(330));
  });

  it('keeps every timbre continuous across a retune', () => {
    for (const timbre of ['CLEAN', 'SOFT', 'CRYSTAL'] as ToneTimbreName[]) {
      const voice = new ToneVoice(246.94, timbre, SAMPLE_RATE);
      const first = render(voice, 4_096);
      voice.retune(293.66);
      const signal = concat(first, render(voice, 8_192));
      expect(largestStep(signal), timbre).toBeLessThanOrEqual(3 * sineLimit(293.66));
    }
  });

  it('is between the pitches halfway through the glide, and lands exactly at its end', () => {
    const voice = new ToneVoice(220, 'CLEAN', SAMPLE_RATE);
    render(voice, 1_000);
    voice.retune(330);
    const half = Math.floor(voice.glideSamples / 2);
    render(voice, half);
    const halfway = voice.frequencyHz;
    expect(halfway).toBeGreaterThan(220);
    expect(halfway).toBeLessThan(330);
    render(voice, voice.glideSamples - half - 1);
    expect(voice.frequencyHz).toBeLessThan(330);
    render(voice, 1);
    expect(voice.frequencyHz).toBe(330);
  });

  it('starts a retune mid-glide from where the pitch is', () => {
    const voice = new ToneVoice(220, 'CLEAN', SAMPLE_RATE);
    render(voice, 1_000);
    voice.retune(330);
    render(voice, 600);
    const wherePitchWas = voice.frequencyHz;
    voice.retune(196);
    render(voice, 1);
    expect(Math.abs(voice.frequencyHz - wherePitchWas)).toBeLessThan(1);
    render(voice, voice.glideSamples);
    expect(voice.frequencyHz).toBe(196);
  });

  it('renders the same samples after a same-pitch retune as a fresh voice', () => {
    const a = new ToneVoice(246.94, 'SOFT', SAMPLE_RATE);
    const b = new ToneVoice(246.94, 'SOFT', SAMPLE_RATE);
    a.retune(246.94);
    expect(render(a, 3_000)).toEqual(render(b, 3_000));
    expect(a.frequencyHz).toBe(246.94);
  });

  it('attacks over 12 ms from silence', () => {
    const voice = new ToneVoice(440, 'CLEAN', SAMPLE_RATE);
    const signal = render(voice, voice.attackSamples * 2);
    expect(signal[0]).toBe(0);
    expect(voice.attackSamples).toBe(Math.round(SAMPLE_RATE * 0.012));
    const early = Math.max(...Array.from(signal.slice(0, 20), Math.abs));
    expect(early).toBeLessThan(AMP * 0.05);
  });

  it('refuses frequencies it cannot play', () => {
    expect(isPlayable(220)).toBe(true);
    for (const bad of [0, -1, Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(isPlayable(bad)).toBe(false);
    }
  });
});

describe('fadeLevels', () => {
  it('starts where the tone is, never above it, always falling', () => {
    for (const level of [1, 0.5, 0.3]) {
      const steps = fadeLevels(level);
      expect(steps.length).toBe(FADE_STEPS);
      expect(steps[0]).toBe(level);
      expect(steps.every((s) => s <= level)).toBe(true);
      expect(steps.slice(1).every((s, i) => s < steps[i])).toBe(true);
    }
  });

  it('fades from full in fifths and clamps out-of-range levels', () => {
    expect(fadeLevels(1)).toEqual([1, 0.8, 0.6, 0.4, 0.2]);
    expect(fadeLevels(3)).toEqual(fadeLevels(1));
    expect(fadeLevels(0).every((s) => s === 0)).toBe(true);
    expect(fadeLevels(-1).every((s) => s === 0)).toBe(true);
  });
});
