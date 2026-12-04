import fixture from '../logic/fixtures/trainer-yin.json';

import { YIN_DEFAULT_THRESHOLD, YIN_MAX_FREQUENCY_HZ, YIN_MIN_FREQUENCY_HZ, detectPitch } from './yin';

/**
 * A signal built alike on both sides (`TrainerFixtures.signal`): integer arithmetic divided by powers of
 * two, so every 32-bit sample is exact and only the detector can differ.
 */
function signal(kind: string, size: number, a: number, b: number): Float32Array {
  let seed = a;
  const noise = (): number => {
    seed = (Math.imul(seed, 1103515245) + 12345) | 0;
    return Math.fround(Math.fround(((seed >>> 16) & 0x7fff) / 32768) - 0.5);
  };
  return Float32Array.from({ length: size }, (_, i) => {
    const phase = ((i * b) % a) - Math.trunc(a / 2);
    switch (kind) {
      case 'saw':
        return phase / 64;
      case 'triangle':
        return (Math.abs(phase) - Math.trunc(a / 4)) / 32;
      case 'square':
        return (i * b) % a < Math.trunc(a / 2) ? 0.5 : -0.5;
      case 'noise':
        return noise();
      case 'noisySaw':
        return Math.fround(phase / 64 + Math.fround(noise() / 8));
      default:
        return 0;
    }
  });
}

/** `YinPitchDetectorTest`: the same estimate, bit for bit, as the native 32-bit float result. */
describe('YIN against the Kotlin fixtures', () => {
  it('keeps the native constants', () => {
    expect([YIN_DEFAULT_THRESHOLD, YIN_MIN_FREQUENCY_HZ, YIN_MAX_FREQUENCY_HZ]).toEqual(fixture.data.constants);
  });

  it('detects the same pitch in every signal', () => {
    for (const [kind, size, a, b, rate, probes, ...expected] of fixture.data.cases) {
      const samples = signal(String(kind), Number(size), Number(a), Number(b));
      expect([samples[0], samples[samples.length >> 1], samples[samples.length - 1]]).toEqual(probes as number[]);
      const actual = [YIN_DEFAULT_THRESHOLD, 0.05, 0.6].map((threshold) =>
        detectPitch(samples, Number(rate), threshold),
      );
      expect(actual, `${kind} ${size} ${a} ${b} @ ${rate}`).toEqual(expected as number[]);
    }
  });
});
