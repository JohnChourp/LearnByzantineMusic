import { TestBed } from '@angular/core/testing';

import { AudioPocEngine } from './audio-poc-engine';
import type { TouchTonePlayerPlugin } from './native/touch-tone-player';
import type { ToneTimbreName } from './tone-voice';
import { TOUCH_VOICES, TouchTones } from './touch-tones';

describe('TouchTones', () => {
  function setUp(): {
    tones: TouchTones;
    engine: {
      ensureStarted: ReturnType<typeof vi.fn>;
      startTone: ReturnType<typeof vi.fn>;
      stopTone: ReturnType<typeof vi.fn>;
      heardInMs: ReturnType<typeof vi.fn>;
      ctx: unknown;
    };
    native: TouchTonePlayerPlugin & {
      start: ReturnType<typeof vi.fn>;
      stop: ReturnType<typeof vi.fn>;
      close: ReturnType<typeof vi.fn>;
    };
  } {
    const engine = {
      ensureStarted: vi.fn(() => Promise.resolve({})),
      startTone: vi.fn(),
      stopTone: vi.fn(),
      heardInMs: vi.fn(() => 370),
      ctx: {},
    };
    TestBed.configureTestingModule({ providers: [{ provide: AudioPocEngine, useValue: engine }] });
    const native = {
      start: vi.fn((_options: { frequency: number; timbre: ToneTimbreName }) => Promise.resolve()),
      stop: vi.fn(() => Promise.resolve()),
      close: vi.fn(() => Promise.resolve()),
    };
    return { tones: TestBed.inject(TouchTones), engine, native };
  }

  it('plays through the native player in the app', () => {
    const { tones, engine, native } = setUp();
    tones.useNative(native);
    tones.start(220, 'SOFT');
    tones.stop();
    tones.close();
    expect(native.start).toHaveBeenCalledWith({ frequency: 220, timbre: 'SOFT' });
    expect(native.stop).toHaveBeenCalledTimes(2);
    expect(native.close).toHaveBeenCalledTimes(1);
    expect(engine.startTone).not.toHaveBeenCalled();
  });

  it('plays through the worklet in a browser, and a stop drops a start still waiting for its context', async () => {
    const { tones, engine } = setUp();
    tones.useNative(null);
    tones.start(220, 'CLEAN');
    tones.stop();
    await Promise.resolve();
    await Promise.resolve();
    expect(engine.startTone).not.toHaveBeenCalled();

    tones.start(330, 'CRYSTAL');
    await vi.waitFor(() => expect(engine.startTone).toHaveBeenCalledWith(TOUCH_VOICES[0], 330, 'CRYSTAL'));
    tones.stop();
    expect(engine.stopTone).toHaveBeenCalledWith(TOUCH_VOICES[0]);
  });

  it("plays over the page's own ison in the worklet in the app too, each tone fading out under the next", async () => {
    const { tones, engine, native } = setUp();
    tones.useNative(native);
    // It says how late it is heard, which the native player does not.
    expect(tones.start(247, 'SOFT', true)).toBe(370);
    await vi.waitFor(() => expect(engine.startTone).toHaveBeenLastCalledWith(TOUCH_VOICES[0], 247, 'SOFT'));
    expect(engine.stopTone).not.toHaveBeenCalled();
    tones.start(277, 'SOFT', true);
    await vi.waitFor(() => expect(engine.startTone).toHaveBeenLastCalledWith(TOUCH_VOICES[1], 277, 'SOFT'));
    expect(engine.stopTone.mock.calls).toEqual([[TOUCH_VOICES[0]]]);
    expect(native.start).not.toHaveBeenCalled();
    tones.stop();
    expect(engine.stopTone).toHaveBeenLastCalledWith(TOUCH_VOICES[1]);
  });

  it('leaves no tone behind when the ison comes on or goes off in the middle of the απήχημα', async () => {
    const { tones, engine, native } = setUp();
    tones.useNative(native);
    expect(tones.start(247, 'CLEAN')).toBe(0);
    expect(native.stop).not.toHaveBeenCalled();
    tones.start(277, 'CLEAN', true);
    await vi.waitFor(() => expect(engine.startTone).toHaveBeenCalledTimes(1));
    expect(native.stop).toHaveBeenCalledTimes(1);
    tones.start(247, 'CLEAN');
    expect(engine.stopTone.mock.calls).toEqual([[TOUCH_VOICES[0]]]);
    expect(native.start).toHaveBeenCalledTimes(2);
  });

  it('never plays a pitch that is not one', () => {
    const { tones, native } = setUp();
    tones.useNative(native);
    tones.start(Number.NaN, 'CLEAN');
    tones.start(0, 'CLEAN');
    expect(native.start).not.toHaveBeenCalled();
  });
});
