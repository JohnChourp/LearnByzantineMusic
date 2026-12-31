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

describe('AudioPocEngine.heardInMs', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('says how long the output takes to play what is written now, and 0 where nothing is known', () => {
    const engine = TestBed.inject(AudioPocEngine);
    expect(engine.heardInMs()).toBe(0);
    const now = performance.now();
    const clock = vi.spyOn(performance, 'now').mockReturnValue(now);
    // The output played second 9.6 of the context 30 ms ago, and the worklet is at second 10.
    const stamp = { contextTime: 9.6, performanceTime: now - 30 };
    const context = { currentTime: 10, getOutputTimestamp: () => stamp };
    Object.assign(engine, { context });
    expect(engine.heardInMs()).toBeCloseTo(370, 6);
    // Before the first sound the stamp is all zeros, and a wrong one is not believed.
    context.getOutputTimestamp = () => ({ contextTime: 0, performanceTime: 0 });
    expect(engine.heardInMs()).toBe(0);
    context.getOutputTimestamp = () => ({ contextTime: 1, performanceTime: now });
    expect(engine.heardInMs()).toBe(0);
    context.getOutputTimestamp = () => ({ contextTime: 10, performanceTime: now - 50 });
    expect(engine.heardInMs()).toBe(0);
    clock.mockRestore();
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
        port = { onmessage: null, postMessage: vi.fn() };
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
    type Reader = { port: { onmessage: ((event: { data: unknown }) => void) | null; postMessage: () => void } };
    const readers: Reader[] = [];
    const sources: { connect: () => void; disconnect: () => void }[] = [];
    const stream = { getTracks: () => [{ stop: vi.fn() }], getAudioTracks: () => [] } as unknown as MediaStream;
    vi.stubGlobal('navigator', { mediaDevices: { getUserMedia: vi.fn(() => Promise.resolve(stream)) } });
    vi.stubGlobal(
      'AudioWorkletNode',
      class {
        port = { onmessage: null, postMessage: vi.fn() };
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
    // Told to end, or the browser would keep it, and the output with it, for as long as the app lives.
    expect(readers[0].port.postMessage).toHaveBeenCalledExactlyOnceWith({ type: 'close' });
    await engine.startMic();
    const onset = { type: 'onset', contextTime: 1, peak: 0.5 };
    readers[0].port.onmessage?.({ data: onset });
    readers[1].port.onmessage?.({ data: onset });
    expect(heard).toEqual([onset]);
  });
});

describe('AudioPocEngine at rest (ClickUp 1amndjnwf24)', () => {
  type Said = (event: { data: unknown }) => void;
  let context: { currentTime: number; state: string; suspend: () => Promise<void>; resume: () => Promise<void> };
  let engine: AudioPocEngine;
  let posted: { type: string }[];
  let tone: { onmessage: Said | null };

  beforeEach(async () => {
    posted = [];
    context = {
      currentTime: 0,
      state: 'running',
      suspend: vi.fn(() => {
        context.state = 'suspended';
        return Promise.resolve();
      }),
      resume: vi.fn(() => {
        context.state = 'running';
        return Promise.resolve();
      }),
    };
    Object.assign(context, {
      sampleRate: 48_000,
      destination: {},
      audioWorklet: { addModule: () => Promise.resolve() },
      createBuffer: (_: number, length: number) => ({ getChannelData: () => new Float32Array(length) }),
      createBufferSource: () => ({ connect: vi.fn(), start: vi.fn() }),
    });
    vi.stubGlobal(
      'AudioContext',
      class {
        constructor() {
          return context;
        }
      },
    );
    vi.stubGlobal(
      'AudioWorkletNode',
      class {
        port = { onmessage: null, postMessage: (message: { type: string }) => posted.push(message) };
        connect = vi.fn();
        constructor() {
          tone = this.port;
        }
      },
    );
    engine = TestBed.inject(AudioPocEngine);
    await engine.ensureStarted();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    TestBed.resetTestingModule();
  });

  /** The tone worklet's beats, one a second, up to [until] on the context clock; none come while it is paused. */
  function beats(until: number, voices: number): void {
    while (context.state === 'running' && context.currentTime < until) {
      context.currentTime++;
      tone.onmessage?.({ data: { type: 'heartbeat', contextTime: context.currentTime, voices } });
    }
  }

  it('pauses ten seconds after the last voice, not while one sounds nor in a short silence', () => {
    beats(60, 1);
    beats(69, 0);
    expect(context.suspend).not.toHaveBeenCalled();
    beats(70, 0);
    expect(context.suspend).toHaveBeenCalledTimes(1);
  });

  it('a tone wakes it, and it sounds a full ten seconds’ grace again', () => {
    beats(10, 0);
    expect(context.state).toBe('suspended');
    engine.startTone('ison', 220, 'CLEAN');
    expect([context.state, posted.at(-1)?.type]).toEqual(['running', 'start']);
    beats(19, 0);
    expect(context.state).toBe('running');
    beats(20, 0);
    expect(context.state).toBe('suspended');
  });

  it('a beat sent before a tone and heard long after it, by a busy page, does not pause the tone', () => {
    beats(9, 0);
    engine.startTone('ison', 220, 'CLEAN');
    context.currentTime = 25;
    tone.onmessage?.({ data: { type: 'heartbeat', contextTime: 9, voices: 0 } });
    expect(context.suspend).not.toHaveBeenCalled();
  });

  it('a click wakes it, and one a while keeps it awake', () => {
    beats(10, 0);
    engine.scheduleClick(10, true);
    expect(context.state).toBe('running');
    for (let at = 18; at <= 58; at += 8) {
      beats(at, 0);
      engine.scheduleClick(at, false);
    }
    expect(context.suspend).toHaveBeenCalledTimes(1);
  });

  it('a start that comes before the pause is done still wakes it', async () => {
    // A browser that reports `suspended` only once the hardware has stopped.
    context.suspend = vi.fn(() => new Promise<void>(() => undefined));
    beats(10, 0);
    expect(context.state).toBe('running');
    await engine.ensureStarted();
    expect(context.resume).toHaveBeenCalledTimes(1);
  });

  it('does not pause while the microphone opens or listens, and does once it is closed', async () => {
    let grant: (stream: MediaStream) => void = () => undefined;
    const getUserMedia = vi.fn(() => new Promise<MediaStream>((resolve) => (grant = resolve)));
    vi.stubGlobal('navigator', { mediaDevices: { getUserMedia } });
    Object.assign(context, { createMediaStreamSource: () => ({ connect: vi.fn(), disconnect: vi.fn() }) });
    vi.stubGlobal(
      'AudioWorkletNode',
      class {
        port = { onmessage: null, postMessage: vi.fn() };
        disconnect = vi.fn();
      },
    );
    const opening = engine.startMic();
    await vi.waitFor(() => expect(getUserMedia).toHaveBeenCalled());
    beats(40, 0);
    grant({ getTracks: () => [], getAudioTracks: () => [] } as unknown as MediaStream);
    await opening;
    beats(80, 0);
    expect(context.suspend).not.toHaveBeenCalled();
    engine.stopMic();
    beats(90, 0);
    expect(context.suspend).toHaveBeenCalledTimes(1);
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
        port = { onmessage: null, postMessage: vi.fn() };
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
        port = { onmessage: null, postMessage: vi.fn() };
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
