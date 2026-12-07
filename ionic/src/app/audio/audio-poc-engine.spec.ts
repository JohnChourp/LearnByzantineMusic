import { TestBed } from '@angular/core/testing';

import { AudioPocEngine, toPitchEvent } from './audio-poc-engine';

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

describe('AudioPocEngine.startMic', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    TestBed.resetTestingModule();
  });

  it('opens one stream for two quick starts', async () => {
    const stop = vi.fn();
    let grant: (stream: MediaStream) => void = () => undefined;
    const getUserMedia = vi.fn(() => new Promise<MediaStream>((resolve) => (grant = resolve)));
    vi.stubGlobal('navigator', { mediaDevices: { getUserMedia } });
    vi.stubGlobal(
      'AudioWorkletNode',
      class {
        port = { onmessage: null };
        disconnect = vi.fn();
      },
    );
    const engine = TestBed.inject(AudioPocEngine);
    const context = { createMediaStreamSource: () => ({ connect: vi.fn() }) } as unknown as AudioContext;
    vi.spyOn(engine, 'ensureStarted').mockResolvedValue(context);

    const first = engine.startMic();
    const second = engine.startMic();
    await vi.waitFor(() => expect(getUserMedia).toHaveBeenCalled());
    grant({ getTracks: () => [{ stop }] } as unknown as MediaStream);
    await Promise.all([first, second]);
    expect(getUserMedia).toHaveBeenCalledTimes(1);
    expect(engine.micOpen).toBe(true);
    engine.stopMic();
    expect(stop).toHaveBeenCalledTimes(1);
  });
});
