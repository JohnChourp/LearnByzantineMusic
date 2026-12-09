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
    const context = {
      createMediaStreamSource: () => ({ connect: vi.fn(), disconnect: vi.fn() }),
    } as unknown as AudioContext;
    vi.spyOn(engine, 'ensureStarted').mockResolvedValue(context);

    const first = engine.startMic();
    const second = engine.startMic();
    await vi.waitFor(() => expect(getUserMedia).toHaveBeenCalled());
    grant({ getTracks: () => [{ stop }], getAudioTracks: () => [] } as unknown as MediaStream);
    await Promise.all([first, second]);
    expect(getUserMedia).toHaveBeenCalledTimes(1);
    expect(engine.micOpen).toBe(true);
    engine.stopMic();
    expect(stop).toHaveBeenCalledTimes(1);
  });

  it('a stopped microphone’s reader posts nothing more: the next start hears only its own', async () => {
    type Reader = { port: { onmessage: ((event: { data: unknown }) => void) | null } };
    const readers: Reader[] = [];
    const sources: { connect: () => void; disconnect: () => void }[] = [];
    const stream = { getTracks: () => [{ stop: vi.fn() }], getAudioTracks: () => [] } as unknown as MediaStream;
    vi.stubGlobal('navigator', { mediaDevices: { getUserMedia: vi.fn(() => Promise.resolve(stream)) } });
    vi.stubGlobal(
      'AudioWorkletNode',
      class {
        port = { onmessage: null };
        disconnect = vi.fn();
        constructor() {
          readers.push(this as unknown as Reader);
        }
      },
    );
    const engine = TestBed.inject(AudioPocEngine);
    const context = {
      createMediaStreamSource: () => {
        const source = { connect: vi.fn(), disconnect: vi.fn() };
        sources.push(source);
        return source;
      },
    } as unknown as AudioContext;
    vi.spyOn(engine, 'ensureStarted').mockResolvedValue(context);
    const heard: unknown[] = [];
    engine.onPitch((event) => heard.push(event));

    await engine.startMic();
    engine.stopMic();
    expect(sources[0].disconnect).toHaveBeenCalled();
    await engine.startMic();
    const onset = { type: 'onset', contextTime: 1, peak: 0.5 };
    readers[0].port.onmessage?.({ data: onset });
    readers[1].port.onmessage?.({ data: onset });
    expect(heard).toEqual([onset]);
  });
});

describe('AudioPocEngine levels («Ψάλλε μαζί»)', () => {
  // The specs of a worker share one window: a stubbed `navigator` left here reaches the spec that runs next.
  afterEach(() => vi.unstubAllGlobals());

  it('sends a sounding voice its level', () => {
    const engine = TestBed.inject(AudioPocEngine);
    const posted: unknown[] = [];
    Object.assign(engine, { tone: { port: { postMessage: (message: unknown) => posted.push(message) } } });
    engine.setToneVolume('x', 0.3);
    expect(posted).toEqual([{ type: 'volume', id: 'x', volume: 0.3 }]);
  });

  it('sends a click below full through a gain at its level to the speakers', () => {
    const engine = TestBed.inject(AudioPocEngine);
    const destination = { name: 'destination' };
    const gain = { gain: { value: 1 }, connect: vi.fn(() => destination) };
    const source = { buffer: null as unknown, connect: vi.fn(() => gain), start: vi.fn() };
    Object.assign(engine, {
      context: { destination, createBufferSource: () => source, createGain: () => gain },
      clickBuffers: { downbeat: 'downbeat', beat: 'beat' },
    });
    engine.scheduleClick(2, true, 0.1);
    expect([source.buffer, source.connect.mock.calls, gain.connect.mock.calls, gain.gain.value]).toEqual([
      'downbeat',
      [[gain]],
      [[destination]],
      0.1,
    ]);
  });

  it('a microphone lost by itself is closed and said, so the next start opens a new one; a stop is not a loss', async () => {
    const tracks = [new EventTarget(), new EventTarget()].map((track) => Object.assign(track, { stop: vi.fn() }));
    const streams = tracks.map(
      (track) => ({ getTracks: () => [track], getAudioTracks: () => [track] }) as unknown as MediaStream,
    );
    const getUserMedia = vi.fn().mockResolvedValueOnce(streams[0]).mockResolvedValueOnce(streams[1]);
    vi.stubGlobal('navigator', { mediaDevices: { getUserMedia } });
    vi.stubGlobal(
      'AudioWorkletNode',
      class {
        port = { onmessage: null };
        disconnect = vi.fn();
      },
    );
    const engine = TestBed.inject(AudioPocEngine);
    const context = {
      createMediaStreamSource: () => ({ connect: vi.fn(), disconnect: vi.fn() }),
    } as unknown as AudioContext;
    vi.spyOn(engine, 'ensureStarted').mockResolvedValue(context);
    const lost = vi.fn();
    engine.onMicLost(lost);

    await engine.startMic();
    tracks[0].dispatchEvent(new Event('ended'));
    expect([lost.mock.calls.length, engine.micOpen, tracks[0].stop.mock.calls.length]).toEqual([1, false, 1]);
    await engine.startMic();
    expect([getUserMedia.mock.calls.length, engine.micOpen]).toEqual([2, true]);
    // The first stream, already closed, says nothing more.
    tracks[0].dispatchEvent(new Event('ended'));
    engine.stopMic();
    tracks[1].dispatchEvent(new Event('ended'));
    expect(lost).toHaveBeenCalledTimes(1);
  });

  it('a listener taken off is not told of a lost microphone', async () => {
    const track = Object.assign(new EventTarget(), { stop: vi.fn() });
    const stream = { getTracks: () => [track], getAudioTracks: () => [track] } as unknown as MediaStream;
    vi.stubGlobal('navigator', { mediaDevices: { getUserMedia: vi.fn().mockResolvedValue(stream) } });
    vi.stubGlobal(
      'AudioWorkletNode',
      class {
        port = { onmessage: null };
        disconnect = vi.fn();
      },
    );
    const engine = TestBed.inject(AudioPocEngine);
    const context = {
      createMediaStreamSource: () => ({ connect: vi.fn(), disconnect: vi.fn() }),
    } as unknown as AudioContext;
    vi.spyOn(engine, 'ensureStarted').mockResolvedValue(context);
    const lost = vi.fn();
    engine.onMicLost(lost)();
    await engine.startMic();
    track.dispatchEvent(new Event('ended'));
    expect(lost).not.toHaveBeenCalled();
  });
});
