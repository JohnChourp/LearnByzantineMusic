import { toPitchEvent } from './audio-poc-engine';

describe('toPitchEvent', () => {
  const sampleRate = 48_000;

  function sine(hz: number, amplitude: number): Float32Array {
    return Float32Array.from({ length: 2048 }, (_, i) => amplitude * Math.sin((2 * Math.PI * hz * i) / sampleRate));
  }

  it('runs YIN on a window the worklet posted', () => {
    const event = toPitchEvent({ type: 'window', contextTime: 1.5, samples: sine(220, 0.3), sampleRate });
    expect(event.type).toBe('pitch');
    if (event.type === 'pitch') {
      expect(Math.abs(event.frequency - 220)).toBeLessThan(2.2);
      expect(event.contextTime).toBe(1.5);
      expect(event.rms).toBeCloseTo(0.3 / Math.SQRT2, 2);
    }
  });

  it('reports no pitch for a near-silent window', () => {
    const event = toPitchEvent({ type: 'window', contextTime: 0, samples: sine(220, 0.001), sampleRate });
    expect(event.type === 'pitch' && event.frequency).toBe(-1);
  });

  it('passes onsets through', () => {
    const onset = { type: 'onset', contextTime: 2, peak: 0.4 } as const;
    expect(toPitchEvent(onset)).toEqual(onset);
  });
});
