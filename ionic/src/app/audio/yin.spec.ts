import { detectPitch } from './yin';

/** The native `YinPitchDetectorTest` cases. */
const SAMPLE_RATE = 44_100;
const WINDOW = 2_048;

function sine(hz: number, harmonicGain = 0): Float32Array {
  const out = new Float32Array(WINDOW);
  for (let i = 0; i < WINDOW; i++) {
    const t = i / SAMPLE_RATE;
    out[i] = Math.sin(2 * Math.PI * hz * t) + harmonicGain * Math.sin(2 * Math.PI * 2 * hz * t);
  }
  return out;
}

function expectNear(expected: number, actual: number, tolerance: number): void {
  expect(Math.abs(actual - expected)).toBeLessThanOrEqual(expected * tolerance);
}

describe('detectPitch (YIN)', () => {
  it('detects pure sine fundamentals', () => {
    expectNear(220, detectPitch(sine(220), SAMPLE_RATE), 0.01);
    expectNear(330, detectPitch(sine(330), SAMPLE_RATE), 0.01);
    expectNear(440, detectPitch(sine(440), SAMPLE_RATE), 0.01);
  });

  it('detects the fundamental of a tone with a harmonic', () => {
    expectNear(246.94, detectPitch(sine(246.94, 0.4), SAMPLE_RATE), 0.015);
  });

  it('returns no pitch for silence or a too-small buffer', () => {
    expect(detectPitch(new Float32Array(WINDOW), SAMPLE_RATE)).toBeLessThanOrEqual(0);
    expect(detectPitch(new Float32Array(4), SAMPLE_RATE)).toBeLessThanOrEqual(0);
  });
});
