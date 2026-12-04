/**
 * Monophonic pitch estimate with YIN (de Cheveigné & Kawahara, 2002), ported line for line from the
 * native `YinPitchDetector` with the same threshold and singing range. Returns Hz, or -1 when there is
 * no confident pitch (silence, noise, out of range). The native code subtracts the 32-bit samples as
 * `Float` and returns a `Float`, so both are rounded with `Math.fround` here.
 */
export const YIN_DEFAULT_THRESHOLD = 0.15;
export const YIN_MIN_FREQUENCY_HZ = 70;
export const YIN_MAX_FREQUENCY_HZ = 1200;

export function detectPitch(samples: Float32Array, sampleRate: number, threshold = YIN_DEFAULT_THRESHOLD): number {
  const half = Math.floor(samples.length / 2);
  if (half < 4 || sampleRate <= 0) {
    return -1;
  }
  const yin = new Float64Array(half);

  for (let tau = 0; tau < half; tau++) {
    let sum = 0;
    for (let i = 0; i < half; i++) {
      const delta = Math.fround(samples[i] - samples[i + tau]);
      sum += delta * delta;
    }
    yin[tau] = sum;
  }

  yin[0] = 1;
  let runningSum = 0;
  for (let tau = 1; tau < half; tau++) {
    runningSum += yin[tau];
    yin[tau] = runningSum <= 0 ? 1 : (yin[tau] * tau) / runningSum;
  }

  const minTau = Math.max(2, Math.trunc(sampleRate / YIN_MAX_FREQUENCY_HZ));
  const maxTau = Math.min(half - 1, Math.trunc(sampleRate / YIN_MIN_FREQUENCY_HZ));
  if (minTau >= maxTau) {
    return -1;
  }

  let tauEstimate = -1;
  for (let tau = minTau; tau <= maxTau; tau++) {
    if (yin[tau] < threshold) {
      while (tau + 1 <= maxTau && yin[tau + 1] < yin[tau]) {
        tau++;
      }
      tauEstimate = tau;
      break;
    }
  }
  if (tauEstimate === -1) {
    return -1;
  }

  const betterTau = parabolicInterpolation(yin, tauEstimate);
  if (betterTau <= 0) {
    return -1;
  }
  const frequency = sampleRate / betterTau;
  if (frequency < YIN_MIN_FREQUENCY_HZ || frequency > YIN_MAX_FREQUENCY_HZ) {
    return -1;
  }
  return Math.fround(frequency);
}

function parabolicInterpolation(yin: Float64Array, tau: number): number {
  const x0 = tau < 1 ? tau : tau - 1;
  const x2 = tau + 1 < yin.length ? tau + 1 : tau;
  if (x0 === tau) {
    return yin[tau] <= yin[x2] ? tau : x2;
  }
  if (x2 === tau) {
    return yin[tau] <= yin[x0] ? tau : x0;
  }
  const s0 = yin[x0];
  const s1 = yin[tau];
  const s2 = yin[x2];
  const denominator = 2 * (2 * s1 - s2 - s0);
  if (denominator === 0) {
    return tau;
  }
  return tau + (s2 - s0) / denominator;
}
