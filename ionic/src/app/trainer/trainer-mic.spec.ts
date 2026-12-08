import { TestBed } from '@angular/core/testing';

import { AudioPocEngine } from '../audio/audio-poc-engine';
import type { PitchEvent } from '../audio/worklet-messages';
import { SILENCE_RMS } from '../logic/music/intonation-profile';

import { type MicFrame, TrainerMic } from './trainer-mic';

/** The engine's microphone: how often it opened and closed, and what its reader posts. */
class FakeEngine {
  opens = 0;
  stops = 0;
  opening: () => Promise<void> = () => Promise.resolve();
  readonly ctx = { currentTime: 0 } as AudioContext;
  readonly pitch = new Set<(event: PitchEvent) => void>();
  readonly lost = new Set<() => void>();
  startMic(): Promise<void> {
    this.opens++;
    return this.opening();
  }
  stopMic(): void {
    this.stops++;
  }
  onPitch(listener: (event: PitchEvent) => void): () => void {
    this.pitch.add(listener);
    return () => this.pitch.delete(listener);
  }
  onMicLost(listener: () => void): () => void {
    this.lost.add(listener);
    return () => this.lost.delete(listener);
  }
  /** The reader's window at [millis]: [hz] at a level of [rms]. */
  post(millis: number, hz: number, rms = 0.1): void {
    this.pitch.forEach((listener) => listener({ type: 'pitch', contextTime: millis / 1000, frequency: hz, rms }));
  }
}

/** The native `TrainerPitchEngine`: one frame a window, its capture time, silence, refusals and a lost microphone. */
describe('TrainerMic (native TrainerPitchEngine)', () => {
  let engine: FakeEngine;
  let mic: TrainerMic;
  let frames: MicFrame[];
  let lost: number;

  beforeEach(() => {
    engine = new FakeEngine();
    TestBed.configureTestingModule({ providers: [{ provide: AudioPocEngine, useValue: engine }] });
    mic = TestBed.inject(TrainerMic);
    frames = [];
    lost = 0;
  });

  afterEach(() => TestBed.resetTestingModule());

  const start = () =>
    mic.start(
      (frame) => frames.push(frame),
      () => lost++,
    );

  it('takes one window in two, as the native engine reads one after another, at 44,1 and at 48 kHz', async () => {
    expect(await start()).toBe('listening');
    const hop441 = 1024 / 44.1;
    for (let i = 0; i < 6; i++) engine.post(i * hop441, 220);
    expect(frames.map((frame) => frame.atMillis.toFixed(1))).toEqual(['0.0', '46.4', '92.9']);

    frames = [];
    const hop48 = 1024 / 48;
    for (let i = 0; i < 6; i++) engine.post(1000 + i * hop48, 220);
    expect(frames.map((frame) => frame.atMillis.toFixed(1))).toEqual(['1000.0', '1042.7', '1085.3']);
  });

  it('hears under the native silence floor, or no pitch, as silence, and keeps each window’s capture time', async () => {
    await start();
    engine.post(0, 220);
    engine.post(50, 220, SILENCE_RMS - 0.001);
    engine.post(100, -1);
    engine.post(150, 330, SILENCE_RMS);
    engine.pitch.forEach((listener) => listener({ type: 'onset', contextTime: 0.2, peak: 1 }));
    expect(frames).toEqual([
      { frequency: 220, atMillis: 0 },
      { frequency: null, atMillis: 50 },
      { frequency: null, atMillis: 100 },
      { frequency: 330, atMillis: 150 },
    ]);
  });

  it('tells a refusal from a microphone that will not open, and holds nothing after either', async () => {
    engine.opening = () => Promise.reject(new DOMException('Permission denied', 'NotAllowedError'));
    expect(await start()).toBe('denied');
    engine.opening = () => Promise.reject(new DOMException('Busy', 'NotReadableError'));
    expect(await start()).toBe('unavailable');
    engine.opening = () => Promise.reject(new TypeError('no mediaDevices'));
    expect(await start()).toBe('unavailable');
    mic.stop();
    expect([engine.pitch.size, engine.stops]).toEqual([0, 0]);
  });

  it('a stop while it opens closes it once open; a newer start keeps it; a stop without a start closes nothing', async () => {
    mic.stop();
    expect(engine.stops).toBe(0);

    /** The microphone opens, for every start waiting on it, only when the returned call is made. */
    const opensLater = (): (() => void) => {
      let open: () => void = () => undefined;
      const opened = new Promise<void>((resolve) => (open = resolve));
      engine.opening = () => opened;
      return () => open();
    };
    let open = opensLater();
    const first = start();
    mic.stop();
    open();
    expect(await first).toBe('stopped');
    expect([engine.stops, engine.pitch.size]).toEqual([2, 0]);

    open = opensLater();
    const replaced = start();
    const newer = start();
    open();
    expect(await replaced).toBe('stopped');
    expect(await newer).toBe('listening');
    expect([engine.stops, engine.pitch.size]).toEqual([2, 1]);

    mic.stop();
    engine.post(0, 220);
    expect([engine.stops, frames]).toEqual([3, []]);
  });

  it('a microphone lost while listening is said once, and nothing more is heard', async () => {
    await start();
    engine.lost.forEach((listener) => listener());
    engine.post(0, 220);
    expect([lost, frames, engine.lost.size, engine.stops]).toEqual([1, [], 0, 1]);
  });

  it('a refusal that comes after a stop is a stop', async () => {
    let refuse: () => void = () => undefined;
    engine.opening = () =>
      new Promise<void>(
        (_, reject) => (refuse = () => reject(new DOMException('Permission denied', 'NotAllowedError'))),
      );
    const first = start();
    mic.stop();
    refuse();
    expect(await first).toBe('stopped');
  });

  it('a SecurityError is a refusal', async () => {
    engine.opening = () => Promise.reject(new DOMException('Blocked', 'SecurityError'));
    expect(await start()).toBe('denied');
  });

  it('a start while listening hands each frame on once', async () => {
    await start();
    await start();
    engine.post(0, 220);
    expect([frames.length, engine.pitch.size, engine.lost.size]).toEqual([1, 1, 1]);
  });

  it('tells the time on the audio clock, and none before the audio starts', () => {
    (engine.ctx as { currentTime: number }).currentTime = 2.5;
    expect(mic.nowMillis()).toBe(2500);
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ providers: [{ provide: AudioPocEngine, useValue: { ctx: undefined } }] });
    expect(TestBed.inject(TrainerMic).nowMillis()).toBeNaN();
  });
});
