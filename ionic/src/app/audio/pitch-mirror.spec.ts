import { TestBed } from '@angular/core/testing';

import { AudioPocEngine } from './audio-poc-engine';
import { PitchMirror } from './pitch-mirror';
import type { PitchEvent } from './worklet-messages';

describe('PitchMirror', () => {
  function setUp(mic: () => Promise<void>): {
    mirror: PitchMirror;
    engine: { startMic: ReturnType<typeof vi.fn>; stopMic: ReturnType<typeof vi.fn> };
    emit: (event: PitchEvent) => void;
  } {
    let listener: (event: PitchEvent) => void = () => undefined;
    const engine = {
      startMic: vi.fn(mic),
      stopMic: vi.fn(),
      onPitch: vi.fn((next: (event: PitchEvent) => void) => {
        listener = next;
        return () => undefined;
      }),
    };
    TestBed.configureTestingModule({ providers: [{ provide: AudioPocEngine, useValue: engine }] });
    return { mirror: TestBed.inject(PitchMirror), engine, emit: (event) => listener(event) };
  }

  afterEach(() => TestBed.resetTestingModule());

  it('hands on the raw frequency, and nothing under the native silence floor', async () => {
    const { mirror, emit } = setUp(() => Promise.resolve());
    expect(await mirror.start()).toBe(true);
    emit({ type: 'pitch', contextTime: 0, frequency: 220, rms: 0.05 });
    expect(mirror.heard()).toBe(220);
    emit({ type: 'pitch', contextTime: 0, frequency: 220, rms: 0.008 });
    expect(mirror.heard()).toBeNull();
    emit({ type: 'pitch', contextTime: 0, frequency: -1, rms: 0.05 });
    expect(mirror.heard()).toBeNull();
  });

  it('says so when the microphone is refused', async () => {
    const { mirror } = setUp(() => Promise.reject(new Error('NotAllowedError')));
    expect(await mirror.start()).toBe(false);
    expect(mirror.denied()).toBe(true);
  });

  it('releases a microphone that opens after a stop', async () => {
    let open: () => void = () => undefined;
    const { mirror, engine } = setUp(() => new Promise<void>((resolve) => (open = resolve)));
    const started = mirror.start();
    mirror.stop();
    open();
    expect(await started).toBe(false);
    expect(engine.stopMic).toHaveBeenCalledTimes(2);
  });

  it('keeps the microphone a newer start is waiting for', async () => {
    let open: () => void = () => undefined;
    const opening = new Promise<void>((resolve) => (open = resolve));
    const { mirror, engine, emit } = setUp(() => opening);
    const first = mirror.start();
    mirror.stop();
    const second = mirror.start();
    open();
    expect(await first).toBe(false);
    expect(await second).toBe(true);
    // Only the stop's own release: the replaced start leaves the open microphone to the newer one.
    expect(engine.stopMic).toHaveBeenCalledTimes(1);
    emit({ type: 'pitch', contextTime: 0, frequency: 220, rms: 0.05 });
    expect(mirror.heard()).toBe(220);
  });
});
